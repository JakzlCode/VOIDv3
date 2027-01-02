// Serialized into the sandbox with closures supplied by the existing bridge.
export function createProxyFetch(absolute,nativeFetch,request,pageOrigin=()=>new URL(absolute('')).origin,report){
 // Native fetch reads the Request's internal URL, even if a page defines
 // an own url getter. Use that same identity for routing and policy.
 const requestURL=Object.getOwnPropertyDescriptor(Request.prototype,'url').get;
 // The host has already filtered the bytes and headers. Native body consumption
 // and teeing remain intact when decorating a newly created or cloned response.
 function expose(response,metadata){
  const {url,redirected,type}=metadata;
  Object.defineProperties(response,{
   url:{value:url},redirected:{value:redirected},type:{value:type},
   clone:{value(){return expose(Response.prototype.clone.call(this),metadata);}}
  });
  if(type==='opaque'||type==='opaqueredirect'){
   Object.defineProperties(response,{status:{value:0},ok:{value:false}});
  }else if(report){
   Object.defineProperty(response,'json',{value:async function(){
    try{return await Response.prototype.json.call(this);}
    catch(error){if(error.name==='SyntaxError')report('response-parse',url);throw error;}
   }});
  }
  return response;
 }
 async function requestBody(stream,signal){
  const reader=stream.getReader(),limit=64*1024*1024;
  let bytes=new Uint8Array(0),size=0;
  const stop=()=>{reader.cancel(signal.reason).catch(()=>{});};
  signal.addEventListener('abort',stop,{once:true});
  try{
   for(;;){
    const {done,value}=await reader.read();
    signal.throwIfAborted();if(done)break;
    if(!ArrayBuffer.isView(value)||Object.prototype.toString.call(value)!=='[object Uint8Array]'){
     reader.cancel().catch(()=>{});throw new TypeError('Expected bytes in the request body.');
    }
    const required=size+value.byteLength;
    if(required>limit){reader.cancel().catch(()=>{});throw new TypeError('The request body exceeds the 64 MiB limit.');}
    if(!value.byteLength)continue;
    if(required>bytes.length){
     const next=new Uint8Array(Math.min(limit,Math.max(required,bytes.length*2)));
     next.set(bytes);bytes=next;
    }
    bytes.set(value,size);size=required;
   }
   return size===bytes.length?bytes.buffer:bytes.buffer.slice(0,size);
  }finally{signal.removeEventListener('abort',stop);reader.releaseLock();}
 }
 return async function proxyFetch(input,options={}){
  const isRequest=input instanceof Request;
  const url=absolute(isRequest?requestURL.call(input):String(input));
  if(/^(data:|blob:)/.test(url))return nativeFetch(input,options);
  const original=new Request(isRequest?input:url,options);
  const method=original.method,signal=original.signal;signal.throwIfAborted();
  const body=original.body===null?undefined:await requestBody(original.body,signal);signal.throwIfAborted();
  const result=await request('fetch',{url,options:{method,headers:[...original.headers],body,credentials:original.credentials,cors:original.mode!=='no-cors',mode:original.mode,redirect:original.redirect}},signal);
  signal.throwIfAborted();
  const opaque=['opaque','opaqueredirect'].includes(result.type)?result.type:original.redirect==='manual'&&[301,302,303,307,308].includes(result.status)?'opaqueredirect':original.mode==='no-cors'&&new URL(result.url).origin!==pageOrigin()?'opaque':null;
  const type=opaque||(new URL(result.url).origin===pageOrigin()?'basic':'cors');
  const response=new Response(opaque||method==='HEAD'||[204,205,304].includes(result.status)?null:(result.stream?result.stream.pipeThrough(new TransformStream(),{signal}):result.bytes),{status:opaque?200:result.status,statusText:opaque?'':result.statusText,headers:opaque?[]:result.headers});
  return expose(response,{type,url:opaque?'':result.url,redirected:!opaque&&(result.redirected??result.url!==url)});
 };
}

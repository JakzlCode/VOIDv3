import {parse} from 'acorn';
import {destination} from './url.js';
import {scriptResponse,resolveModule} from './script-policy.js';

// Dedicated workers have no document import map. Resolve only literal static
// imports, within the original origin, and keep each module's identity once.
export async function workerGraph(renderer,context,url,module,credentials){
 const origin=new URL(context.url).origin,graph=[],seen=new Map();
 let remaining=16*1024*1024,entry;
 async function visit(target){
  if(new URL(target).origin!==origin)throw new Error('Worker scripts must have the page origin.');
  if(seen.has(target)){
   if(seen.get(target)===null)throw new Error('Cyclic worker imports are unavailable.');
   return seen.get(target);
  }
  if(seen.size>=64||!remaining)throw new Error('Worker dependency limit reached.');
  seen.set(target,null);
  context.signal.throwIfAborted();
  const response=await renderer.fetch(target,context,1,{document:true,credentials:credentials==='omit'?'omit':'same-origin',maxBytes:remaining});
  context.signal.throwIfAborted();
  if(new URL(response.url).origin!==origin||response.status<200||response.status>=300||scriptResponse(response,true))throw new Error('Worker script failed status, origin or MIME checks.');
  entry??=response.url;
  remaining-=response.bytes.byteLength;
  if(remaining<0)throw new Error('Worker dependency limit reached.');
  const source=new TextDecoder().decode(response.bytes),imports=[];
  if(module){
   for(const node of parse(source,{ecmaVersion:'latest',sourceType:'module'}).body){
    if(!node.source||!['ImportDeclaration','ExportAllDeclaration','ExportNamedDeclaration'].includes(node.type))continue;
    const spec=destination(resolveModule(node.source.value,response.url));
    imports.push([node.source.start,node.source.end,await visit(spec)]);
   }
  }
  else if(source.includes('importScripts')){
   // Only unconditional, literal imports. Never prefetch conditional branches,
   // guess computed URLs or silently drop an unavailable dependency.
   const nodes=parse(source,{ecmaVersion:'latest',sourceType:'script'}).body;
   if(!nodes.some(n=>n.type==='VariableDeclaration'&&n.declarations.some(d=>d.id.name==='importScripts')||n.id?.name==='importScripts')){
    for(const {expression:call} of nodes){
     if(call?.type!=='CallExpression'||call.callee.name!=='importScripts'||call.optional)continue;
     if(!call.arguments.every(a=>a.type==='Literal'&&typeof a.value==='string'))continue;
     for(const a of call.arguments){
      // Classic imports resolve relative to the worker entry point.
      if(/^(data:|blob:)/i.test(a.value))continue;
      imports.push([a.start,a.end,await visit(destination(a.value,entry))]);
     }
    }
   }
  }
  const index=graph.push({source,imports})-1;seen.set(target,index);return index;
 }
 await visit(url);
 return graph;
}

// A classic Blob launcher may explicitly import a public script. Keep its
// response separate from the page-origin-only Worker constructor path.
export async function workerImport(renderer,context,url){
 if(new URL(url).protocol!=='https:')throw new TypeError('Worker import requires HTTPS.');
 const maxBytes=16*1024*1024;
 const r=await renderer.fetch(url,context,1,{cors:true,credentials:'omit',maxBytes});
 context.signal.throwIfAborted();
 if(new URL(r.url).protocol!=='https:'||r.status<200||r.status>=300||r.bytes.byteLength>maxBytes||scriptResponse(r,true))
  throw new TypeError('Worker import failed status, size or MIME checks.');
 return [{source:new TextDecoder().decode(r.bytes),imports:[]}];
}

// Serialized inside the opaque website frame. Keep native Worker queues,
// transfer lists, errors and termination. No script executes in the host.
export function installWorkers(absolute,origin,request,report){
 if(typeof window.Worker!=='function')return;
 function bootstrap(){
  const pending=[];
  function hold(e){e.stopImmediatePropagation();pending.push(e)}
  addEventListener('message',e=>{
   e.stopImmediatePropagation();
   addEventListener('message',hold,true);
   const port=e.ports[0];
   port.onmessage=async({data})=>{
    // Classic launchers can request public assets such as WASM and media.
    // Keep the worker network policy intact and use the page's CORS path.
    port.onmessage=null;
    if(data?.publicFetch){
     const native=self.fetch;
     self.fetch=async(input,init)=>{
      const url=new URL(input instanceof Request?input.url:input,self.location.href);
      if(url.protocol!=='https:'||!['GET','POST'].includes(String(init?.method||input?.method||'GET').toUpperCase()))return native(input,init);
      const req=new Request(input,init),signal=req.signal;
      if(req.mode!=='cors'||req.credentials==='include'||req.integrity||req.redirect==='manual'||
         [...req.headers.keys()].some(k=>!['accept','range','content-type'].includes(k)))return native(req);
      signal.throwIfAborted();
      const {port1,port2}=new MessageChannel();
      const cancel=()=>port1.postMessage(null);
      signal.addEventListener('abort',cancel,{once:true});
      try{
       const result=await new Promise(resolve=>{
        port1.onmessage=e=>resolve(e.data);
        // Transfer the stream into the page's existing bounded request reader.
        port.postMessage({url:req.url,method:req.method,body:req.body,headers:[...req.headers],redirect:req.redirect},
         req.body?[port2,req.body]:[port2]);
       });
       signal.throwIfAborted();
       if(!result)throw new TypeError('Failed to fetch');
       const response=new Response(result.body?.pipeThrough(new TransformStream(),{signal})??null,result);
       Object.defineProperties(response,{url:{value:result.url},redirected:{value:result.redirected},type:{value:result.type}});
       return response;
      }finally{signal.removeEventListener('abort',cancel);port1.close()}
     };
    }else port.close();
    const urls=[];let startupTimer;
    try{
     if(!data)throw Error('Worker dependencies unavailable');
     for(const {source,imports} of data.graph){
      const parts=[];let offset=0;
      for(const [start,end,index] of imports){
       parts.push(source.slice(offset,start),JSON.stringify(urls[index]));offset=end;
      }
      parts.push(source.slice(offset));
      urls.push(URL.createObjectURL(new Blob(parts,{type:'text/javascript'})));
     }
     const main=urls.at(-1);
     if(data.module){
      // Bound top-level await during startup only. Running workers have no timer.
      await Promise.race([import(main),new Promise((_,reject)=>{
       startupTimer=setTimeout(()=>reject(Error('Module startup timed out')),30000);
      })]);
     }else importScripts(main);
     removeEventListener('message',hold,true);
     for(const event of pending)dispatchEvent(new MessageEvent('message',{data:event.data,ports:event.ports,origin:event.origin}));
     pending.length=0;
    }catch{
     pending.length=0;
     setTimeout(()=>{close();throw Error('The dedicated worker could not start.')},0);
    }finally{clearTimeout(startupTimer);for(const url of urls)URL.revokeObjectURL(url)}
   };
  },{once:true,capture:true});
 }
 // Track only tiny classic launchers with one literal import. Keep all
 // other Blobs, module workers and computed programs on the native path.
 const launchers=new WeakMap(),urls=new Map(),proxyFetch=window.fetch;
 const create=URL.createObjectURL,revoke=URL.revokeObjectURL;
 window.Blob=new Proxy(window.Blob,{
  construct(Target,args,ctor){
   const blob=Reflect.construct(Target,args,ctor),parts=args[0];
   if(blob.size<=4096&&(!blob.type||/^(text|application)\/javascript(?:;|$)/i.test(blob.type))&&Array.isArray(parts)&&parts.length===1){
    const source=Object.getOwnPropertyDescriptor(parts,'0')?.value;
    if(typeof source==='string'){
     const m=/^\s*importScripts\(\s*(['"])(https:\/\/[^\\\s'"]+)\1\s*\)\s*;?\s*$/.exec(source);
     if(m)launchers.set(blob,m[2]);
    }
   }
   return blob;
  }
 });
 URL.createObjectURL=function(...args){
  const url=Reflect.apply(create,this,args),src=launchers.get(args[0]);
  if(src){
   if(urls.size>=64)urls.delete(urls.keys().next().value);
   urls.set(url,src);
  }
  return url;
 };
 URL.revokeObjectURL=function(url){urls.delete(url);return Reflect.apply(revoke,this,arguments)};
 window.Worker=new Proxy(window.Worker,{
  construct(Target,args,ctor){
   const [input,options]=args;
   if(!args.length)return Reflect.construct(Target,args,ctor);
   const url=new URL(absolute(String(input)));
   const launcher=(!options?.type||options.type==='classic')&&urls.get(url.href);
   if(!launcher&&!/^https?:$/.test(url.protocol))return Reflect.construct(Target,args,ctor);
   if(!launcher&&(url.origin!==origin||url.username||url.password))throw new DOMException('Cross-origin worker script','SecurityError');
   const module=options?.type==='module';
   const blob=URL.createObjectURL(new Blob(['(',bootstrap.toString(),')()'],{type:'text/javascript'}));
   let worker;
   // A classic bootstrap loads both entry types. Native module worker
   // construction may reject a blob:null URL in an opaque document.
   try{worker=Reflect.construct(Target,[blob,module?{name:options.name}:options],ctor)}finally{URL.revokeObjectURL(blob)}
   const channel=new MessageChannel(),port=channel.port1;
   Target.prototype.postMessage.call(worker,null,[channel.port2]);
   const abort=new AbortController(),terminate=Target.prototype.terminate.bind(worker);
   worker.terminate=()=>{abort.abort();port.close();terminate()};
   const publicFetch=!!launcher;
   if(launcher)port.onmessage=async({data,ports:[reply]})=>{
    if(!reply)return;
    const stop=new AbortController();
    reply.onmessage=()=>stop.abort();
    try{
     const target=new URL(data.url);
     if(target.protocol!=='https:'||target.username||target.password||!['GET','POST'].includes(data.method)||data.headers.some(([k])=>!['accept','range','content-type'].includes(k)))throw new TypeError();
     const response=await proxyFetch(target.href,{mode:'cors',credentials:'omit',method:data.method,body:data.body,duplex:'half',headers:data.headers,redirect:data.redirect,
      signal:AbortSignal.any([abort.signal,stop.signal])});
     const body=response.body;
     reply.postMessage({body,url:response.url,redirected:response.redirected,type:response.type,status:response.status,statusText:response.statusText,
      headers:[...response.headers]},body?[body]:[]);
    }catch{reply.postMessage(null)}finally{reply.close()}
   };
   request('worker',launcher?{url:launcher,module:false,credentials:'omit',importOnly:true}:
    {url:url.href,module,credentials:module&&options.credentials==='omit'?'omit':'same-origin'},abort.signal)
    .then(graph=>{
     port.postMessage({graph,module,publicFetch});
     if(!launcher)port.close();
    },()=>{if(!abort.signal.aborted){report(url.href);port.postMessage(null)}port.close()});
   return worker;
  }
 });
}

// Serialized into the opaque page alongside its fetch bridge. No host authority.
export function createProxyXHR(proxyFetch) {
 class ProxyXHR extends EventTarget {
  constructor(){super();this.readyState=0;this.responseType='';this.withCredentials=false;this.timeout=0;this.upload=new EventTarget();this.generation=0;this.sent=false;this.headers=new Headers();this.clearResponse();}
  event(type,progress){const event=progress&&typeof ProgressEvent==='function'?new ProgressEvent(type,progress):new Event(type);if(progress&&!('loaded' in event))Object.assign(event,progress);this.dispatchEvent(event);this['on'+type]?.(event);}
  clearResponse(){this.status=0;this.statusText='';this.responseURL='';this.response=null;this.text='';this.responseXML=null;this.replyHeaders=null;}
  get responseText(){if(this.responseType&&this.responseType!=='text')throw new DOMException('Response is not text','InvalidStateError');return this.text;}
  open(method,url,async=true,user,password){
   if(!async)throw new DOMException('Synchronous XHR is unavailable','NotSupportedError');
   if(user!=null||password!=null)throw new DOMException('URL credentials are unavailable','NotSupportedError');
   const validated=new Request(new URL(url,document.baseURI),{method});
   if(!/^(?:https?|data|blob):$/.test(new URL(validated.url).protocol))throw new DOMException('Unsupported XHR URL','SyntaxError');
   this.generation++;clearTimeout(this.timer);this.controller?.abort();this.sent=false;this.method=validated.method;this.url=validated.url;this.headers=new Headers();this.mime=null;this.clearResponse();const changed=this.readyState!==1;this.readyState=1;if(changed)this.event('readystatechange');
  }
  setRequestHeader(k,v){if(this.readyState!==1||this.sent)throw new DOMException('XHR is not open','InvalidStateError');this.headers.append(k,v);}
  getAllResponseHeaders(){return this.readyState<2?'':this.replyHeaders?[...this.replyHeaders].map(([k,v])=>k+': '+v+'\r\n').join(''):'';}
  getResponseHeader(k){return this.readyState<2?null:this.replyHeaders?.get(k)??null;}
  overrideMimeType(type){if(this.readyState>=3)throw new DOMException('Response already loading','InvalidStateError');this.mime=String(type);}
  fail(type,generation){if(generation!==this.generation||!this.sent)return;clearTimeout(this.timer);this.sent=false;this.clearResponse();this.readyState=4;this.event('readystatechange');if(generation!==this.generation)return;this.event(type);if(generation===this.generation)this.event('loadend');}
  abort(){const generation=this.generation;this.controller?.abort();if(this.sent)this.fail('abort',generation);if(generation===this.generation){this.generation++;this.sent=false;this.clearResponse();this.readyState=0;}}
  send(body=null){
   if(this.readyState!==1||this.sent)throw new DOMException('XHR is not ready to send','InvalidStateError');
   const generation=++this.generation;this.sent=true;this.controller=new AbortController();const signal=this.controller.signal;
   if(this.timeout>0)this.timer=setTimeout(()=>{if(generation!==this.generation)return;this.controller.abort();this.fail('timeout',generation);},this.timeout);
   const active=()=>generation===this.generation&&this.sent;
   this.event('loadstart');
   (async()=>{try{
    if(!active())return;
    const response=await proxyFetch(this.url,{method:this.method,headers:this.headers,body:['GET','HEAD'].includes(this.method)?undefined:body,credentials:this.withCredentials?'include':'same-origin',signal});if(!active())return;
    this.status=response.status;this.statusText=response.statusText;this.responseURL=response.url;this.replyHeaders=response.headers;this.readyState=2;this.event('readystatechange');if(!active())return;
    const mime=this.mime||response.headers.get('content-type')||'';
    const length=response.headers.get('content-length');
    const total=length!==null&&/^\d+$/.test(length)?Number(length):null;
    const progress=loaded=>{
     this.readyState=3;this.event('readystatechange');
     const known=total!==null&&loaded<=total;
     if(active()&&loaded)this.event('progress',{loaded,total:known?total:0,lengthComputable:known});
    };
    const decoder=()=>{
     const charset=/charset\s*=\s*["']?([^;\s"']+)/i.exec(mime)?.[1];
     try{return new TextDecoder(charset||'utf-8')}catch{return new TextDecoder()}
    };
    if(response.body&&(!this.responseType||this.responseType==='text')){
     const reader=response.body.getReader(),text=decoder();
     let loaded=0;
     try{
      while(active()){
       const {value,done}=await reader.read();
       if(!active())return;
       if(done){this.response=this.text+=text.decode();break}
       this.response=this.text+=text.decode(value,{stream:true});
       loaded+=value.byteLength;progress(loaded);
      }
     }finally{reader.releaseLock()}
    }else{
     const bytes=await response.arrayBuffer();if(!active())return;
     if(this.responseType==='arraybuffer')this.response=bytes;
     else if(this.responseType==='blob')this.response=new Blob([bytes],{type:mime});
     else{
      const text=decoder().decode(bytes);
      if(this.responseType==='json'){try{this.response=JSON.parse(text);}catch{this.response=null;}}
      else if(this.responseType==='document'){this.responseXML=/html|xml/i.test(mime)?new DOMParser().parseFromString(text,/html/i.test(mime)?'text/html':'application/xml'):null;this.response=this.responseXML;}
      else this.response=this.text=text;
     }
     progress(bytes.byteLength);
    }
    if(!active())return;
    this.readyState=4;this.sent=false;clearTimeout(this.timer);this.event('readystatechange');if(generation!==this.generation)return;this.event('load');if(generation===this.generation)this.event('loadend');
   }catch{this.fail('error',generation);}})();
  }
 }
 for(const [key,value]of Object.entries({UNSENT:0,OPENED:1,HEADERS_RECEIVED:2,LOADING:3,DONE:4})){Object.defineProperty(ProxyXHR,key,{value});Object.defineProperty(ProxyXHR.prototype,key,{value});}
 return ProxyXHR;
}

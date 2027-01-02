// Runs inside an opaque sandbox, never in the application origin.
export function pageRuntime(config,resolveModule,installPageScrolling,createScrollingLifecycle,createProxyXHR,createProxyFetch,installAudio,boundedState,installContextMenu,frameMenuPoint,capture,eventSourceClass,installWorkers) {
 'use strict';
 const createScrollInstaller=Function;
 resolveModule ||= (spec,base)=>new URL(spec,base).href;
 // Opaque documents cannot register workers. Expose absence for feature detection.
 try{delete Navigator.prototype.serviceWorker;}catch{}

 const nativeFetch=window.fetch.bind(window),nativeImport=url=>import(url),send=(type,data={})=>top.postMessage({voidPage:config.token,type,...data},'*');
 // Keep the gesture proof in this closure, away from site scripts and the serialized token.
 const contextProof=installContextMenu&&globalThis.crypto?.getRandomValues?Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join(''):null;
 send('ready',contextProof?{contextProof}:undefined);
 capture?.(window,(level,message)=>send('console-entry',{level,message}));
 const tabAudio=installAudio?.(config.audio||{},send);addEventListener('pagehide',()=>tabAudio?.dispose(),{once:true});
 const pageScrolling=createScrollingLifecycle(installPageScrolling,source=>createScrollInstaller('return ('+source+')')(),()=>send('scrolling-installed'));pageScrolling.update(config.scrolling);
 let current=new URL(config.url),cookie=config.storage.cookies,sequence=0,historyState=config.state??null,historyLength=config.historyLength||1,historyIndex=Number.isInteger(config.historyIndex)?config.historyIndex:historyLength-1;const waiting=new Map(),originals=new WeakMap(),prepared=new WeakSet(),resourceVersions=new WeakMap();
 const fallbackBase=config.base?null:document.querySelector('base');
 function updateRoute(next){
  current=next;
  if(fallbackBase?.isConnected)fallbackBase.href=next.href;
 }
 function checkPush(){
  if(historyIndex+1>=2000)throw new DOMException('Page history limit reached.','QuotaExceededError');
 }
 // Unrewritten browser APIs can expose the backing srcdoc address as
 // the base of a relative URL. Only translate that exact document base.
 if(window.location?.href==='about:srcdoc'){
  const base=args=>{
   if(args[1]==='about:srcdoc'||args[1]===window.location)args[1]=current.href;
   return args;
  };
  const NativeURL=window.URL;
  window.URL=new Proxy(NativeURL,{
   construct(target,args,ctor){return Reflect.construct(target,base(args),ctor)}
  });
  for(const name of ['parse','canParse'])if(typeof NativeURL[name]==='function'){
   const native=NativeURL[name];
   window.URL[name]=function(...args){return Reflect.apply(native,NativeURL,base(args))};
  }
 }
 const absolute=value=>new URL(value,config.base||current.href).href;
 const request=(type,data={},signal)=>new Promise((resolve,reject)=>{if(signal?.aborted){reject(new DOMException('Aborted','AbortError'));return;}if(waiting.size>=2048){reject(new TypeError('Too many pending page requests'));return;}const id=++sequence;const abort=()=>{const item=waiting.get(id);if(!item)return;waiting.delete(id);clearTimeout(item.timer);item.cleanup();send('cancel-request',{id});reject(new DOMException('Aborted','AbortError'));};const cleanup=()=>signal?.removeEventListener('abort',abort);
 // Let the transport enforce header, idle and transfer limits for binary downloads.
 // The bridge watchdog also allows for the scheduler's 45-second queue.
 const binary=type==='fetch'&&data.options?.method==='GET'&&/\.(?:br|wasm|data|bin)$/i.test(new URL(data.url,config.url).pathname);
 const timer=setTimeout(()=>{waiting.delete(id);cleanup();send('cancel-request',{id});reject(new TypeError('Proxy request timed out'));},binary?350000:30000);waiting.set(id,{resolve,reject,timer,cleanup});signal?.addEventListener('abort',abort,{once:true});send(type,{...data,requestId:id});});
 function navigateLocation(value,replace=false){const next=new URL(value,config.base||current.href),before=current.href;if(next.href.split('#')[0]===before.split('#')[0]&&next.hash!==current.hash){if(!replace)checkPush();updateRoute(next);historyState=null;if(!replace){historyIndex++;historyLength=historyIndex+1;}send('history',{url:current.href,state:null,action:replace?'replace':'push'});dispatchEvent(new HashChangeEvent('hashchange',{oldURL:before,newURL:current.href}));return;}if(next.href===before&&next.hash)return;send('navigate',{url:next.href,replace,automatic:true});}
 const loc={assign:value=>navigateLocation(value),replace:value=>navigateLocation(value,true),reload:()=>send('reload',{automatic:true}),toString:()=>current.href,valueOf:()=>current.href};
 for(const name of ['href','origin','protocol','host','hostname','port','pathname','search','hash'])Object.defineProperty(loc,name,{enumerable:true,get:()=>current[name],set:value=>{const next=new URL(current);next[name]=value;navigateLocation(next.href);}});
 const locationReceiver={get location(){return loc;},set location(value){loc.assign(value);}};
 const outerLocation={assign:value=>send('navigate',{url:absolute(value),automatic:true,frameEscape:true}),replace:value=>send('navigate',{url:absolute(value),replace:true,automatic:true,frameEscape:true}),reload:()=>send('navigate',{url:current.href,replace:true,automatic:true,frameEscape:true}),toString:()=>current.href};
 for(const name of ['href','origin','protocol','host','hostname','port','pathname','search','hash'])Object.defineProperty(outerLocation,name,{enumerable:true,get:()=>current[name],set:value=>{const next=new URL(current);next[name]=value;outerLocation.assign(next.href);}});
 const outerReceiver={get location(){return outerLocation;},set location(value){outerLocation.assign(value);}};
 // Some routers probe a blank iframe for pristine history methods. In
 // an opaque page the helper has a separate origin, so allow the router
 // to use its local fallback. Never read another window's history.
 const noHistory=Object.freeze({history:null});
 window.__voidHistoryReceiver=value=>{
  if(!value||value===window||typeof value!=='object'||Object.getPrototypeOf(value)!==null)return value;
  for(const frame of document.getElementsByTagName('iframe')){
   if(frame.contentWindow===value&&frame.src==='about:blank'&&!frame.hasAttribute('srcdoc')&&
      frame.sandbox.contains('allow-same-origin')&&!frame.contentDocument)return noHistory;
  }
  return value;
 };
 window.__voidReceiver=value=>value===window||value===document?locationReceiver:value===top||value===parent?outerReceiver:value;
 const initializedMeta=new WeakSet();
 window.__voidMeta=(base,meta)=>{
  if(!initializedMeta.has(meta)){
   meta.url=base;meta.resolve=spec=>resolveModule(String(spec),base,config.importMap);initializedMeta.add(meta);
  }
  return meta;
 };
 Object.defineProperty(window,'__voidLocation',{get:()=>loc,set:value=>loc.assign(value)});
 for(const key of ['URL','documentURI','baseURI'])try{Object.defineProperty(document,key,{get:()=>key==='baseURI'?(config.base||current.href):current.href});}catch{}
 // IndexedDB.open always fails for opaque origins. Let sites choose their
 // own nonpersistent fallback without creating or exposing any database.
 if(window.origin==='null')try{Object.defineProperty(window,'indexedDB',{configurable:true,value:undefined})}catch{}
 try{Object.defineProperty(window,'origin',{get:()=>current.origin});}catch{}
 Object.defineProperty(document,'cookie',{get:()=>cookie,set:value=>{const part=String(value).split(';')[0],name=part.split('=')[0];cookie=cookie.split('; ').filter(p=>p.split('=')[0]!==name).concat(part).filter(Boolean).join('; ');send('cookie',{value:String(value)});}});
 // An opaque sandbox may expose a throwing CacheStorage getter. Treat the
 // optional API as absent for feature detection. Never access the host cache.
 try{void window.caches}catch(error){
  if(error.name==='SecurityError')try{delete window.caches}catch{}
 }
 function storage(kind,initial){let values=Object.assign(Object.create(null),initial);const api={get length(){return Object.keys(values).length;},key:i=>Object.keys(values)[i]??null,getItem:key=>Object.hasOwn(values,String(key))?values[String(key)]:null,setItem:(key,value)=>{values[String(key)]=String(value);send('storage',{kind,items:values});},removeItem:key=>{delete values[String(key)];send('storage',{kind,items:values});},clear:()=>{values=Object.create(null);send('storage',{kind,items:values});}};return new Proxy(api,{get:(target,key)=>key in target?Reflect.get(target,key):values[key],set:(_,key,value)=>{api.setItem(key,value);return true;},deleteProperty:(_,key)=>{api.removeItem(key);return true;},ownKeys:()=>Object.keys(values),getOwnPropertyDescriptor:()=>({enumerable:true,configurable:true})});}
 for(const [name,kind]of [['localStorage','local'],['sessionStorage','session']])Object.defineProperty(window,name,{value:storage(kind,config.storage[kind])});
 const proxyFetch=createProxyFetch(absolute,nativeFetch,request,()=>current.origin,(kind,url)=>send('script-diagnostic',{kind,url}));
 window.fetch=proxyFetch;
 // Script-created faces loaded before registration do not pass through the
 // stylesheet rewriter. Keep native parsing and register the decoded bytes.
 if(typeof window.FontFace==='function'&&document.fonts){
  const NativeFace=window.FontFace,fonts=document.fonts,add=fonts.add,has=fonts.has,remove=fonts.delete;
  const decoded=new WeakMap();
  window.FontFace=new Proxy(NativeFace,{construct(target,args,type){
   const face=Reflect.construct(target,args,type);
   const match=typeof args[1]==='string'&&args[1].match(/^\s*url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s'")]+))\s*\)\s*(?:format\([^)]+\))?\s*$/i);
   if(!match||face.status!=='unloaded')return face;
   let url;try{url=absolute(match[1]||match[2]||match[3])}catch{return face}
   if(!/^https?:/.test(url))return face;
   let pending,state='unloaded';
   const nativeLoad=face.load.bind(face);
   Object.defineProperty(face,'load',{configurable:true,writable:true,value(){
    if(pending)return pending;
    if(has.call(fonts,face))return nativeLoad();
    state='loading';
    pending=proxyFetch(url,{mode:'cors',credentials:'same-origin'}).then(async response=>{
     if(!response.ok)throw new DOMException('Font request failed','NetworkError');
     const real=new NativeFace(face.family,await response.arrayBuffer(),face);
     await real.load();decoded.set(face,real);state='loaded';return face;
    }).catch(error=>{state='error';throw error});
    Object.defineProperties(face,{status:{configurable:true,get:()=>state},loaded:{configurable:true,value:pending}});
    return pending;
   }});
   return face;
  }});
  for(const [key,method] of [['add',add],['has',has],['delete',remove]]){
   Object.defineProperty(fonts,key,{configurable:true,writable:true,value(face){return method.call(this,decoded.get(face)||face)}});
  }
 }
 installWorkers?.(absolute,current.origin,request,url=>send('script-diagnostic',{kind:'worker',url}));
 if(eventSourceClass)window.EventSource=eventSourceClass(proxyFetch,absolute);
 navigator.sendBeacon=(value,body)=>{try{const url=absolute(value);if(!/^https?:/.test(url))return false;const size=body instanceof Blob?body.size:typeof body==='string'?new TextEncoder().encode(body).length:0;if(size>65536)return false;proxyFetch(url,{method:'POST',body,credentials:'include'}).catch(()=>{});return true;}catch{return false;}};
 const sockets=new Map();let socketSequence=0;
 class ProxySocket extends EventTarget {
  constructor(value,protocols=[]){super();const url=new URL(value,current.href);if(url.protocol==='http:')url.protocol='ws:';if(url.protocol==='https:')url.protocol='wss:';if(!['ws:','wss:'].includes(url.protocol)||url.href.includes('#')||url.username||url.password)throw new DOMException('Invalid WebSocket URL','SyntaxError');const offered=typeof protocols==='string'?[protocols]:Array.from(protocols,String);
   if(new Set(offered).size!==offered.length||offered.some(p=>!p||/[^!#$%&'*+.^_`|~0-9A-Za-z-]/.test(p)))throw new DOMException('Invalid WebSocket protocol','SyntaxError');
   this.url=url.href;this.readyState=0;this.binaryType='blob';this.bufferedAmount=0;this.protocol='';this.extensions='';this.id=String(++socketSequence);sockets.set(this.id,this);this.opening=new AbortController();request('socket-open',{socketId:this.id,url:this.url,protocols:offered},this.opening.signal).catch(()=>this.deliver('error'));}
  deliver(type,data){if(this.readyState===3)return;if(type==='open'){if(this.readyState!==0)return;this.protocol=data||'';this.readyState=1;}if(type==='close'||type==='error'){this.readyState=3;sockets.delete(this.id);}const event=type==='message'?new MessageEvent(type,{data:typeof data==='string'?data:this.binaryType==='arraybuffer'?(data instanceof ArrayBuffer?data:data.byteOffset===0&&data.byteLength===data.buffer.byteLength?data.buffer:data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)):new Blob([data]),origin:new URL(this.url).origin}):type==='close'?new CloseEvent(type):new Event(type);this.dispatchEvent(event);this['on'+type]?.(event);if(type==='error'){const close=new CloseEvent('close',{code:1006});this.dispatchEvent(close);this.onclose?.(close);}}
  // Snapshot mutable views now. Only queue behind asynchronous Blob reads.
  enqueue(task){
   const pending=Promise.resolve(this.pending).then(()=>{if(this.readyState!==3)return task()}).catch(()=>{
    send('socket-close',{socketId:this.id});this.deliver('error');
   }).finally(()=>{if(this.pending===pending)this.pending=null});
   this.pending=pending;
  }
  send(data){
   if(this.readyState===0)throw new DOMException('WebSocket is connecting','InvalidStateError');
   if(this.readyState!==1)return;
   const post=value=>{if(this.readyState!==3)send('socket-send',{socketId:this.id,data:value})};
   if(data instanceof Blob)return this.enqueue(async()=>post(await data.arrayBuffer()));
   const value=ArrayBuffer.isView(data)?new Uint8Array(data.buffer,data.byteOffset,data.byteLength).slice():data instanceof ArrayBuffer?data.slice(0):String(data);
   if(this.pending)this.enqueue(()=>post(value));else post(value);
  }
  close(code,reason=''){
   if(code!==undefined&&code!==1000&&!(Number.isInteger(code)&&code>=3000&&code<=4999))throw new DOMException('Invalid close code','InvalidAccessError');
   if(new TextEncoder().encode(reason).length>123)throw new DOMException('Close reason too long','SyntaxError');
   if(this.readyState>=2)return;
   if(this.readyState===0)this.opening.abort();
   this.readyState=2;
   const finish=()=>{send('socket-close',{socketId:this.id});this.deliver('close')};
   if(this.pending)this.enqueue(finish);else finish();
  }
 }
 for(const [name,value]of Object.entries({CONNECTING:0,OPEN:1,CLOSING:2,CLOSED:3})){ProxySocket[name]=value;ProxySocket.prototype[name]=value;}window.WebSocket=ProxySocket;

 window.XMLHttpRequest=createProxyXHR(proxyFetch);
 for(const [name,action]of [['pushState','push'],['replaceState','replace']])history[name]=(state,_,url)=>{const next=new URL(url==null||url===''?current.href:String(url),config.base||current.href);if(next.origin!==current.origin)throw new DOMException('History URL must remain same-origin','SecurityError');if(action==='push')checkPush();const cloned=structuredClone(state);
  if(boundedState&&!boundedState(cloned))throw new DOMException('Page history state limit reached.','QuotaExceededError');
  updateRoute(next);historyState=cloned;if(action==='push'){historyIndex++;historyLength=historyIndex+1;}send('history',{action,url:current.href,state:historyState});};
 try{Object.defineProperty(history,'length',{get:()=>historyLength});}catch{}
 Object.defineProperty(history,'state',{get:()=>historyState});history.back=()=>send('traverse',{delta:-1});history.forward=()=>send('traverse',{delta:1});history.go=delta=>Number(delta)?send('traverse',{delta:Number(delta)}):loc.reload();
 // Routers can cache the prototype methods rather than reading history's
 // instance properties. Keep both call forms on this frame's virtual stack.
 if(typeof History!=='undefined'){
  for(const key of ['pushState','replaceState','go','back','forward']){
   const native=History.prototype[key],virtual=history[key];
   History.prototype[key]=function(...args){
    return this===history?virtual(...args):Reflect.apply(native,this,args);
   };
  }
 }
 window.open=(url,target)=>{if(target==='_self')loc.assign(url);else send('navigate',{url:absolute(url),newTab:true});return null;};
 const maps=new Set(Object.keys(config.imports||{}));
 function installImports(graph){const imports=Object.fromEntries(Object.entries(graph).filter(([key])=>!maps.has(key)));Object.keys(imports).forEach(key=>maps.add(key));if(Object.keys(imports).length){const map=document.createElement('script');map.type='importmap';map.textContent=JSON.stringify({imports});prepared.add(map);document.head.appendChild(map);}}
 window.__voidImport=async(spec,base=current.href,options)=>{
  if(options!==undefined){
   if(options===null||!['object','function'].includes(typeof options))throw new TypeError('Invalid import options.');
   const attrs=options.with;
   if(attrs!==undefined){
    if(attrs===null||!['object','function'].includes(typeof attrs))throw new TypeError('Invalid import attributes.');
    if(Object.keys(attrs).length){send('script-diagnostic',{kind:'unsupported',url:base});throw new TypeError('Typed module imports are unavailable in this proxy.');}
   }
  }
  const graph=await request('module',{specifier:String(spec),base});installImports(graph.imports);return nativeImport(graph.url);};
 window.__voidImportFrom=(base,spec,options)=>window.__voidImport(spec,base,options);
 const nativeGet=Element.prototype.getAttribute;
 const set=Element.prototype.setAttribute,remove=Element.prototype.removeAttribute,insert=Node.prototype.insertBefore;
 const frameTokens=new WeakMap();
 const contextMenu=contextProof?installContextMenu((type,data)=>send(type,{...data,contextProof}),
  image=>originals.get(image)?.src||image.getAttribute('data-void-original')||image.currentSrc||image.src,
  token=>Array.from(document.getElementsByTagName('iframe')).find(frame=>frameTokens.get(frame)===token),
  frameMenuPoint):null;
 const assetAttribute=node=>node.tagName==='LINK'?'href':node.tagName==='OBJECT'?'data':'src';
 const kind=node=>node.tagName==='SCRIPT'?'script':node.tagName==='LINK'&&node.rel==='stylesheet'?'css':node.tagName==='IFRAME'?'document':'asset';
 function remember(node,name,value){if(name===assetAttribute(node))set.call(node,'data-void-original',String(value));let entry=originals.get(node);if(!entry){entry={};originals.set(node,entry);}entry[name]=value;}
 let iconTimer,iconSignature='';
 function updateIcons(){clearTimeout(iconTimer);iconTimer=setTimeout(()=>{const candidates=[];for(const link of document.querySelectorAll('link[rel]')){const rel=link.rel.toLowerCase().split(/\s+/);if(!rel.some(value=>['icon','apple-touch-icon','apple-touch-icon-precomposed'].includes(value)))continue;const href=link.getAttribute('href')||link.getAttribute('data-void-original');if(href&&href.length<393216)try{const sizes=link.getAttribute('sizes')||'',size=/\b(\d+)x\d+\b/i.exec(sizes);candidates.push({url:new URL(href,config.base||current.href).href,score:rel.includes('icon')?sizes==='any'?1:size?Math.abs(Number(size[1])-32)/32:2:8});}catch{}}const icons=[...new Set(candidates.sort((a,b)=>a.score-b.score).map(item=>item.url))].slice(0,8),signature=JSON.stringify(icons);if(signature!==iconSignature){iconSignature=signature;send('favicon',{icons});}},60);}
 const scriptFailure=node=>send('script-diagnostic',{kind:'load',url:originals.get(node)?.src||node.getAttribute('data-void-original')||current.href,required:node.tagName==='SCRIPT'&&!node.async});
 const auxiliary=new WeakMap();
 function prepareAuxiliary(node){
  if(node.nodeType!==1)return;
  for(const name of ['srcset','poster']){
   if(name==='srcset'&&!['IMG','SOURCE'].includes(node.tagName)||name==='poster'&&node.tagName!=='VIDEO')continue;
   const raw=originals.get(node)?.[name]||nativeGet.call(node,'data-void-'+name)||nativeGet.call(node,name);if(!raw)continue;
   let state=auxiliary.get(node);if(!state)auxiliary.set(node,state={});if(state[name]===raw)continue;state[name]=raw;remember(node,name,raw);remove.call(node,name);
   const pending=name==='srcset'?request('srcset',{source:raw,base:config.base||current.href}):/^(data:|blob:)/i.test(raw)?Promise.resolve({url:raw}):request('resource',{url:absolute(raw),kind:'asset'});
   pending.then(result=>{if(state[name]!==raw)return;set.call(node,name,name==='srcset'?result.source:result.url);}).catch(()=>{if(state[name]===raw)node.dispatchEvent(new Event('error'));});
  }
 }
 const inlineStyles=new WeakMap(),styleSheets=new WeakMap();
 function prepareStyle(node,attribute){
  const pending=attribute?inlineStyles:styleSheets;
  const read=()=>attribute?nativeGet.call(node,'style'):node.textContent;
  const source=read();
  if(!source||!(/url\(|@import/i.test(source))){pending.delete(node);return;}
  if(pending.get(node)===source)return;
  pending.set(node,source);
  request('css',{source,base:config.base||current.href}).then(result=>{
   if(pending.get(node)!==source||read()!==source)return;
   pending.set(node,result.source);
   if(result.source!==source){
    if(attribute)set.call(node,'style',result.source);else node.textContent=result.source;
   }
  }).catch(()=>{if(pending.get(node)===source)pending.delete(node);});
 }
 let orderedScript=Promise.resolve();
 async function prepare(node){prepareAuxiliary(node);if(node.nodeType!==1)return;
  if(node.hasAttribute('style'))prepareStyle(node,true);
  if(node.tagName==='STYLE'){prepareStyle(node,false);return;}
  if(prepared.has(node)||node.hasAttribute('data-void-ready'))return;if(node.tagName==='LINK'&&/(?:^|\s)(?:icon|apple-touch-icon|apple-touch-icon-precomposed)(?:\s|$)/i.test(node.rel)){const raw=originals.get(node)?.href||node.getAttribute('href');if(raw)remember(node,'href',raw);remove.call(node,'href');prepared.add(node);updateIcons();return;}if(node.tagName==='SCRIPT'&&node.type&&!/^(module|(?:text|application)\/(?:x-)?(?:java|ecma)script(?:1\.[0-5])?|text\/(?:jscript|livescript))\s*(?:;.*)?$/i.test(node.type))return;const type=kind(node),attr=assetAttribute(node),raw=originals.get(node)?.[attr]||node.getAttribute('data-void-source')||nativeGet.call(node,'data-void-original')||node.getAttribute(attr);if(raw&&!(node.tagName==='LINK'&&node.rel!=='stylesheet')&&!/^(data:|blob:|about:|#)/i.test(raw)&&['IMG','SCRIPT','LINK','IFRAME','SOURCE','VIDEO','AUDIO','OBJECT','EMBED','INPUT'].includes(node.tagName)){
   prepared.add(node);const version=(resourceVersions.get(node)||0)+1;resourceVersions.set(node,version);remember(node,attr,raw);if(node.tagName==='IFRAME')set.call(node,'sandbox','allow-scripts allow-forms allow-downloads');remove.call(node,attr);
   let gate,release,loadTimer;if(node.tagName==='SCRIPT'){node.textContent='';if(!node.async){gate=orderedScript;let finish;const done=new Promise(resolve=>finish=resolve);orderedScript=gate.catch(()=>{}).then(()=>done);release=()=>{
    clearTimeout(loadTimer);
    node.removeEventListener('load',release);node.removeEventListener('error',release);
    finish();
   };node.addEventListener('load',release,{once:true});node.addEventListener('error',release,{once:true});}}
   try{const result=await request('resource',{url:absolute(raw),kind:type,fetchPriority:node.fetchPriority,module:node.type==='module',options:{integrity:node.getAttribute('integrity')||'',cors:node.hasAttribute('crossorigin'),credentials:node.getAttribute('crossorigin')==='use-credentials'?'include':node.hasAttribute('crossorigin')||node.type==='module'?'same-origin':'include'}});if(resourceVersions.get(node)!==version){release?.();return;}if(gate)await gate;if(resourceVersions.get(node)!==version){release?.();return;}if(result.imports)installImports(result.imports);if(type==='document'){frameTokens.set(node,result.frameToken);node.removeAttribute('srcdoc');set.call(node,'sandbox','allow-scripts allow-forms allow-downloads');set.call(node,'src',result.url);}else {node.removeAttribute('integrity');if(release)loadTimer=setTimeout(()=>{
    release();
    if(node.isConnected&&resourceVersions.get(node)===version)node.dispatchEvent(new Event('error'));
   },15000);set.call(node,attr,result.url);}if(!node.isConnected)release?.();}catch{release?.();if(resourceVersions.get(node)!==version)return;if(type==='script')scriptFailure(node);node.dispatchEvent(new Event('error'));}
  }else if(node.tagName==='SCRIPT'&&!node.src&&node.textContent&&!['importmap','application/json','application/ld+json'].includes(node.type)){prepared.add(node);const source=node.textContent;
   // Preserve synchronous insertion when the classic script needs no rewrite.
   if(node.type!=='module'&&!/location|history|\bimport\b|\bexport\b/.test(source))return;
   node.textContent='';try{const result=await request('script',{source,module:node.type==='module'});if(result.imports)installImports(result.imports);node.textContent=result.source;}catch{scriptFailure(node);node.dispatchEvent(new Event('error'));}}
  for(const child of node.children||[])prepare(child).catch(()=>{});
 }
 const resourceTags=new Set(['STYLE','IMG','SCRIPT','LINK','IFRAME','SOURCE','VIDEO','AUDIO','OBJECT','EMBED','INPUT']);
 Element.prototype.removeAttribute=function(name){name=String(name).toLowerCase();if(resourceTags.has(this.tagName)&&name===assetAttribute(this)){
  resourceVersions.set(this,(resourceVersions.get(this)||0)+1);
  const values=originals.get(this);if(values)delete values[name];
  remove.call(this,'data-void-authored');remove.call(this,'data-void-original');remove.call(this,'data-void-source');
 }if(name==='srcset'||name==='poster'){const state=auxiliary.get(this);if(state)state[name]=undefined;const values=originals.get(this);if(values)delete values[name];remove.call(this,'data-void-'+name);}return remove.call(this,name);};
 Element.prototype.setAttribute=function(name,value){name=name.toLowerCase();
 if((this.tagName==='SCRIPT'||this.tagName==='LINK')&&name===assetAttribute(this))remove.call(this,'data-void-authored');
 if((name==='srcset'&&['IMG','SOURCE'].includes(this.tagName))||(name==='poster'&&this.tagName==='VIDEO')){const raw=String(value);remember(this,name,raw);this.removeAttribute('data-void-'+name);if(!raw){const state=auxiliary.get(this);if(state)state[name]='';return set.call(this,name,raw);}prepareAuxiliary(this);return;}if(resourceTags.has(this.tagName)&&name===assetAttribute(this))resourceVersions.set(this,(resourceVersions.get(this)||0)+1);if(resourceTags.has(this.tagName)&&[assetAttribute(this),'srcset','poster'].includes(name)&&value&&!/^(data:|blob:|about:|#)/i.test(value)){prepared.delete(this);this.removeAttribute('data-void-ready');remember(this,name,String(value));if(name==='srcset'||name==='poster'){prepareAuxiliary(this);return;}if(this.isConnected||['IMG','VIDEO','AUDIO'].includes(this.tagName))prepare(this);return;}if(resourceTags.has(this.tagName)&&name===assetAttribute(this)){const values=originals.get(this);if(values)delete values[name];this.removeAttribute('data-void-original');this.removeAttribute('data-void-source');}return set.call(this,name,value);};
 for(const [ctor,name]of [[HTMLImageElement,'src'],[HTMLScriptElement,'src'],[HTMLLinkElement,'href'],[HTMLIFrameElement,'src'],[HTMLMediaElement,'src'],[HTMLSourceElement,'src'],[HTMLImageElement,'srcset'],[HTMLSourceElement,'srcset'],[HTMLVideoElement,'poster']]){const descriptor=Object.getOwnPropertyDescriptor(ctor.prototype,name);if(descriptor?.configurable)Object.defineProperty(ctor.prototype,name,{get(){
  const raw=originals.get(this)?.[name]??(name===assetAttribute(this)?nativeGet.call(this,'data-void-original'):null);
  if(raw==null)return descriptor.get.call(this);
  if(name==='srcset')return raw;
  try{return absolute(raw);}catch{return raw;}
 },set(value){prepared.delete(this);this.setAttribute(name,value);},configurable:true});}
 // Audio(url) sets its source internally, bypassing the JS src descriptor.
 if(typeof window.Audio==='function')window.Audio=new Proxy(window.Audio,{
  construct(target,args,ctor){
   const audio=Reflect.construct(target,[],ctor);
   if(args.length&&args[0]!==undefined)audio.src=String(args[0]);
   return audio;
  }
 });
 // Attribute and selector reads must describe the destination resource, not its embedded data URL.
 Element.prototype.getAttribute=function(name){
  if((this.tagName==='SCRIPT'||this.tagName==='LINK')&&String(name).toLowerCase()===assetAttribute(this)){
   const raw=nativeGet.call(this,'data-void-authored');
   if(raw!=null)return raw;
  }
  const original=originals.get(this)?.[name]||(name===assetAttribute(this)?nativeGet.call(this,'data-void-original'):null);return original??nativeGet.call(this,name);};
 const originalSelector=selector=>typeof selector==='string'?selector.replace(/\[(src|href)([~|^$*]?=|\s*\])/gi,'[data-void-original$2'):selector;
 for(const proto of [Document.prototype,Element.prototype])for(const name of ['querySelector','querySelectorAll']){const native=proto[name];proto[name]=function(selector){const result=native.call(this,selector),fallback=originalSelector(selector);if(fallback===selector)return result;if(name==='querySelector'?result:result.length)return result;
  const authored=native.call(this,fallback.replaceAll('[data-void-original','[data-void-authored'));
  return (name==='querySelector'?authored:authored.length)?authored:native.call(this,fallback);};}
 function prepareInsertion(parent,node){
  if(!parent||!parent.isConnected&&parent.nodeType!==9||!node||![1,11].includes(node.nodeType))return;
  const scripts=node.nodeType===1&&node.tagName==='SCRIPT'?[node]:[...node.querySelectorAll('script')];
  for(const script of scripts)prepare(script).catch(()=>scriptFailure(script));
  if(node.nodeType===1)prepare(node).catch(()=>{});else for(const child of node.children)prepare(child).catch(()=>{});
 }
 Node.prototype.appendChild=function(node){prepareInsertion(this,node);return insert.call(this,node,null);};Node.prototype.insertBefore=function(node,before){prepareInsertion(this,node);return insert.call(this,node,before);};
 const replace=Node.prototype.replaceChild;Node.prototype.replaceChild=function(node,old){prepareInsertion(this,node);return replace.call(this,node,old);};
 for(const proto of [Element.prototype,DocumentFragment.prototype,Document.prototype])for(const name of ['append','prepend','replaceChildren']){const native=proto[name];if(native)proto[name]=function(...nodes){for(const node of nodes)prepareInsertion(this,node);return native.apply(this,nodes);};}
 for(const name of ['before','after','replaceWith']){const native=Element.prototype[name];Element.prototype[name]=function(...nodes){for(const node of nodes)prepareInsertion(this.parentNode,node);return native.apply(this,nodes);};}
 const adjacent=Element.prototype.insertAdjacentElement;Element.prototype.insertAdjacentElement=function(position,node){prepareInsertion(/^(beforebegin|afterend)$/i.test(position)?this.parentNode:this,node);return adjacent.call(this,position,node);};
 new MutationObserver(records=>{
  for(const record of records){
   if(record.type==='attributes'){prepareStyle(record.target,true);continue;}
   const parent=record.type==='characterData'?record.target.parentNode:record.target;
   if(parent?.tagName==='STYLE')prepareStyle(parent,false);
   for(const node of record.addedNodes)if(node.nodeType===1&&!prepared.has(node))prepare(node).catch(()=>{});
  }
 }).observe(document,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['style']});
 new MutationObserver(records=>{if(records.some(record=>record.type==='childList'||record.target.tagName==='LINK'))updateIcons();}).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['rel','href','sizes','data-void-original']});
 addEventListener('error',event=>{if(event.target?.tagName==='SCRIPT')scriptFailure(event.target);else if(event instanceof ErrorEvent)send('script-diagnostic',{kind:['SecurityError','NotSupportedError'].includes(event.error?.name)?'unsupported':'runtime',url:event.filename||current.href,line:event.lineno});},true);
 document.addEventListener('error',event=>{
  const el=event.target;
  if((el?.tagName==='AUDIO'||el?.tagName==='VIDEO')&&[2,3,4].includes(el.error?.code))send('script-diagnostic',{kind:'media',mediaCode:el.error.code,url:current.href});
 },true);
 // Read only a current, explicit player decision. A slow load is not a denial.
 if(/^(?:www\.|m\.)?youtube\.com$/.test(current.hostname)){
  let lastDecision;
  function playbackDecision(){
   if(current.pathname!=='/watch'){lastDecision=undefined;return}
   const id=current.searchParams.get('v');
   if(!id)return;
   try{
    const player=document.getElementById('movie_player');
    const info=player?.getPlayerResponse?.()||(current.href===config.url?window.ytInitialPlayerResponse:null);
    const source=info?.videoDetails?.videoId||player?.getVideoData?.()?.video_id;
    if(source&&source!==id)return;
    const status=info?.playabilityStatus?.status;
    const reason=status==='LOGIN_REQUIRED'?'login':status==='UNPLAYABLE'?'unavailable':
     player&&typeof window.MediaSource!=='function'?'no-mse':null;
    if(!reason||lastDecision===id+reason)return;
    lastDecision=id+reason;
    send('script-diagnostic',{kind:'media',mediaReason:reason,url:current.origin});
   }catch{/* A third-party player API may not be ready yet. */}
  }
  addEventListener('load',playbackDecision,{once:true});
  for(const event of ['yt-player-updated','yt-navigate-finish','yt-page-data-updated'])
   document.addEventListener(event,playbackDecision,true);
  document.addEventListener('click',event=>{
   if(event.target?.closest?.('#movie_player'))playbackDecision();
  },true);
 }
 addEventListener('unhandledrejection',()=>send('script-diagnostic',{kind:'promise',url:current.href}));
 addEventListener('securitypolicyviolation',event=>{if(event.effectiveDirective?.startsWith('script'))send('script-diagnostic',{kind:'csp',url:event.blockedURI||event.sourceFile||current.href,line:event.lineNumber});});
 addEventListener('click',event=>{const link=(event.composedPath?.()[0]||event.target)?.closest?.('a[href],area[href]');if(!link||event.defaultPrevented||event.button!==0)return;const value=link.getAttribute('href');if(!value||/^(javascript:|data:|blob:|mailto:|tel:)/i.test(value))return;event.preventDefault();const url=absolute(value);if(url.split('#')[0]===current.href.split('#')[0]&&new URL(url).hash){navigateLocation(url);let id=current.hash.slice(1);try{id=decodeURIComponent(id);}catch{}document.getElementById(id)?.scrollIntoView();return;}send('navigate',{url,newTab:event.ctrlKey||event.metaKey||link.target==='_blank'});});
 async function submit(form,submitter){const data=new FormData(form);if(submitter?.name)data.append(submitter.name,submitter.value);const url=new URL((submitter?.hasAttribute('formaction')?submitter.formAction:null)||(form.hasAttribute('action')?form.action:current.href),current),method=((submitter?.hasAttribute('formmethod')?submitter.formMethod:null)||form.method||'GET').toUpperCase();let body,headers={};if(method==='GET')url.search=new URLSearchParams([...data].map(([k,v])=>[k,typeof v==='string'?v:v.name]));else{const encoded=form.enctype==='multipart/form-data'?data:new URLSearchParams([...data].map(([k,v])=>[k,typeof v==='string'?v:v.name]));const request=new Request(url,{method,body:encoded});body=await request.arrayBuffer();headers=Object.fromEntries(request.headers);}send('navigate',{url:url.href,options:{method,body,headers},newTab:form.target==='_blank'});}
 addEventListener('submit',event=>{if(event.defaultPrevented)return;event.preventDefault();submit(event.target,event.submitter);});HTMLFormElement.prototype.submit=function(){submit(this);};
 addEventListener('message',event=>{if(event.source!==top||event.data?.voidHost!==config.token)return;const message=event.data;if(message.type==='audio-settings')tabAudio?.update(message.audio);if(message.type==='dispose-audio')tabAudio?.dispose();if(message.type==='socket-event')sockets.get(message.socketId)?.deliver(message.event,message.data);if(message.requestId){const item=waiting.get(message.requestId);if(item){waiting.delete(message.requestId);clearTimeout(item.timer);item.cleanup();message.error?item.reject(new TypeError(message.error)):item.resolve(message.result);}}if(message.type==='route'){const before=current.href;updateRoute(new URL(message.url));historyState=message.state;historyLength=message.length||historyLength;historyIndex=Number.isInteger(message.index)?message.index:historyIndex;dispatchEvent(new PopStateEvent('popstate',{state:historyState}));if(new URL(before).hash!==current.hash)dispatchEvent(new HashChangeEvent('hashchange',{oldURL:before,newURL:current.href}));}if(message.type==='cookies')cookie=message.value;if(message.type==='preferences'){config.shortcuts=message.shortcuts;config.scrolling=message.scrolling;pageScrolling.update(message.scrolling,message.scrollingSource);}if(message.type==='context-menu-enabled')contextMenu?.update(message.enabled===true,message.dismiss===true);if(message.type==='context-menu-position')contextMenu?.position(message);if(message.type==='measure')measure();});
 addEventListener('keydown',event=>{if(!event.isTrusted||event.repeat||event.isComposing||event.defaultPrevented||event.getModifierState('AltGraph'))return;const edit=event.composedPath().some(node=>node.isContentEditable||node.closest?.('input,textarea,[contenteditable]:not([contenteditable="false"])'));if(edit&&((event.ctrlKey||event.metaKey)&&/^Key[ACVXYZ]$/.test(event.code)||event.altKey&&(event.key==='Dead'||event.key.length===1&&!/^[a-z0-9,.[\]\/\\]$/i.test(event.key))))return;const binding=[event.ctrlKey&&'Control',event.altKey&&'Alt',event.shiftKey&&'Shift',event.metaKey&&'Meta',event.code].filter(Boolean).join('+');if(edit&&(binding===config.shortcuts?.panic||binding===config.shortcuts?.duplicateTab))return;if(Object.values(config.shortcuts||{}).includes(binding)){event.preventDefault();send('shortcut',{binding});}});
 const title=()=>send('title',{title:document.title});new MutationObserver(title).observe(document.head,{childList:true,subtree:true,characterData:true});
 function measure(){const nav=performance.getEntriesByType('navigation')[0];send('performance',{page:{url:current.href,loadTime:nav?.loadEventEnd||null,fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null,resources:performance.getEntriesByType('resource').length}});}
 if(config.refresh)setTimeout(()=>loc.replace(config.refresh.url),config.refresh.delay);
 document.addEventListener('DOMContentLoaded',()=>{updateIcons();send('visible');},{once:true});
 updateIcons();addEventListener('load',()=>{title();send('loaded');measure();},{once:true});
}

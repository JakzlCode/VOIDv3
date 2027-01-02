import {record,historyLog,capture} from '../public/diagnostics.js';
import {resourcePriority} from './request-scheduler.js';
import {installTabAudio} from '../public/tab-audio.js';
import {sharedResource,DocumentAssetCache} from './resource-cache.js';
import {cssResources,cssQuote,parseSrcset,decodeText} from './resource-syntax.js';
import {checkResourceCors,verifyIntegrity} from './resource-policy.js';
import {eventSourceClass} from './event-source.js';
import {createProxyFetch} from './fetch.js';
import {boundedState} from './bridge-policy.js';
import {createProxyXHR} from './xhr.js';
import {pageScrollLifecycle,pageViewportScrolling} from './page-scroll-lifecycle.js';
import {iconCandidates} from '../engine/site-icons.js';
import {destination,dataURL,json} from './url.js';
import {rewriteJavaScript,moduleSpecifiers} from './javascript.js';
import {installWorkers} from './worker.js';
import {pageRuntime} from './page-runtime.js';
import { pageContextMenu, frameMenuPoint } from './context-menu.js';
import {executableScript,scriptType,scriptResponse,diagnosticUrl,normalizeImportMap,resolveModule} from './script-policy.js';
export class Renderer {
 constructor(engine){this.engine=engine;this.contexts=new Map();}
 diagnostic(context,info){
  if(context.signal.aborted)return;const page=context.page;page.scriptDiagnostics??=[];
  const entry={at:Date.now(),kind:info.kind,url:diagnosticUrl(info.url||context.url,context.url),message:info.message?.slice(0,600),status:info.status,mime:info.mime?.slice(0,120),line:info.line,count:1};
  record('Err','Renderer',[entry.kind,entry.message,entry.mime,entry.line].filter(Boolean).join(' · '),{tab:page.id,url:/^https?:/.test(entry.url)?entry.url:context.url,status:entry.status});
  const existing=page.scriptDiagnostics.find(item=>item.kind===entry.kind&&item.url===entry.url&&item.status===entry.status&&item.message===entry.message);if(existing)existing.count++;else{page.scriptDiagnostics.push(entry);if(page.scriptDiagnostics.length>30)page.scriptDiagnostics.shift();}
  if(info.required&&['http','mime','load','module'].includes(info.kind)&&!page.scriptWarning){page.scriptWarning=true;this.engine.emit('script-warning',{id:page.id,message:'Some required scripts could not load.'});}
 }
 recordScriptResponse(context,response,module=false){if(context.signal.aborted)return;const page=context.page;page.scriptResponses??=[];page.scriptResponses.push({at:Date.now(),url:diagnosticUrl(response.url,context.url),status:response.status,mime:scriptType(new Headers(response.headers).get('content-type')).slice(0,120),kind:module?'module':'classic'});if(page.scriptResponses.length>30)page.scriptResponses.shift();}
 rewrite(source,base,options={},context){
  context.signal.throwIfAborted();
  context.transforms??=new Map();const key=base+'\0'+!!options.module+'\0'+source.length,cached=context.transforms.get(key);if(cached?.source===source){if(options.onModuleImports&&cached.imports)options.onModuleImports(cached.imports);context.transformHits=(context.transformHits||0)+1;return cached.result;}
  let imports;
  const begin=performance.now(),result=rewriteJavaScript(source,base,{...options,onModuleImports:options.module?values=>{imports=values;options.onModuleImports?.(values)}:undefined,playerDocument:context.playerDocument,onDiagnostic:entry=>this.diagnostic(context,{...entry,url:base})});context.jsMs=(context.jsMs||0)+performance.now()-begin;
  const size=(key.length+source.length+result.length)*2;if(size<=2097152){if(cached){context.transformBytes-=cached.size;context.transforms.delete(key);}while(context.transforms.size&&(context.transforms.size>=64||(context.transformBytes||0)+size>2097152)){const old=context.transforms.keys().next().value;context.transformBytes-=context.transforms.get(old).size;context.transforms.delete(old);}context.transforms.set(key,{source,result,size,imports});context.transformBytes=(context.transformBytes||0)+size;}return result;
 }
 context(page,url,parent=null){const owner=new AbortController(),signal=AbortSignal.any([parent?.signal||page.controller.signal,owner.signal]);if(signal.aborted)throw new DOMException('Aborted','AbortError');const depth=parent?parent.depth+1:0;if(page.tokens.size>=128)throw new Error('Embedded page context limit reached.');if(depth>5)throw new Error('Embedded page nesting limit reached.');const context={owner,signal,playerDocument:!parent&&/^https:\/\/(?:www\.|m\.)?youtube\.com\//i.test(url),documentId:page.documentId,rootSignal:parent?.rootSignal||signal,depth,token:crypto.randomUUID(),page,url,parent,window:null,modules:new Map(),assets:new DocumentAssetCache(globalThis.navigator?.deviceMemory<=4?16*1024*1024:undefined),sockets:new Map(),requests:new Map(),importMap:{}};this.contexts.set(context.token,context);page.tokens.add(context.token);return context;}
 async fetch(url,context,priority=1,options={}){
  // Returned data URLs are readable by their caller. Passive foreign assets must
  // not contain ambient credentials; explicit CORS resources retain that contract.
  const credentials=options.cors?(options.credentials||'same-origin'):options.credentials==='omit'?'omit':'same-origin';
  return this.engine.transport.fetch(url,{source:context.url,signal:context.signal,resource:true,maxBytes:options.maxBytes,tabId:context.page.id,documentSignal:context.page.controller.signal,credentials,cors:!!options.cors,priority,mode:options.document?'same-origin':'cors',checkResponse:options.cors?response=>checkResourceCors(response,context.url,credentials):undefined});
 }
 async resource(url,context,kind='asset',module=false,options={},hint){if(context.signal.aborted)throw new DOMException('Aborted','AbortError');url=destination(url,context.base||context.url);if(kind==='document'&&new URL(url).origin!==new URL(context.url).origin)throw new Error('Cross-origin embedded documents are unavailable in the standalone proxy.');const parsed=new URL(url),fragment=parsed.hash;if(kind==='asset')parsed.hash='';url=parsed.href;const key=(kind==='script'&&module?'module':kind)+':'+url+':'+JSON.stringify(options)+':'+this.engine.jar.cookieHeader(url)+(kind==='document'?':'+crypto.randomUUID():'');const withFragment=value=>fragment&&kind==='asset'?{...value,url:value.url+fragment}:value;
  try{return withFragment(await sharedResource(context,key,async context=>{if(kind==='script'&&module)return this.module(url,context,false,options);const priority=hint??resourcePriority(kind);const response=await this.fetch(url,context,priority,{...options,document:kind==='document'});context.signal.throwIfAborted();const responseHeaders=new Headers(response.headers);if(kind==='script')this.recordScriptResponse(context,response);context.responsePolicy(responseHeaders);if(response.status>=400){if(kind==='script')this.diagnostic(context,{kind:'http',url,status:response.status,mime:responseHeaders.get('content-type'),message:'The script request was rejected.'});const error=new Error(`Resource returned HTTP ${response.status}`);error.kind='http';throw error;}if(options.cors||options.integrity)checkResourceCors(response,context.url,options.cors?options.credentials||'same-origin':'same-origin');await verifyIntegrity(response.bytes,options.integrity);context.signal.throwIfAborted();const type=responseHeaders.get('content-type')||'application/octet-stream';
   if(kind==='document'){if(new URL(response.url).origin!==new URL(context.url).origin)throw new Error('Cross-origin embedded documents are unavailable in the standalone proxy.');const child=this.context(context.page,response.url,context);child.parent=this.contexts.get(context.token)||context;try{return {url:dataURL(await this.html(decodeText(response.bytes,type,'html'),child),'text/html;charset=utf-8'),frameToken:child.token};}catch(error){this.releaseContext(child);throw error;}}
   if(kind==='css')return{url:dataURL(await this.css(decodeText(response.bytes,type,'css'),response.url,context),'text/css;charset=utf-8')};
   if(kind==='script'){const failure=scriptResponse(response);if(failure){this.diagnostic(context,{...failure,url});throw new Error(failure.message);}return {url:dataURL(this.rewrite(decodeText(response.bytes,type),response.url,{},context),'text/javascript;charset=utf-8')};}
   return {url:dataURL(response.bytes,type)};
  }));}catch(error){if(!context.signal.aborted)this.diagnostic(context,{kind:error.kind||'resource',message:'A page resource could not load.',url});throw error;}
 }
 async css(source,base,context,seen=new Set()){
  const key=new URL(base);key.hash='';if(seen.has(key.href)||seen.size>12)return '';seen=new Set([...seen,key.href]);
  if(!/url\(|@import/i.test(source))return source;
  const urls=new Map();
  const tokens=cssResources(source);if(tokens.length>4096)throw new Error('Too many resources in one stylesheet.');const replacements=await Promise.all(tokens.map(async token=>{
   const raw=token.value;if(!raw||/^(data:|blob:|#)/i.test(raw))return source.slice(token.start,token.end);
   try{const url=destination(raw,base);if(token.kind==='import'){const response=await this.fetch(url,context,0);if(response.status>=400)throw new Error('Stylesheet import failed');const css=await this.css(decodeText(response.bytes,new Headers(response.headers).get('content-type'),'css'),response.url,context,seen);return 'url('+cssQuote(dataURL(css,'text/css;charset=utf-8'))+')';}
    // Duplicate unicode ranges and sprite references often use one URL.
    // Share work only within this stylesheet and its cancellation scope.
    if(!urls.has(url))urls.set(url,this.resource(url,context).then(r=>'url('+cssQuote(r.url)+')'));
    return await urls.get(url);
   }catch(error){if(context.signal.aborted)throw error;this.diagnostic(context,{kind:error.kind||'resource',message:'A stylesheet resource could not load.',url:base});return 'url("data:,")';}
  }));context.signal.throwIfAborted();
  if(!tokens.length)return source;
  const parts=[];let cursor=0;
  for(let i=0;i<tokens.length;i++){
   parts.push(source.slice(cursor,tokens[i].start),replacements[i]);cursor=tokens[i].end;
  }
  parts.push(source.slice(cursor));return parts.join('');
 }
 async srcset(source,base,context){const candidates=parseSrcset(String(source));if(candidates.length>128)throw new Error('Too many responsive image candidates.');return (await Promise.all(candidates.map(async item=>{let url=item.url;if(!/^(data:|blob:)/i.test(url))try{url=(await this.resource(destination(url,base),context)).url;}catch(error){if(context.signal.aborted)throw error;return '';}return url+(item.descriptor?' '+item.descriptor:'');}))).filter(Boolean).join(', ');}
 resolve(spec,base,context){return destination(resolveModule(spec,base,context.importMap),base);}
 async module(url,context,required=false,options={}){
  url=destination(url,context.url);
  const load=async()=>{
   context.signal.throwIfAborted();
   const pending=[url],seen=new Set(),sources=new Map();
   while(pending.length){const batch=[];while(pending.length&&batch.length<8){const target=pending.shift();if((context.modules.has(target)&&!(target===url&&options.integrity))||seen.has(target))continue;if(context.modules.size+seen.size>=250)throw new Error('The module graph is too large.');seen.add(target);batch.push(target);}
    await Promise.all(batch.map(async target=>{const response=await this.engine.transport.fetch(target,{source:context.url,signal:context.signal,resource:true,tabId:context.page.id,documentSignal:context.page.controller.signal,credentials:options.credentials||'same-origin',cors:true,priority:1,checkResponse:response=>checkResourceCors(response,context.url,options.credentials||'same-origin')});this.recordScriptResponse(context,response,true);const failure=scriptResponse(response,true);if(failure){this.diagnostic(context,{...failure,url:target,required});throw new Error(failure.message);}checkResourceCors(response,context.url,options.credentials||'same-origin');if(target===url)await verifyIntegrity(response.bytes,options.integrity);context.signal.throwIfAborted();const source=decodeText(response.bytes,'text/javascript;charset=utf-8');// Discover static imports during the rewrite. Release the AST before fetching children.
     const rewritten=this.rewrite(source,response.url,{module:true,resolveImport:(spec,from)=>this.resolve(spec,from,context),
      onModuleImports:imports=>{for(const spec of imports)pending.push(this.resolve(spec,response.url,context))}},context);
     sources.set(target,rewritten);}));
   }
   context.signal.throwIfAborted();for(const [target,rewritten]of sources){
    // Browsers key modules by URL. Equal bytes from separate module URLs must
    // still have separate bindings and evaluation, even after data embedding.
    const value=context.modules.get(target)||dataURL(rewritten,'text/javascript;charset=utf-8')+'#module-'+context.modules.size;context.modules.set(target,value);}
   return {url:context.modules.get(url),imports:Object.fromEntries(context.modules)};
  };
  const job=(context.moduleQueue||Promise.resolve()).then(load);context.moduleQueue=job.catch(()=>{});try{return await job;}catch(error){if(!context.signal.aborted)this.diagnostic(context,{kind:'module',url,message:'A module or its dependencies could not load.',required});throw error;}
 }
 async inlineScript(source,context,module=false,required=false){if(module)for(const spec of moduleSpecifiers(source,info=>this.diagnostic(context,{...info,url:context.url})))await this.module(this.resolve(spec,context.base||context.url,context),context,required);return {source:this.rewrite(source,context.base||context.url,{module,resolveImport:(spec,base)=>this.resolve(spec,base,context)},context),imports:module?Object.fromEntries(context.modules):undefined};}
 async html(source,context){
  const begun=performance.now();context.rewriteMs=0;
  const doc=new DOMParser().parseFromString(source,'text/html');
  // DOMParser disables scripting. Its noscript descendants must not become active directives.
  for(const fallback of doc.querySelectorAll('noscript'))fallback.remove();
  let base=context.url,fixedBase=false;const originalBase=doc.querySelector('base[href]');if(originalBase)try{base=destination(originalBase.getAttribute('href'),base);fixedBase=true;}catch{}context.base=base;context.fixedBase=fixedBase;
  let refresh=null;const refreshMeta=doc.querySelector('meta[http-equiv="refresh" i]');if(refreshMeta){const match=(refreshMeta.content||'').match(/^\s*(\d+(?:\.\d+)?)\s*(?:;\s*url\s*=\s*(.+))?$/i);if(match)try{refresh={delay:Math.min(Number(match[1])*1000,600000),url:destination((match[2]||context.url).replace(/^["']|["']$/g,''),base)};}catch{}}

  const favicons=!context.parent?iconCandidates(doc,base):[];
  for(const node of doc.querySelectorAll('base,meta[http-equiv]'))node.remove();
  context.importMap={imports:{},scopes:{}};
  for(const map of doc.querySelectorAll('script[type="importmap"]')){try{const normalized=normalizeImportMap(JSON.parse(map.textContent),base);Object.assign(context.importMap.imports,normalized.imports);Object.assign(context.importMap.scopes,normalized.scopes);}catch{this.diagnostic(context,{kind:'module',message:'An import map could not be parsed.'});}map.remove();}
  const jobs=[];
  for(const el of doc.querySelectorAll('*')){

   for(const attr of [...el.attributes]){if(attr.name.startsWith('on'))el.setAttribute(attr.name,this.rewrite(attr.value,base,{},context));}
   if(el.hasAttribute('style'))jobs.push(this.css(el.getAttribute('style'),base,context).then(value=>el.setAttribute('style',value)));
   if(el.tagName==='STYLE')el.setAttribute('data-void-ready','');
   if(el.tagName==='STYLE')jobs.push(this.css(el.textContent,base,context).then(value=>el.textContent=value));
   for(const attr of ['href','action','formaction'])if(el.hasAttribute(attr)&&!(el.tagName==='LINK'&&attr==='href')){try{const value=el.getAttribute(attr);
    // The injected base tracks the active SPA route. Freezing a relative link
    // here would make later fragment clicks navigate back to the initial URL.
    if(!fixedBase&&attr==='href'&&['A','AREA'].includes(el.tagName)&&!/^javascript:/i.test(value))continue;
    el.setAttribute(attr,/^javascript:/i.test(value)?'javascript:'+this.rewrite(value.slice(11),base,{},context):new URL(value,base).href);}catch{el.removeAttribute(attr);}}
   if(el.hasAttribute('srcset')&&['IMG','SOURCE'].includes(el.tagName)){el.setAttribute('data-void-srcset',el.getAttribute('srcset'));el.removeAttribute('srcset');}
   const tag=el.tagName;
   if(tag==='SCRIPT'){
    const type=scriptType(el.type);if(!executableScript(el.type))continue;el.setAttribute('data-void-ready','');const src=el.getAttribute('src'),options={integrity:el.getAttribute('integrity')||'',cors:el.hasAttribute('crossorigin'),credentials:el.getAttribute('crossorigin')==='use-credentials'?'include':el.hasAttribute('crossorigin')||type==='module'?'same-origin':'include'};
    // Chunk registries use the authored attribute. Keep the resolved URL
    // separately for IDL reads and the actual resource request.
    if(src&&!/^(data:|blob:)/i.test(src))el.setAttribute('data-void-authored',src);
    // Classic async scripts are not parser dependencies. Let the page's
    // normal dynamic loader fetch, rewrite and integrity-check them once.
    if(src&&el.hasAttribute('async')&&type!=='module'&&!/^(data:|blob:)/i.test(src)){
     try{
      const url=destination(src,base);
      el.setAttribute('data-void-original',url);
      el.removeAttribute('src');
      el.removeAttribute('data-void-ready');
      el.textContent='';
     }catch{this.diagnostic(context,{kind:'load',url:base,message:'Invalid asynchronous script URL.'});el.remove();}
     continue;
    }
    jobs.push((async()=>{if(src){if(/^(data:|blob:)/i.test(src))return;const url=destination(src,base);el.setAttribute('data-void-original',url);if(type==='module')el.src=(await this.module(url,context,true,options)).url;else el.src=(await this.resource(url,context,'script',false,options,resourcePriority('script',el.getAttribute('fetchpriority'),!el.hasAttribute('async')&&!el.hasAttribute('defer')))).url;el.removeAttribute('integrity');}else {const result=await this.inlineScript(el.textContent,context,type==='module',true);el.textContent=result.source;}})().catch(()=>{this.diagnostic(context,{kind:'load',url:src||base,message:'A document script could not load.',required:!el.async});el.remove();}));continue;
   }
   if(tag==='LINK'){
    const href=el.getAttribute('href'),relations=el.rel.toLowerCase().split(/\s+/);
    if(relations.some(r=>['icon','apple-touch-icon','apple-touch-icon-precomposed'].includes(r))){if(href)try{el.setAttribute('data-void-original',new URL(href,base).href);}catch{}el.removeAttribute('href');el.setAttribute('data-void-ready','');continue;}
    if(!href||/^(data:|blob:|#)/i.test(href))continue;
    let url;try{url=destination(href,base);}catch{el.removeAttribute('href');continue;}
    el.setAttribute('data-void-authored',href);el.setAttribute('href',url);el.setAttribute('data-void-original',url);
    if(relations.includes('stylesheet')){el.setAttribute('data-void-ready','');jobs.push(this.resource(url,context,'css',false,{integrity:el.getAttribute('integrity')||'',cors:el.hasAttribute('crossorigin'),credentials:el.getAttribute('crossorigin')==='use-credentials'?'include':el.hasAttribute('crossorigin')?'same-origin':'include'},resourcePriority('css',el.getAttribute('fetchpriority'))).then(r=>{el.href=r.url;el.removeAttribute('integrity');}).catch(()=>el.remove()));}
    else if(relations.some(r=>['preload','prefetch','modulepreload','preconnect','dns-prefetch'].includes(r)))el.removeAttribute('href');continue;
   }
   if(['IMG','SOURCE','VIDEO','AUDIO','INPUT','IFRAME','EMBED','OBJECT'].includes(tag)){
    if(tag==='IFRAME')el.setAttribute('sandbox','allow-scripts allow-forms allow-downloads');const attr=tag==='OBJECT'?'data':'src',raw=el.getAttribute(attr);if(raw&&!/^(data:|blob:|about:)/i.test(raw)){try{el.setAttribute('data-void-source',destination(raw,base));el.removeAttribute(attr);}catch{el.removeAttribute(attr);}}else el.setAttribute('data-void-ready','');
    if(el.hasAttribute('poster')&&!/^(data:|blob:)/i.test(el.getAttribute('poster')))jobs.push(Promise.resolve().then(()=>this.resource(destination(el.getAttribute('poster'),base),context)).then(r=>el.setAttribute('poster',r.url)).catch(()=>el.removeAttribute('poster')));
   }
  }
  for(const meta of doc.querySelectorAll('meta[charset]'))meta.setAttribute('charset','utf-8');
  await Promise.all(jobs);context.signal.throwIfAborted();if(!context.parent&&!context.signal.aborted)this.engine.favicons?.discover(context.page,favicons,base);const imports=Object.fromEntries(context.modules),bootstrap=doc.createElement('script');bootstrap.setAttribute('data-void-ready','');bootstrap.textContent=`(${pageRuntime.toString()})(${json({token:context.token,url:context.url,base:fixedBase?base:null,storage:this.engine.jar.snapshot(context.url,context.page.id),state:Object.hasOwn(context,'state')?context.state:context.page.entries[context.page.index]?.state,historyLength:context.historyLength||context.page.entries.length,historyIndex:context.historyIndex??context.page.index,audio:context.page.audio,shortcuts:this.engine.preferences.shortcuts,scrolling:pageViewportScrolling(this.engine.preferences.scrolling,!context.parent),imports,importMap:context.importMap,refresh})},${resolveModule.toString()},${this.engine.preferences.scrolling?.enabled===true?this.engine.pageScrollingSource||'undefined':'undefined'},${pageScrollLifecycle.toString()},${createProxyXHR.toString()},${createProxyFetch.toString()},${installTabAudio.toString()},${boundedState.toString()},${pageContextMenu.toString()},${frameMenuPoint.toString()},${capture.toString()},${eventSourceClass.toString()},${installWorkers.toString()});`;
  const im=doc.createElement('script');im.type='importmap';im.setAttribute('data-void-ready','');im.textContent=json({imports});
  const b=doc.createElement('base');b.href=base;
  const csp=doc.createElement('meta');csp.httpEquiv='Content-Security-Policy';csp.content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' data: blob:; style-src 'unsafe-inline' data: blob:; img-src data: blob:; font-src data: blob:; media-src data: blob:; frame-src about: data: blob:; connect-src 'none'; form-action 'none'; base-uri https: http:";
  // The player fetches embedded response data via the browser. Permit only
  // inline data in this case. HTTP, WebSocket and blob connections stay blocked.
  if(context.playerDocument)
   csp.content=csp.content.replace("connect-src 'none'","connect-src data:");
  doc.head.prepend(csp,b,im,bootstrap);context.rewriteMs=performance.now()-begun;return '<!doctype html>'+doc.documentElement.outerHTML;
 }
 releaseContext(context){
  context.window?.postMessage({voidHost:context.token,type:'dispose-audio'},'*');context.owner.abort();
  for(const controller of context.requests.values())controller.abort();context.requests.clear();
  for(const socket of context.sockets.values()){socket.onopen=socket.onmessage=socket.onerror=socket.onclose=null;try{if(this.engine.closeRelaySocket)this.engine.closeRelaySocket(socket);else socket.close();}catch{}this.engine.releaseRelaySocket?.(socket);}context.sockets.clear();
  for(const key of ['assets','modules','transforms','preflights'])context[key]?.clear();context.transformBytes=0;context.moduleQueue=null;
  this.contexts.delete(context.token);context.page.tokens.delete(context.token);context.window=null;context.parent=null;
 }
 release(page){for(const token of [...page.tokens]){const context=this.contexts.get(token);if(context)this.releaseContext(context);}page.tokens.clear();}
}

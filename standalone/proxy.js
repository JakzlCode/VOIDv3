import {record,historyLog,capture} from '../public/diagnostics.js';
import {mediaFailure} from './media-stream.js';
import {workerGraph,workerImport} from './worker.js';
import {resourcePriority} from './request-scheduler.js';
import {pageViewportScrolling} from './page-scroll-lifecycle.js';
import {tabHistory} from '../public/tab-history.js';
import { WebsiteMenuBridge } from './website-menu-bridge.js';
import {normalizeTabAudio} from '../public/tab-audio.js';
import {BookmarkIcons} from '../engine/bookmark-icons.js';
import pageScrollingSource from 'void:page-scrolling';
import {SearchIcons} from '../engine/search-icons.js';
import {SiteIcons} from '../engine/site-icons.js';
import {MAX_PENDING_REQUESTS,pageMessage,requestId,validContextProof} from './bridge-policy.js';
import {fetchPolicy,exposedResponse} from './cors-policy.js';
import {resourceScope} from './resource-cache.js';
import {decodeText} from './resource-syntax.js';
import {withSignal} from './network-policy.js';
import {bareServers} from '../public/transport-config.js';
import {BareTransport} from './bare.js';
import {checkedRelayConfig} from '../public/relay-config.js';
import {Pool} from './pool.js';
import {Transport} from './transport.js';import {SiteSession} from './session.js';import {Renderer} from './renderer.js';import {destination} from './url.js';
export async function createProxy(element,options={}){return new StandaloneProxy(element,options);}
class StandaloneProxy extends EventTarget {
 constructor(element,options={}){super();this.element=element;this.queue=[];this.ready=false;this.pages=new Map();this.jar=new SiteSession();this.preferences={newWindowTabs:true,shortcuts:{}};this.pageScrollingSource=pageScrollingSource;this.relaySockets=new Set();this.renderer=new Renderer(this);this.websiteMenu=new WebsiteMenuBridge(this);element.ownerDocument?.addEventListener?.('fullscreenchange',()=>this.websiteMenu.sync());this.configureTransport(options);this.favicons=new SiteIcons({fetch:(url,options)=>this.transport.fetch(url,options),emit:(page,url)=>page.searchEngineId?this.emit('search-icon',{id:page.searchEngineId,url}):page.bookmarkId?this.emit('bookmark-icon',{id:page.bookmarkId,url,pageUrl:page.url}):this.emit('favicon',{id:page.id,url,pageUrl:this.favicons.pages.get(page)?.url||page.url}),validate:url=>{try{return destination(url);}catch{return null;}}});this.searchIcons=new SearchIcons(this.favicons);this.bookmarkIcons=new BookmarkIcons(this.favicons);addEventListener('message',event=>this.receive(event));this.boot();}
 // A closed page may still have a native WebSocket connection in flight in
 // libcurl 0.7.4. Keep that session reserved until native cleanup finishes.
 pruneRelaySockets(){for(const socket of this.relaySockets)if(socket.session_ptr===null)this.relaySockets.delete(socket);}
 releaseRelaySocket(socket){setTimeout(()=>{if(socket.session_ptr==null)this.relaySockets.delete(socket);},1);}
 closeRelaySocket(socket){
  // CurlWebSocket.close() ignores a pending handshake. Retire a late
  // connection before its receive loop can deliver anything to a stale page.
  if(socket.connected===false&&socket.session_ptr!=null){
   socket.onopen=()=>socket.close();
   socket.onmessage=()=>{};
   socket.onclose=socket.onerror=()=>this.releaseRelaySocket(socket);
  }
  socket.close();
 }
 configureTransport(options){
  const {mode='wisp'}=options.transport||{};
  const roots=bareServers(options.transport||{}).filter(r=>r.enabled).map(r=>r.endpoint);
  if(options.relays?.mode==='manual')roots.splice(1);
  const [endpoint='',backup='',...extraRoots]=roots;
  const rootKey=JSON.stringify(roots);
  const previous=this.transport;
  if(!options.restore&&previous&&mode===this.mode&&(mode==='wisp'||rootKey===this.rootKey)){
   if(mode==='bare'&&options.relays)previous.applyConfig(checkedRelayConfig(options.relays));
   return;
  }
  if(options.restore)this.bareTests?.clear();
  this.rootKey=rootKey;
  this.cancelTests();
  this.ready=false;this.mode=mode;
  if(previous){
   previous.changed=null;
   // Retire incomplete loads before their renderer can schedule work on the new endpoint.
   for(const page of this.pages.values())if(page.loading)this.command({type:'stop',id:page.id});
   for(const context of this.renderer.contexts.values())for(const pending of context.requests.values())pending.abort();
   for(const socket of this.relaySockets)try{this.closeRelaySocket(socket);}catch{}
   previous.destroy();
   // libcurl's WASM and closing socket cache are global across Wisp generations.
   if(previous.capabilities.websocket){this.closingLinks=(previous.wisp||previous).closingLinks;this.wasm=(previous.wisp||previous).wasm;this.wasm?.catch(()=>{this.wasm=null;});}
  }
  const Adapter=mode==='wisp'?Transport:Pool;
  const current=new Adapter(this.jar,counts=>{
   if(this.transport!==current)return;
   this.emit('requests',counts);
   if(this.host&&counts.connectionState==='CONNECTED'&&!current.recovering)this.connected();
  },{relayConfig:options.relays,scheduling:options.scheduling,endpoint,mode,backup,extraRoots});
  if(current.capabilities.websocket&&this.closingLinks){const wisp=current.wisp||current;wisp.closingLinks=this.closingLinks;wisp.wasm=this.wasm;}
  this.transport=current;current.setSelectedTab(this.activeId);
  current.hasOpenSockets=()=>{this.pruneRelaySockets();return this.relaySockets.size>0||[...this.renderer.contexts.values()].some(context=>context.sockets.size>0);};
  if(this.host)void this.startTransport();
 }
 async startTransport(manual=false){
  const active=this.transport;
  try{
   const connecting=manual?active.ensure({manual:true}):active.initialize();
   if(!manual)for(const message of this.queue.splice(0))this.command(message);
   await connecting;if(active===this.transport)this.connected();
  }catch(error){if(active===this.transport){this.reportConnectionFailure(error);if(manual)throw error;}}
 }
 configureScheduling(value){this.transport.configureScheduling(value);}
 relaySnapshot(){
  const t=this.transport,d=t.diagnostics();
  return {...d,state:this.mode==='bare'?t.state:d.state,effective:d.effective??t.queue.limit,
   management:this.testing?.progress||d.management,bareTests:this.bareTests||new Map(),
   recent:[...new Set([...d.recent,...(t.wisp?d.decisions:[]),...(this.serverEvents||[])])].sort((a,b)=>a.time-b.time).slice(-30),
   capabilities:t.capabilities};
 }
 serverEvent(event){
  this.serverEvents=[...(this.serverEvents||[]).slice(-29),{time:Date.now(),event}];
 }
 cancelTests(){
  this.testing?.abort.abort();
  (this.transport?.wisp||this.transport)?.cancelManagement();
 }
 async checkServers(rows){
  if(this.testing)throw Error('A server test is already running.');
  const t=this.transport,abort=new AbortController(),signal=abort.signal;
  const progress={kind:'test',total:rows.length,completed:0};
  const job=this.testing={abort,progress};
  this.bareTests??=new Map();
  try{
   for(const row of rows){
    signal.throwIfAborted();
    progress.endpoint=row.endpoint;t.notify();
    if(row.type==='wisp'){
     if(this.mode==='bare')continue;
     await (t.wisp||t).testRelays([row.endpoint]);
    }else{
     const member=t.members?.find(m=>m.client.root===row.endpoint);
     if(this.mode==='wisp'||Math.max(member?.client.retryAt||0,member?.stats.until||0,this.bareTests.get(row.endpoint)?.until||0)>Date.now())continue;
     const probe=new BareTransport(this.jar,null,{endpoint:row.endpoint});
     const stop=()=>probe.destroy();
     signal.addEventListener('abort',stop,{once:true});
     this.serverEvent('bare-test-start');
     try{
      await probe.ensure();
      const httpsMs=await probe.validate(probe.client,signal);
      signal.throwIfAborted();
      this.bareTests.set(row.endpoint,{time:Date.now(),ok:true,httpsMs,discovery:probe.initializationMs,totalMs:probe.initializationMs+httpsMs});
      this.serverEvent('bare-https-validated');
     }catch(error){
      signal.throwIfAborted();
      if(member&&probe.retryAt>Date.now())member.client.retryAt=Math.max(member.client.retryAt||0,probe.retryAt);
      this.bareTests.set(row.endpoint,{time:Date.now(),ok:false,kind:error.kind,unsupported:probe.unsupported,until:probe.retryAt||Date.now()+5000});
      this.serverEvent(probe.unsupported?'bare-unsupported':'bare-test-failed');
     }finally{
      signal.removeEventListener('abort',stop);stop();
      if(this.bareTests.size>210)this.bareTests.delete(this.bareTests.keys().next().value);
     }
    }
    progress.completed++;
   }
  }finally{if(this.testing===job)this.testing=null;if(t===this.transport)t.notify();}
 }
 async manageRelays(action,value){
  if(action==='check-servers'){await this.checkServers(value);return this.relaySnapshot();}
  if(action==='cancel'){this.cancelTests();return this.relaySnapshot();}
  if(action==='import-failed'||action==='configuration-changed'){this.serverEvent(action);return this.relaySnapshot();}
  if(action==='configure'&&this.mode==='bare'){this.transport.applyConfig(checkedRelayConfig(value));return this.relaySnapshot();}
  if(action==='test-bare'){
   const pool=this.transport;
   await Promise.all(pool.members.filter(m=>m.client!==pool.wisp).map(m=>pool.probe(m,true)));
   return this.relaySnapshot();
  }
  if(this.mode==='bare')throw new Error('Select Wisp or Hybrid to manage Wisp servers.');
  const active=this.transport.wisp||this.transport;
  if(action==='configure')await active.configure(value);
  else if(action==='switch'){
   try{await active.switchRelay(value);}
   catch(error){if(active===(this.transport.wisp||this.transport)&&!this.ready&&active.state==='UNAVAILABLE')this.reportConnectionFailure(error);throw error;}
  }
  else if(action==='test')await active.testRelays([value]);
  else if(action==='test-all')await active.testRelays(active.endpoints);
  else throw new Error('Unsupported relay action.');
  return this.relaySnapshot();
 }
 emit(type,data={}){this.dispatchEvent(new CustomEvent('message',{detail:{type,...data}}));}
 async boot(){try{await new Promise(resolve=>{this.element.onload=resolve;this.element.srcdoc='<!doctype html><html><head><style>html,body{margin:0;height:100%;overflow:hidden;background:#100d18}iframe{position:absolute;inset:0;border:0;width:100%;height:100%;background:white}iframe[hidden]{display:none}</style></head><body></body></html>';});this.host=this.element.contentDocument.body;await this.startTransport();
 }catch(error){this.reportConnectionFailure(error);}}
 reportConnectionFailure(error){
  if(error.kind!=='superseded')this.emit('fatal',{message:error.message,kind:error.kind||'relay',code:error.code,detail:error.detail});
 }
 retryConnection(){return this.startTransport(true);}
 connected(){if(this.ready)return;this.ready=true;this.emit('ready',{info:{engine:'Standalone document proxy',version:this.mode==='bare'?'Bare v3 · experimental':'1.0 · libcurl.js 0.7.4',transport:this.mode==='hybrid'?'Hybrid · Wisp + Bare v3':this.mode==='bare'?'Bare v3 · HTTP only':'libcurl / public Wisp',worker:'Not required for standalone files'}});for(const message of this.queue.splice(0))this.command(message);}
 send(type,data={}){const message={type,...data};if(['stop','close'].includes(type))this.queue=this.queue.filter(item=>item.id!==message.id||item.type!=='go');if(this.host&&(this.ready||this.transport.state!=='UNAVAILABLE'||type!=='go'))this.command(message);
 else{
  if(['go','stop','close'].includes(type))this.queue=this.queue.filter(item=>item.id!==message.id||item.type!=='go');
  if(type!=='stop'&&type!=='close'||!this.host)this.queue.push(message);
 }}
 state(page){this.emit('state',{id:page.id,url:page.url,requestedUrl:page.requestedUrl,title:page.title,loading:page.loading,loadStage:page.loadStage,error:page.error,errorKind:page.errorKind,errorCode:page.errorCode,errorDetail:page.errorDetail,remoteStatus:page.remoteStatus||0,history:page.entries.map(entry=>entry.url),index:page.index});}
 select(id){const previous=this.pages.get(this.activeId);this.activeId=id;this.transport.setSelectedTab?.(id);for(const page of this.pages.values())page.frame.hidden=page.id!==id;const active=this.pages.get(id);if(previous&&previous!==active)this.websiteMenu.sync(previous);if(active){this.websiteMenu.sync(active);if(active.url)this.state(active);}}
 close(id){const page=this.pages.get(id);if(!page)return;page.controller.abort();this.favicons.cancel(page);clearTimeout(page.timeout);page.frame.remove();this.renderer.release(page);delete this.jar.session[id];this.pages.delete(id);}
 async navigate(id,input,options={},action='push',targetIndex,restoration){
  let page=this.pages.get(id);if(!page){const frame=this.host.ownerDocument.createElement('iframe');frame.setAttribute('sandbox','allow-scripts allow-forms allow-downloads');frame.title='Proxied website';frame.allow='encrypted-media *; fullscreen *';frame.setAttribute('allowfullscreen','');this.host.append(frame);page={id,frame,audio:normalizeTabAudio(),entries:[],index:-1,tokens:new Set(),controller:new AbortController()};this.pages.set(id,page);this.select(this.activeId);
   const history=tabHistory(restoration?.history?.addresses,restoration?.history?.index,input);
   if(history){
    page.entries=history.addresses.map(url=>({url,state:null,documentId:null}));
    page.index=history.index;action='traverse';targetIndex=history.index;
   }
  }
  page.pendingIndex=action==='traverse'?targetIndex:null;
  const now=performance.now();if(!options.automatic||!page.redirectChain||now-page.redirectChain.started>15000)page.redirectChain={started:now,count:0};if(options.automatic&&++page.redirectChain.count>8){page.controller.abort();page.loading=false;page.loadStage='error';page.errorKind='redirect';page.error='The page repeatedly redirected itself. Reload it to try again.';this.state(page);return;}
  page.controller.abort();clearTimeout(page.timeout);this.renderer.release(page);page.documentId=null;page.controller=new AbortController();const controller=page.controller;page.loading=true;page.loadStage=this.transport.state==='CONNECTED'?'loading':'connecting';this.favicons.begin(page,input,controller.signal);page.remoteStatus=0;page.errorKind=null;page.errorCode=null;page.errorDetail=null;page.started=performance.now();page.firstDocumentMs=page.loadTime=page.networkTimings=page.performance=null;page.error=null;page.scriptDiagnostics=[];page.scriptResponses=[];page.scriptWarning=false;page.url=input;page.requestedUrl=input;page.title=typeof restoration?.title==='string'?restoration.title.slice(0,160):new URL(input).hostname;this.state(page);page.timeout=setTimeout(()=>{if(page.controller!==controller||!page.loading)return;controller.abort();this.renderer.release(page);page.documentId=null;page.pendingIndex=null;page.loading=false;page.loadStage='error';page.errorKind='response-timeout';page.error='The website took too long to load. Try reloading it.';record('Err','Navigation','Document timed out',{url:page.url,tab:id,transport:this.transport.capabilities.protocol,ms:Math.round(performance.now()-page.started)});this.state(page);},this.transport.state==='CONNECTED'?45000:90000);
  try{const response=await this.transport.fetch(input,{...options,tabId:id,documentSignal:controller.signal,priority:0,signal:controller.signal,credentials:'include'});if(controller.signal.aborted)return;page.url=response.url;if(new URL(input).origin!==new URL(page.url).origin)this.favicons.begin(page,page.url,controller.signal);page.loadStage='rendering';page.networkTimings=response.timings;this.state(page);const contentType=new Headers(response.headers).get('content-type')||'text/html';page.remoteStatus=response.status>=400?response.status:0;if(response.status>=400&&(!/html|xhtml/.test(contentType)||!response.bytes.byteLength))throw new Error(response.status===429?'The website is rate limiting requests (HTTP 429). Wait before retrying.':`The website returned HTTP ${response.status}.`);
   page.documentId=crypto.randomUUID();const entry={url:page.url,state:action==='traverse'?page.entries[targetIndex]?.state:action==='replace'?page.entries[page.index]?.state:null,documentId:page.documentId};
   const context=this.renderer.context(page,page.url);page.context=context;context.state=entry.state;context.historyIndex=action==='traverse'?targetIndex:action==='push'?page.index+1:page.index;context.historyLength=action==='push'?page.index+2:page.entries.length;
   let html;if(/html|xhtml/.test(contentType))html=decodeText(response.bytes,contentType,/html|xhtml/.test(contentType)?'html':'text');else if(/^text\//.test(contentType)||/json/.test(contentType)){html='<pre>'+decodeText(response.bytes,contentType,/html|xhtml/.test(contentType)?'html':'text').replace(/[<&]/g,c=>c==='<'?'&lt;':'&amp;')+'</pre>';}else if(/^(image|audio|video)\//.test(contentType)){const {dataURL}=await import('./url.js');const tag=contentType.startsWith('image')?'img':contentType.startsWith('audio')?'audio':'video';html=`<${tag} controls src="${dataURL(response.bytes,contentType)}">`;}else throw new Error('This content type cannot be displayed in the standalone browser.');
   const rendered=await this.renderer.html(html,context);if(controller.signal.aborted)return;if(action==='traverse'){page.index=targetIndex;page.entries[page.index]=entry;}else if(action==='replace'&&page.index>=0)page.entries[page.index]=entry;else{page.entries.splice(page.index+1);page.entries.push(entry);page.index=page.entries.length-1;}page.pendingIndex=null;page.frame.srcdoc=rendered;context.window=page.frame.contentWindow;this.state(page);
  }catch(error){if(controller.signal.aborted)return;this.renderer.release(page);page.documentId=null;page.pendingIndex=null;clearTimeout(page.timeout);page.loading=false;page.loadStage='error';page.errorKind=error.kind||'page';page.errorCode=error.code;page.errorDetail=error.detail;page.error=error.message||'The website could not be reached through the public relay.';this.state(page);}
 }
 traverse(page,index){if(!page||index<0||index>=page.entries.length)return;const entry=page.entries[index];if(page.documentId&&entry.documentId===page.documentId&&!page.controller.signal.aborted){page.pendingIndex=null;page.index=index;page.url=entry.url;page.context.url=entry.url;if(!page.context.fixedBase)page.context.base=entry.url;this.post(page.context,{type:'route',url:entry.url,state:entry.state,length:page.entries.length,index:page.index});this.state(page);}else this.navigate(page.id,entry.url,{},'traverse',index);}
 post(context,data){if(!context||context.signal.aborted||this.renderer.contexts.get(context.token)!==context)return;context.window?.postMessage({voidHost:context.token,...data},'*');}
 requestDiagnostic(context,url,kind,status){
  const messages={
   'api-http':'The API returned an HTTP error.',
   'rate-limit':'The service rate limit is active for this API request.',
   cors:'The website origin policy rejected an API request.',
   redirect:'The API request could not follow the redirect.',
   'response-timeout':'The API response timed out.',
   'queue-timeout':'The API request timed out in the relay queue.',
   transport:'The API request failed during transport.',
   connection:'The API connection failed.',
   certificate:'Certificate validation failed for the API request.',
   tls:'The secure API connection failed.',
   'wisp-protocol':'The relay could not carry the API request.',
   cancelled:'The page cancelled its API request.',
   resource:'The API request exceeded a resource limit.',
   request:'The API request could not be completed.'
  };
  if(!Object.hasOwn(messages,kind))kind='request';
  let target;try{target=new URL(url,context.url)}catch{return}
  const {origin,hostname:host}=target;
  const media=/(^|\.)googlevideo\.com$/.test(host)||
   (/^(?:www\.|m\.)?youtube\.com$/.test(host)&&target.pathname==='/youtubei/v1/player');
  this.renderer.diagnostic(context,{kind,url:origin,status,message:media?
   'Media request · '+messages[kind]+(status?' HTTP '+status:''):messages[kind]});
 }
 async receive(event){const raw=event.data,context=this.renderer.contexts.get(raw?.voidPage);if(!context)return;const page=context.page;
  if(this.pages.get(page.id)!==page||context.documentId!==page.documentId||context.signal.aborted)return;
  if(!context.window){try{if(raw.type!=='ready'||!event.source||!context.parent?.window||event.source.parent!==context.parent.window)return;}catch{return;}context.window=event.source;}if(event.source!==context.window)return;
  if(requestId(raw?.requestId)&&context.requests.has(raw.requestId))return;
  const main=page.context===context;let message,owned,delivered=false;
  try{
   if(raw.type==='console-entry'){
    if(event.origin!=='null'||!context.readyRecorded)return;
    const now=Date.now();
    if(!page.logStart||now-page.logStart>=1000){page.logStart=now;page.logCount=0}
    if(++page.logCount>250){historyLog.dropped++;return}
    try{const e=pageMessage(raw);record(e.level,'Website',e.message,{url:context.url,tab:page.id})}catch{}
    return;
   }
   message=pageMessage(raw);
   if(message.requestId){if(context.requests.has(message.requestId))return;if(context.requests.size>=MAX_PENDING_REQUESTS)throw new Error('Too many pending page requests.');owned=new AbortController();context.requests.set(message.requestId,owned);}
   let result,scope=owned?resourceScope(context,AbortSignal.any([context.signal,owned.signal])):context;
   if(message.type==='ready'&&!context.readyRecorded){context.readyRecorded=true;if(validContextProof(message.contextProof))context.menuProof=message.contextProof;const value=this.jar.cookieHeader(context.url,true);this.post(context,{type:'cookies',value});context.lastSentCookie=value;}
   if(message.type==='cancel-request'){context.requests.get(message.id)?.abort();return;}
   if(message.type==='fetch'){
    const options=message.options;

    const openMedia=metadata=>{
     const result=exposedResponse(metadata,context.url,options);
     if(!result.status||!context.window||scope.signal.aborted||typeof TransformStream==='undefined')return;
     const channel=new TransformStream(),writer=channel.writable.getWriter();
     try{
      context.window.postMessage({voidHost:context.token,requestId:message.requestId,result:{...result,stream:channel.readable}},'*',[channel.readable]);
     }catch{writer.releaseLock();return}
     // Reader cancellation should stop upstream work. An upstream failure
     // already has its own terminal reason and must not turn into cancellation.
     writer.closed.catch(()=>{if(!writer.upstreamFailed)owned.abort()});
     delivered=true;
     this.syncCookies();
     return writer;
    };
    const response=await this.transport.fetch(destination(message.url,context.url),{...options,openMedia,...fetchPolicy(this.transport,context,options),tabId:page.id,documentSignal:page.controller.signal,priority:1,source:context.url,signal:scope.signal});scope.signal.throwIfAborted();if(delivered)return;result=exposedResponse(response,context.url,options);if(result.status>=400)this.requestDiagnostic(context,result.url,'api-http',result.status);this.syncCookies();}
   else if(message.type==='audio-state'){context.audioActive=message.active;context.audioLimited=message.limited;this.audioState(page);}
   else if(message.type==='resource')result=await this.renderer.resource(message.url,scope,message.kind,message.module,message.options||{},resourcePriority(message.kind,message.fetchPriority));
   else if(message.type==='socket-open'){const active=this.transport;await withSignal(()=>active.ensure(),scope.signal);active.epoch.signal.throwIfAborted();scope.signal.throwIfAborted();if(context.sockets.has(message.socketId))throw new Error('Duplicate WebSocket identifier.');this.pruneRelaySockets();if(context.sockets.size>=16||this.relaySockets.size>=128)throw new Error('Too many WebSocket connections.');const id=String(message.socketId),socket=this.transport.socket(message.url,context.url,message.protocols);this.pruneRelaySockets();this.relaySockets.add(socket);context.sockets.set(id,socket);socket.onopen=()=>{record('Stream','Socket','WebSocket open',{url:message.url,tab:page.id});this.post(context,{type:'socket-event',socketId:id,event:'open',data:socket.protocol||''})};socket.onmessage=data=>this.post(context,{type:'socket-event',socketId:id,event:'message',data});socket.onclose=()=>{this.releaseRelaySocket(socket);context.sockets.delete(id);this.post(context,{type:'socket-event',socketId:id,event:'close'});};socket.onerror=()=>{record('Err','Socket','WebSocket error',{tab:page.id,url:message.url});this.releaseRelaySocket(socket);context.sockets.delete(id);this.post(context,{type:'socket-event',socketId:id,event:'error'});};}
   else if(message.type==='socket-send'){const socket=context.sockets.get(String(message.socketId));if(socket)socket.send(message.data instanceof ArrayBuffer?new Uint8Array(message.data):message.data);}
   else if(message.type==='socket-close'){const socket=context.sockets.get(String(message.socketId));if(socket){this.closeRelaySocket(socket);context.sockets.delete(String(message.socketId));}}
   else if(message.type==='worker')result=message.importOnly?await workerImport(this.renderer,scope,destination(message.url,context.url)):await workerGraph(this.renderer,scope,destination(message.url,context.url),message.module,message.credentials);
   else if(message.type==='css')result={source:await this.renderer.css(String(message.source),context.base||context.url,scope)};
   else if(message.type==='srcset')result={source:await this.renderer.srcset(String(message.source),context.base||context.url,scope)};
   else if(message.type==='module')result=await this.renderer.module(message.specifier?this.renderer.resolve(String(message.specifier),message.base||context.base||context.url,context):message.url,scope);
   else if(message.type==='script'){result=await this.renderer.inlineScript(String(message.source),scope,message.module);}
   else if(message.type==='favicon'&&main){this.favicons.discover(page,Array.isArray(message.icons)?message.icons.filter(value=>typeof value==='string'):[],context.base||context.url);}
   else if(message.type==='scrolling-installed')context.scrollingInstalled=true;
   else if(message.type==='script-diagnostic'){const kind=['load','runtime','csp','unsupported','worker','response-parse','promise','media'].includes(message.kind)?message.kind:'runtime';this.renderer.diagnostic(context,{kind,url:['response-parse','media','promise'].includes(kind)?new URL(message.url||context.url,context.url).origin:message.url,line:Number.isInteger(message.line)?message.line:undefined,message:{worker:'A dedicated worker script or dependency was unavailable. Check its origin, MIME type and module imports.','response-parse':'An API response could not be parsed as JSON.',promise:'A page promise was rejected without a handler.',media:mediaFailure(message,context.url),load:'A script element reported a load failure.',runtime:'A page script raised an exception.',csp:'The sandbox policy blocked a script operation.',unsupported:'A page requested an unsupported script capability.'}[kind],required:message.required===true&&kind==='load'});}
   else if(message.type==='cookie'){this.jar.setCookie(context.url,String(message.value),true);this.syncCookies(context);}
   else if(message.type==='storage'){this.jar.write(context.url,page.id,message.kind,message.items);}
   else if(message.type==='navigate'){const url=destination(message.url,context.url);if(main&&message.frameEscape&&new URL(url).origin===new URL(context.url).origin&&new URL(url).pathname===new URL(context.url).pathname){this.renderer.diagnostic(context,{kind:'unsupported',message:'The page requested a top-level browsing context.'});page.controller.abort();clearTimeout(page.timeout);page.loading=false;page.loadStage='error';page.errorKind='frame-context';page.error='This website requested a top-level browsing context. It may need to be opened directly in your browser.';this.state(page);return;}if(message.newTab&&this.preferences.newWindowTabs)this.emit('newtab',{url});else this.navigate(page.id,url,{...message.options,automatic:message.automatic},message.replace?'replace':'push');}
   else if(message.type==='reload')this.navigate(page.id,page.url,{automatic:message.automatic},'replace');
   else if(message.type==='history'&&main){const url=destination(message.url,context.url);if(new URL(url).origin!==new URL(context.url).origin)return;if(message.action==='push'&&page.index+1>=2000)throw new Error('Page history limit reached.');const entry={url,state:message.state,documentId:page.documentId};if(message.action==='replace')page.entries[page.index]=entry;else{page.entries.splice(page.index+1);page.entries.push(entry);page.index++;}page.url=url;context.url=url;if(!context.fixedBase)context.base=url;this.state(page);}
   else if(message.type==='traverse'&&main)this.traverse(page,(page.pendingIndex??page.index)+Number(message.delta));
   else if(message.type==='title'&&main){page.title=String(message.title||new URL(page.url).hostname);this.state(page);}
   else if(message.type==='visible'){this.syncPagePreferences(context);context.menuReady=true;context.menuEnabled=false;context.menuDismiss=false;if(main){clearTimeout(page.timeout);page.firstDocumentMs=performance.now()-page.started;page.loading=false;page.loadStage='ready';this.state(page);}this.websiteMenu.sync(page);}
   else if(['context-menu','context-menu-position','context-menu-dismiss'].includes(message.type))this.websiteMenu.receive(context,message);
   else if(message.type==='loaded'&&main){clearTimeout(page.timeout);page.loadTime=performance.now()-page.started;page.loading=false;page.loadStage='ready';this.state(page);}
   else if(message.type==='performance'&&main)page.performance=message.page;
   else if(message.type==='shortcut'&&main&&Object.values(this.preferences.shortcuts).includes(message.binding))this.emit('shortcut',{binding:message.binding});
   if(message.requestId){scope.signal.throwIfAborted();this.post(context,{requestId:message.requestId,result});}
  }catch(error){if(context.signal.aborted)return;if(message?.type==='fetch'&&owned)this.requestDiagnostic(context,message.url,owned.signal.aborted?'cancelled':error.kind);if(!delivered&&requestId(raw?.requestId))this.post(context,{requestId:raw.requestId,error:error.message});}finally{if(owned&&context.requests.get(message.requestId)===owned)context.requests.delete(message.requestId);}
 }
 audioState(page){const contexts=[...this.renderer.contexts.values()].filter(c=>c.page===page);this.emit('audio',{id:page.id,active:contexts.some(c=>c.audioActive),limited:contexts.some(c=>c.audioLimited)});}
 syncPagePreferences(context){
  this.post(context,{type:'audio-settings',audio:context.page.audio||normalizeTabAudio()});
  this.post(context,{type:'preferences',shortcuts:this.preferences.shortcuts,scrolling:pageViewportScrolling(this.preferences.scrolling,!context.parent),scrollingSource:this.preferences.scrolling?.enabled===true&&!context.scrollingInstalled?this.pageScrollingSource:undefined});
 }
 syncCookies(writer){
  const byURL=new Map();
  for(const context of this.renderer.contexts.values()){
   if(!context.window||!context.readyRecorded||context.signal.aborted)continue;
   if(!byURL.has(context.url))byURL.set(context.url,this.jar.cookieHeader(context.url,true));
   const value=byURL.get(context.url);
   // The writer updates document.cookie optimistically, even for rejected writes.
   if(context!==writer&&context.lastSentCookie===value)continue;
   this.post(context,{type:'cookies',value});context.lastSentCookie=value;
  }
 }
 async command(message){const page=this.pages.get(message.id);switch(message.type){
  case'tab-audio':if(page){page.audio=normalizeTabAudio(message.audio);for(const context of this.renderer.contexts.values())if(context.page===page)this.post(context,{type:'audio-settings',audio:page.audio});}break;
  case'go':this.navigate(message.id,message.url,{},'push',undefined,message);break;case'select':this.select(message.id);break;case'close':this.close(message.id);break;
  case'back':this.traverse(page,(page?.loading||page?.error||page?.loadStage==='stopped')&&page.pendingIndex==null&&page.entries[page.index]?.url!==page.url?page.index:(page?.pendingIndex??page?.index??0)-1);break;case'forward':this.traverse(page,(page?.pendingIndex??page?.index??0)+1);break;
  case'reload':if(page)this.navigate(page.id,page.url,{},'replace');break;
  case'stop':if(page){page.pendingIndex=null;page.controller.abort();clearTimeout(page.timeout);page.loadTime=performance.now()-page.started;page.loading=false;page.loadStage='stopped';this.state(page);}break;
  case'bookmark-icons':this.bookmarkIcons.reconcile(message.entries);break;
  case'preferences':this.preferences=message.preferences;this.searchIcons.reconcile(this.preferences.searchIcons);for(const context of this.renderer.contexts.values())this.syncPagePreferences(context);this.websiteMenu.sync();break;
  case'clear':for(const id of [...this.pages.keys()])this.close(id);this.jar.clear();this.searchIcons.clear();this.bookmarkIcons.clear();this.favicons.clear();this.emit('cleared');break;
  case'diagnostic':{const begin=performance.now(),active=this.transport;try{await active.ensure({manual:true});const r=await active.fetch('https://example.com/',{connectivityCheck:true});active.lastRoundTrip=Math.round(performance.now()-begin);this.emit('diagnostic',{ok:true,status:r.status,duration:this.transport.lastRoundTrip});}catch(error){this.emit('diagnostic',{ok:false,message:error.message,kind:error.kind,code:error.code,detail:error.detail});}break;}
  case'metrics':{const active=this.pages.get(this.activeId);this.post(active?.context,{type:'measure'});this.emit('metrics',{requestId:message.requestId,endpoint:this.transport.endpoint,reliability:this.transport.diagnostics(),activeRequests:this.transport.active,completedRequests:this.transport.completed,queuedRequests:this.transport.queue.length,scheduler:this.transport.queue.snapshot?.(this.transport.active,this.transport.state==='CONNECTED'&&!this.transport.recovering),liveFrames:this.renderer.contexts.size,cacheEntries:[...this.renderer.contexts.values()].reduce((sum,context)=>sum+context.assets.size+context.modules.size,0),cacheLabel:'Document resource entries',lastRoundTrip:this.transport.lastRoundTrip,transportTimings:{initializationMs:this.transport.initializationMs,wasmMs:this.transport.wasmMs,connectionMs:this.transport.connectionMs,retries:this.transport.retries,deduplicated:this.transport.deduplicated,failovers:this.transport.failovers,resourceFailures:this.transport.resourceFailures},scriptDiagnostics:active?.scriptDiagnostics||[],scriptResponses:active?.scriptResponses||[],transformCacheHits:active?.context?.transformHits||0,pagePerformance:active?.performance?{...active.performance,loadTime:active.loadTime,firstDocumentMs:active.firstDocumentMs,rewriteMs:active.context?.rewriteMs,jsMs:active.context?.jsMs,...active.networkTimings}:undefined,measurementNote:"HTTP handler counts cover complete buffered responses. Page load includes fetching and rewriting; paint and resource timings describe the sandboxed document only."});break;}
 }}
}

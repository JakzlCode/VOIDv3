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
import {Transport} from './transport.js';import {SiteSession} from './session.js';import {Renderer} from './renderer.js';import {destination} from './url.js';
export async function createProxy(element,options={}){return new StandaloneProxy(element,options);}
class StandaloneProxy extends EventTarget {
 constructor(element,options={}){super();this.element=element;this.queue=[];this.ready=false;this.pages=new Map();this.jar=new SiteSession();this.preferences={newWindowTabs:true,shortcuts:{}};this.pageScrollingSource=pageScrollingSource;this.relaySockets=new Set();this.renderer=new Renderer(this);this.websiteMenu=new WebsiteMenuBridge(this);element.ownerDocument?.addEventListener?.('fullscreenchange',()=>this.websiteMenu.sync());this.transport=new Transport(this.jar,counts=>{this.emit('requests',counts);if(this.host&&counts.connectionState==='CONNECTED'&&!this.transport.recovering)this.connected();},{relayConfig:options.relays,scheduling:options.scheduling});this.transport.hasOpenSockets=()=>{this.pruneRelaySockets();return this.relaySockets.size>0||[...this.renderer.contexts.values()].some(context=>context.sockets.size>0);};this.favicons=new SiteIcons({fetch:(url,options)=>this.transport.fetch(url,options),emit:(page,url)=>page.searchEngineId?this.emit('search-icon',{id:page.searchEngineId,url}):page.bookmarkId?this.emit('bookmark-icon',{id:page.bookmarkId,url,pageUrl:page.url}):this.emit('favicon',{id:page.id,url,pageUrl:this.favicons.pages.get(page)?.url||page.url}),validate:url=>{try{return destination(url);}catch{return null;}}});this.searchIcons=new SearchIcons(this.favicons);this.bookmarkIcons=new BookmarkIcons(this.favicons);addEventListener('message',event=>this.receive(event));this.boot();}
 // A closed page may still have a native WebSocket connection in flight in
 // libcurl 0.7.4. Keep that session reserved until native cleanup finishes.
 pruneRelaySockets(){for(const socket of this.relaySockets)if(socket.session_ptr===null)this.relaySockets.delete(socket);}
 releaseRelaySocket(socket){setTimeout(()=>{if(socket.session_ptr==null)this.relaySockets.delete(socket);},0);}
 configureScheduling(value){this.transport.configureScheduling(value);}
 relaySnapshot(){return this.transport.diagnostics();}
 async manageRelays(action,value){
  if(action==='configure')await this.transport.configure(value);
  else if(action==='switch'){
   try{await this.transport.switchRelay(value);}
   catch(error){if(!this.ready&&this.transport.state==='UNAVAILABLE')this.reportConnectionFailure(error);throw error;}
  }
  else if(action==='test')await this.transport.testRelays([value]);
  else if(action==='test-all')await this.transport.testRelays(this.transport.endpoints);
  else if(action==='cancel')this.transport.cancelManagement();
  else throw new Error('Unsupported relay action.');
  return this.relaySnapshot();
 }
 emit(type,data={}){this.dispatchEvent(new CustomEvent('message',{detail:{type,...data}}));}
 async boot(){try{await new Promise(resolve=>{this.element.onload=resolve;this.element.srcdoc='<!doctype html><html><head><style>html,body{margin:0;height:100%;overflow:hidden;background:#100d18}iframe{position:absolute;inset:0;border:0;width:100%;height:100%;background:white}iframe[hidden]{display:none}</style></head><body></body></html>';});this.host=this.element.contentDocument.body;const connecting=this.transport.initialize();
  for(const message of this.queue.splice(0))this.command(message);
  await connecting;this.connected();
 }catch(error){this.reportConnectionFailure(error);}}
 reportConnectionFailure(error){
  if(error.kind!=='superseded')this.emit('fatal',{message:error.message,kind:error.kind||'relay',code:error.code,detail:error.detail});
 }
 async retryConnection(){try{await this.transport.ensure({manual:true});this.connected();}catch(error){this.reportConnectionFailure(error);throw error;}}
 connected(){if(this.ready)return;this.ready=true;this.emit('ready',{info:{engine:'Standalone document proxy',version:'1.0 · libcurl.js 0.7.4',transport:'libcurl / public Wisp',worker:'Not required for standalone files'}});for(const message of this.queue.splice(0))this.command(message);}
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
  page.controller.abort();clearTimeout(page.timeout);this.renderer.release(page);page.documentId=null;page.controller=new AbortController();const controller=page.controller;page.loading=true;page.loadStage=this.transport.state==='CONNECTED'?'loading':'connecting';this.favicons.begin(page,input,controller.signal);page.remoteStatus=0;page.errorKind=null;page.errorCode=null;page.errorDetail=null;page.started=performance.now();page.error=null;page.scriptDiagnostics=[];page.scriptResponses=[];page.scriptWarning=false;page.url=input;page.requestedUrl=input;page.title=typeof restoration?.title==='string'?restoration.title.slice(0,160):new URL(input).hostname;this.state(page);page.timeout=setTimeout(()=>{if(page.controller!==controller||!page.loading)return;controller.abort();this.renderer.release(page);page.documentId=null;page.pendingIndex=null;page.loading=false;page.loadStage='error';page.errorKind='response-timeout';page.error='The website took too long to load. Try reloading it.';this.state(page);},this.transport.state==='CONNECTED'?45000:90000);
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
  let origin;try{origin=new URL(url,context.url).origin;}catch{return;}
  this.renderer.diagnostic(context,{kind,url:origin,status,message:messages[kind]});
 }
 async receive(event){const raw=event.data,context=this.renderer.contexts.get(raw?.voidPage);if(!context)return;const page=context.page;
  if(this.pages.get(page.id)!==page||context.documentId!==page.documentId||context.signal.aborted)return;
  if(!context.window){try{if(raw.type!=='ready'||!event.source||!context.parent?.window||event.source.parent!==context.parent.window)return;}catch{return;}context.window=event.source;}if(event.source!==context.window)return;
  if(requestId(raw?.requestId)&&context.requests.has(raw.requestId))return;
  const main=page.context===context;let message,owned;
  try{
   message=pageMessage(raw);
   if(message.requestId){if(context.requests.has(message.requestId))return;if(context.requests.size>=MAX_PENDING_REQUESTS)throw new Error('Too many pending page requests.');owned=new AbortController();context.requests.set(message.requestId,owned);}
   let result,scope=owned?resourceScope(context,AbortSignal.any([context.signal,owned.signal])):context;
   if(message.type==='ready'&&!context.readyRecorded){context.readyRecorded=true;if(validContextProof(message.contextProof))context.menuProof=message.contextProof;const value=this.jar.cookieHeader(context.url,true);this.post(context,{type:'cookies',value});context.lastSentCookie=value;}
   if(message.type==='cancel-request'){context.requests.get(message.id)?.abort();return;}
   if(message.type==='fetch'){const options=message.options,response=await this.transport.fetch(destination(message.url,context.url),{...options,...fetchPolicy(this.transport,context,options),tabId:page.id,documentSignal:page.controller.signal,priority:1,source:context.url,signal:scope.signal});scope.signal.throwIfAborted();result=exposedResponse(response,context.url,options);if(result.status>=400)this.requestDiagnostic(context,result.url,'api-http',result.status);this.syncCookies();}
   else if(message.type==='audio-state'){context.audioActive=message.active;context.audioLimited=message.limited;this.audioState(page);}
   else if(message.type==='resource')result=await this.renderer.resource(message.url,scope,message.kind,message.module,message.options||{},resourcePriority(message.kind,message.fetchPriority));
   else if(message.type==='socket-open'){await withSignal(()=>this.transport.ensure(),scope.signal);scope.signal.throwIfAborted();if(context.sockets.has(message.socketId))throw new Error('Duplicate WebSocket identifier.');this.pruneRelaySockets();if(context.sockets.size>=16||this.relaySockets.size>=128)throw new Error('Too many WebSocket connections.');const id=String(message.socketId),socket=this.transport.socket(message.url,context.url,message.protocols);this.pruneRelaySockets();this.relaySockets.add(socket);context.sockets.set(id,socket);socket.onopen=()=>this.post(context,{type:'socket-event',socketId:id,event:'open'});socket.onmessage=data=>this.post(context,{type:'socket-event',socketId:id,event:'message',data});socket.onclose=()=>{this.releaseRelaySocket(socket);context.sockets.delete(id);this.post(context,{type:'socket-event',socketId:id,event:'close'});};socket.onerror=()=>{this.releaseRelaySocket(socket);context.sockets.delete(id);this.post(context,{type:'socket-event',socketId:id,event:'error'});};}
   else if(message.type==='socket-send'){const socket=context.sockets.get(String(message.socketId));if(socket)socket.send(message.data instanceof ArrayBuffer?new Uint8Array(message.data):message.data);}
   else if(message.type==='socket-close'){const socket=context.sockets.get(String(message.socketId));if(socket){socket.close();context.sockets.delete(String(message.socketId));}}
   else if(message.type==='css')result={source:await this.renderer.css(String(message.source),context.base||context.url,scope)};
   else if(message.type==='srcset')result={source:await this.renderer.srcset(String(message.source),context.base||context.url,scope)};
   else if(message.type==='module')result=await this.renderer.module(message.specifier?this.renderer.resolve(String(message.specifier),message.base||context.base||context.url,context):message.url,scope);
   else if(message.type==='script'){result=await this.renderer.inlineScript(String(message.source),scope,message.module);}
   else if(message.type==='favicon'&&main){this.favicons.discover(page,Array.isArray(message.icons)?message.icons.filter(value=>typeof value==='string'):[],context.base||context.url);}
   else if(message.type==='scrolling-installed')context.scrollingInstalled=true;
   else if(message.type==='script-diagnostic'){const kind=['load','runtime','csp','unsupported','response-parse','promise','media'].includes(message.kind)?message.kind:'runtime';this.renderer.diagnostic(context,{kind,url:['response-parse','media','promise'].includes(kind)?new URL(message.url||context.url,context.url).origin:message.url,line:Number.isInteger(message.line)?message.line:undefined,message:{'response-parse':'An API response could not be parsed as JSON.',promise:'A page promise was rejected without a handler.',media:'The browser reported an unsupported media source or a decoding failure.',load:'A script element reported a load failure.',runtime:'A page script raised an exception.',csp:'The sandbox policy blocked a script operation.',unsupported:'A page requested an unsupported script capability.'}[kind],required:message.required===true&&kind==='load'});}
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
  }catch(error){if(context.signal.aborted)return;if(message?.type==='fetch'&&owned)this.requestDiagnostic(context,message.url,owned.signal.aborted?'cancelled':error.kind);if(requestId(raw?.requestId))this.post(context,{requestId:raw.requestId,error:error.message});}finally{if(owned&&context.requests.get(message.requestId)===owned)context.requests.delete(message.requestId);}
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
  case'diagnostic':{const begin=performance.now();try{await this.transport.ensure({manual:true});const r=await this.transport.fetch('https://example.com/');this.transport.lastRoundTrip=Math.round(performance.now()-begin);this.emit('diagnostic',{ok:true,status:r.status,duration:this.transport.lastRoundTrip});}catch(error){this.emit('diagnostic',{ok:false,message:error.message,kind:error.kind,code:error.code,detail:error.detail});}break;}
  case'metrics':{const active=this.pages.get(this.activeId);this.post(active?.context,{type:'measure'});this.emit('metrics',{requestId:message.requestId,endpoint:this.transport.endpoint,reliability:this.transport.diagnostics(),activeRequests:this.transport.active,completedRequests:this.transport.completed,queuedRequests:this.transport.queue.length,scheduler:this.transport.queue.snapshot?.(this.transport.active,this.transport.state==='CONNECTED'&&!this.transport.recovering),liveFrames:this.renderer.contexts.size,cacheEntries:[...this.renderer.contexts.values()].reduce((sum,context)=>sum+context.assets.size+context.modules.size,0),cacheLabel:'Document resource entries',lastRoundTrip:this.transport.lastRoundTrip,transportTimings:{initializationMs:this.transport.initializationMs,wasmMs:this.transport.wasmMs,connectionMs:this.transport.connectionMs,retries:this.transport.retries,deduplicated:this.transport.deduplicated,failovers:this.transport.failovers,resourceFailures:this.transport.resourceFailures},scriptDiagnostics:active?.scriptDiagnostics||[],scriptResponses:active?.scriptResponses||[],transformCacheHits:active?.context?.transformHits||0,pagePerformance:active?.performance?{...active.performance,loadTime:active.loadTime,firstDocumentMs:active.firstDocumentMs,rewriteMs:active.context?.rewriteMs,jsMs:active.context?.jsMs,...active.networkTimings}:undefined,measurementNote:"HTTP handler counts cover complete buffered responses. Page load includes fetching and rewriting; paint and resource timings describe the sandboxed document only."});break;}
 }}
}

import {record,historyLog,capture} from '../public/diagnostics.js';
import {requestBudget as budget} from '../public/request-budget.js';
import {ProxyFailure,failureKind,deadline,withSignal,abortableDelay} from './network-policy.js';
import {relayEndpoints,normalizeRelayConfig,configuredRelays,checkedRelayConfig,relayUrl} from '../public/relay-config.js';
export {relayEndpoints} from '../public/relay-config.js';

const transitions={
 DISCONNECTED:['CONNECTING','UNAVAILABLE'],CONNECTING:['CONNECTED','UNAVAILABLE','DISCONNECTED'],
 CONNECTED:['DEGRADED','DISCONNECTED'],DEGRADED:['CONNECTED','RECOVERING','UNAVAILABLE','DISCONNECTED'],
 RECOVERING:['CONNECTED','UNAVAILABLE','DISCONNECTED'],UNAVAILABLE:['CONNECTING','DISCONNECTED']
};
export const connectionLimits={probe:2500,health:6500,cycle:45000,request:25000,streamIdle:45000,queue:45000,retry:350,reconnect:[2000,4000,8000,15000]};
const unavailable=()=>new ProxyFailure('relay','Unable to connect to the Wisp relay. Retry the connection or check Settings → Advanced → Proxy / Wisp Servers.');

// libcurl's endpoint is global. Selection is deliberately sequential, and only
// recovery retires failed generations. Explicit tests/switches reserve the same
// lock and only move the global URL when all page requests and sockets are idle.
export class RelayConnection {
 constructor(engine,options={}){
  this.engine=engine;this.WebSocket=options.WebSocket||globalThis.WebSocket;
  this.events=options.events||globalThis;this.navigator=options.navigator||globalThis.navigator;
  this.document=options.document||globalThis.document;this.random=options.random||Math.random;
  this.limits={...connectionLimits,...options.limits};this.config=normalizeRelayConfig(options.relayConfig);this.endpoints=configuredRelays(this.config).map(r=>r.endpoint);this.management=null;
  this.state='DISCONNECTED';this.endpoint='';this.generation=0;this.epoch=new AbortController();
  this.leases=new Set();this.closedSessions=new WeakSet();this.closingLinks=new Map();this.health=new Map();this.history=[];
  this.recovering=null;this.operation=null;this.wasm=null;this.disposed=false;this.failovers=0;
  this.recoveryAttempts=0;this.retryAttempt=0;this.retryAt=null;this.connectionPhase='initializing';this.cycleFailures=0;this.nextAttempt=0;this.lastFailure=null;
 }
 setState(state){
  if(state===this.state)return;
  if(!transitions[this.state].includes(state))throw new Error(`Invalid proxy connection transition: ${this.state} → ${state}`);
  this.state=state;this.record({state});this.notify?.();
 }
 record(entry){
  if(entry.event!=='dispatch'||historyLog.verbose)record(entry.failure?'Err':entry.state==='CONNECTED'?'OK':/fail|cooldown|unavailable/.test(entry.event)?'Warn':entry.event==='dispatch'?'Debug':'Info','Transport',[entry.state,entry.event,entry.failure,entry.id].filter(Boolean).join(' ')||'Recovery',{transport:this.capabilities?.protocol,active:entry.active,limit:entry.limit});
  this.history.push({time:Date.now(),...entry});if(this.history.length>30)this.history.shift();}
 relayHealth(endpoint){if(!this.health.has(endpoint))this.health.set(endpoint,{successes:0,failures:0,consecutive:0,cooldownUntil:0,lastSuccess:null,lastFailure:null,latency:null});return this.health.get(endpoint);}
 failed(endpoint,error){const h=this.relayHealth(endpoint);h.failures++;h.consecutive=Math.min(8,h.consecutive+1);h.lastFailure=failureKind(error);h.lastFailureAt=Date.now();h.cooldownUntil=Date.now()+Math.min(60000,1000*2**(h.consecutive-1))*(.8+this.random()*.4);this.lastFailure=h.lastFailure;this.lastFailureAt=Date.now();this.record({relay:this.endpoints.indexOf(endpoint),failure:h.lastFailure});}
 succeeded(endpoint,latency){const h=this.relayHealth(endpoint);h.successes++;h.lastSuccess=Date.now();h.consecutive=0;h.cooldownUntil=0;h.latency=latency;this.lastSuccess=h.lastSuccess;this.connectedAt=h.lastSuccess;this.nextAttempt=0;}
 diagnostics(){return {state:this.state,generation:this.generation,activeRelay:this.curl?this.endpoint:null,config:structuredClone(this.config),management:this.management?{...this.management}:null,fallbackActive:this.config.mode==='manual'&&!!this.curl&&this.endpoint!==this.config.preferred,lastAttempt:this.lastAttempt||null,lastSuccess:this.lastConnected||null,lastFailure:this.lastFailure,lastFailureAt:this.lastFailureAt||null,handshakeMs:this.curl?this.connectionMs??null:null,httpsMs:this.curl?this.lastRoundTrip??null:null,recoveryAttempts:this.recoveryAttempts,retryAttempt:this.retryAttempt,retryScheduledAt:this.retryAt,phase:this.connectionPhase,ready:this.state==='CONNECTED'&&!!this.curl,failovers:this.failovers,nextAttempt:this.nextAttempt,activeRequests:this.active||0,pendingRequests:this.queue?.length||0,relays:configuredRelays(this.config).map(r=>({...r,...(this.health.has(r.endpoint)?structuredClone(this.health.get(r.endpoint)):{}),active:!!this.curl&&r.endpoint===this.endpoint})),recent:this.history.map(entry=>({...entry}))};}
 eligibleEndpoints(){
  const enabled=configuredRelays(this.config).filter(r=>r.enabled).map(r=>r.endpoint);
  if(this.config.mode!=='manual')return enabled;
  return [this.config.preferred,...(this.config.fallback?enabled.filter(e=>e!==this.config.preferred):[])];
 }

 offline(){return this.navigator?.onLine===false;}
 bindEvents(){
  if(this.unbind)return;
  const offline=()=>{
   this.record({event:'browser-offline'});
   const error=new ProxyFailure('offline','Your device is offline. Reconnect and retry.');
   this.operation?.abort(error);this.retire(error);this.setState('DISCONNECTED');this.rejectQueued?.(error);
  };
  const online=()=>{
   if(!this.disposed&&!this.offline()&&this.document?.visibilityState==='hidden'&&['DISCONNECTED','UNAVAILABLE'].includes(this.state)){
    this.record({event:'online-waiting-for-visible-tab'});return;
   }
   if(this.disposed||this.offline()||!['DISCONNECTED','UNAVAILABLE'].includes(this.state))return;
   if(this.recovering){this.recovering.catch(()=>{}).then(online);return;}
   this.record({event:'online-resume'});
   this.ensure({manual:true}).catch(()=>{});
  };
  const visible=()=>{if(this.document?.visibilityState==='visible')online();};
  this.events.addEventListener?.('offline',offline);this.events.addEventListener?.('online',online);this.document?.addEventListener?.('visibilitychange',visible);
  this.unbind=()=>{this.events.removeEventListener?.('offline',offline);this.events.removeEventListener?.('online',online);this.document?.removeEventListener?.('visibilitychange',visible);};
 }
 async probe(endpoint,ms=this.limits.probe,signal){
  const scope=deadline(ms,signal,new ProxyFailure('relay-timeout','The relay connection timed out.'));
  let ws;
  try{
   await withSignal(()=>new Promise((resolve,reject)=>{
    ws=new this.WebSocket(endpoint);
    ws.onopen=()=>resolve();ws.onerror=()=>reject(new ProxyFailure('relay-websocket','The relay is unavailable.'));
    ws.onclose=()=>reject(new ProxyFailure('relay-websocket','The relay closed the connection.'));
   }),scope.signal);
  }finally{scope.dispose();if(ws){ws.onopen=ws.onerror=ws.onclose=null;try{ws.close();}catch{}}}
 }
 closeSession(session){
  if(!session||this.closedSessions.has(session))return;this.closedSessions.add(session);
  // libcurl.js 0.7.4 close_now() does not clear its polling interval. Abort
  // already queued request removals; preserve their order before native close.
  if(session.event_loop!=null){clearInterval(session.event_loop);session.event_loop=null;}
  // fetch() awaits body conversion before request_async(). A retired session
  // must reject that late continuation before allocating another native handle.
  if(typeof session.request_async==='function')session.request_async=()=>Promise.reject(new ProxyFailure('transport','The HTTP session has been retired.'));
  try{session.close();}catch{}
 }
 guardSession(session){
  const request=session.request_async;if(typeof request!=='function')return;
  // libcurl.js 0.7.4 clears the handle on abort but detaches it on a
  // later timer. Late first bytes or success must never query that handle.
  let headId;
  const stream=session.stream_response,remove=session.remove_request_now;
  if(stream&&remove&&session.request_callbacks){
   const ids=new Map();
   session.stream_response=(url,headers,end,signal)=>{
    const id=session.last_request_id;
    const ptr=stream.call(session,url,body=>{if(!signal?.aborted)headers(body);},end,signal);
    ids.set(ptr,id);
    // The pinned binding uses CUSTOMREQUEST without NOBODY. HEAD may
    // advertise the GET size and finish with CURLE_PARTIAL_FILE (18).
    // Accept only a complete final header block with no data callbacks.
    if(id===headId){
     const cb=session.request_callbacks[id],finish=cb.end,data=cb.data;
     let final=false,complete=false,length=false,received=false;
     const decoder=new TextDecoder();
     cb.headers=bytes=>{
      const line=decoder.decode(bytes);
      if(/^HTTP\//i.test(line)){
       final=/^HTTP\/[\d.]+ [2-5]\d\d\b/i.test(line);complete=length=false;
      }else if(/^content-length:\s*[1-9]\d*\s*$/i.test(line))length=true;
      else if(line==='\r\n'||line==='\n')complete=final;
     };
     cb.data=chunk=>{received=true;data(chunk)};
     cb.end=code=>finish(code===18&&complete&&length&&!received&&!signal?.aborted?0:code);
    }
    return ptr;
   };
   session.remove_request_now=ptr=>{
    remove.call(session,ptr);
    const id=ids.get(ptr);ids.delete(ptr);
    // Normal native completion already retires the callback and counter.
    // A detached transfer can no longer deliver that completion.
    if(id!==undefined&&session.request_callbacks[id]){
     delete session.request_callbacks[id];
     session.active_requests--;
    }
   };
  }
  // The pinned fetch() awaits create_options() without rechecking cancellation.
  // Check at its synchronous allocation boundary, including on healthy sessions.
  session.request_async=(url,params,...rest)=>{
   if(params?.signal?.aborted)return Promise.reject(params.signal.reason||new DOMException('Aborted','AbortError'));
   if(this.closedSessions.has(session))return Promise.reject(new ProxyFailure('transport','The HTTP session has been retired.'));
   // request_async allocates the native request synchronously.
   if(params?.method!=='HEAD')return request.call(session,url,params,...rest);
   headId=session.last_request_id;
   try{return request.call(session,url,params,...rest)}finally{headId=undefined}
  };
 }
 cleanLink(endpoint){
  const cache=this.engine.wisp?.wisp_connections,link=cache?.[endpoint];if(!link)return;
  // This pinned libcurl version exposes its Wisp connection cache. Never touch
  // other relay entries or reset WASM/cookies as part of HTTP recovery.
  if(cache[endpoint]===link)delete cache[endpoint];
  if(link.ws&&link.ws.readyState!==3){
   this.closingLinks.set(endpoint,link.ws);
   // The pinned client's old close callback deletes the URL-keyed cache entry.
   // Do not create another connection to that URL until that event has fired.
   link.ws.addEventListener?.('close',()=>{if(this.closingLinks.get(endpoint)===link.ws)this.closingLinks.delete(endpoint);},{once:true});
  }
  try{link.ws?.close();}catch{}
 }
 lostLink(){const link=this.engine.wisp?.wisp_connections?.[this.endpoint];return !!link&&(!link.connected&&!link.connecting||link.ws?.readyState>=2);}
 stalledProtocol(endpoint){const link=this.engine.wisp?.wisp_connections?.[endpoint];return link?.connecting===true&&link.ws?.readyState===1;}
 watchLink(){
  this.unwatch?.();const link=this.engine.wisp?.wisp_connections?.[this.endpoint],generation=this.generation;
  if(!link?.addEventListener)return;
  const lost=()=>{if(generation!==this.generation||this.disposed||this.recovering||this.offline())return;this.recover(new ProxyFailure('transport','The relay connection closed.'),generation,true).catch(()=>{});};
  link.addEventListener('close',lost);link.addEventListener('error',lost);
  this.unwatch=()=>{link.removeEventListener('close',lost);link.removeEventListener('error',lost);};
 }
 async validate(session,signal,strict=true){
  const scope=deadline(this.limits.health,signal,new ProxyFailure('relay-timeout','The relay HTTPS check timed out.'));
  try{
   return await withSignal(async()=>{
    const start=performance.now(),r=await withSignal(()=>session.fetch('https://example.com/',{redirect:'manual',signal:scope.signal}),scope.signal);
    record(r.status===200?'Info':'Err','Transport','Internal HTTPS check · GET / · HTTP '+r.status,{url:'https://example.com/',status:r.status,transport:'wisp'});
    // An explicit HTTP rejection still proves that the existing relay works.
    if(!strict&&r.status!==200){r.body?.cancel().catch(()=>{});return Math.round(performance.now()-start);}
    const bytes=await this.readBody(r,65536,scope.signal);
    if(strict&&(r.status!==200||!new TextDecoder().decode(bytes).includes('Example Domain')))throw new ProxyFailure('health-response','The relay did not return the expected HTTPS check page.');
    return Math.round(performance.now()-start);
   },scope.signal);
  }finally{scope.dispose();}
 }
 applyConnectionBudget(session){
  const connections=Math.min(this.queue?.config.maximum??budget.maximum,budget.connections);
  session.set_connections(connections,Math.min(connections,budget.cachedConnections),budget.hostConnections);
 }
 async prepare(endpoint,signal){
  if(this.closingLinks.has(endpoint))throw new ProxyFailure('relay-websocket','The previous relay connection is still closing. Retry shortly.');
  const start=performance.now();let probeMs=null,latency=null,candidate;
  try{
   this.setConnectionPhase('handshake');
   await this.probe(endpoint,this.limits.probe,signal);probeMs=performance.now()-start;
   signal?.throwIfAborted();this.engine.set_websocket(endpoint);
   candidate=new this.engine.HTTPSession();this.guardSession(candidate);
   this.setConnectionPhase('validating');
   latency=await this.validate(candidate,signal);signal?.throwIfAborted();
   return {candidate,probeMs,latency,totalMs:performance.now()-start};
  }catch(error){
   const protocol=failureKind(error)==='relay-timeout'&&this.stalledProtocol(endpoint);
   this.closeSession(candidate);this.cleanLink(endpoint);
   const failure=protocol?new ProxyFailure('wisp-protocol','The relay opened a WebSocket but did not complete Wisp negotiation.'):error;
   failure.measurements={handshakeMs:probeMs,httpsMs:latency,totalMs:performance.now()-start};throw failure;
  }
 }
 activate(endpoint,{candidate,probeMs,latency}){
  this.curl=candidate;this.applyConnectionBudget(candidate);this.endpoint=endpoint;this.generation++;this.epoch=new AbortController();
  this.connectionMs=probeMs;this.lastRoundTrip=latency;this.succeeded(endpoint,latency);this.lastConnected=Date.now();this.relayHealth(endpoint).handshakeMs=probeMs;this.watchLink();this.retryAttempt=0;this.retryAt=null;this.setConnectionPhase('ready');
 }
 async connect(endpoint,signal){this.activate(endpoint,await this.prepare(endpoint,signal));}
 // User operations share the recovery lock. Reject busy work instead of moving
 // libcurl's global endpoint underneath an HTTP request or website WebSocket.
 assertIdle(){if(this.disposed)throw new ProxyFailure('cancelled','The proxy session has closed.');this.bindEvents();if(this.recovering||this.active||this.busy||this.leases.size||this.hasOpenSockets?.())throw new ProxyFailure('busy','Wait until page requests and website WebSocket connections finish. If a closed page is still connecting, reload VOID III before testing or switching.');}
 applyConfig(next){this.config=next;this.endpoints=configuredRelays(next).map(r=>r.endpoint);for(const endpoint of this.health.keys())if(!this.endpoints.includes(endpoint)&&endpoint!==this.endpoint)this.health.delete(endpoint);}
 async configure(value){
  const next=checkedRelayConfig(value);
  if(JSON.stringify(next)===JSON.stringify(this.config))return;
  // Save the user's choice independently of a probe. A pending automatic
  // scan must never hold the mode selector hostage.
  if(!this.disposed&&!this.curl&&!this.management&&(this.recovering||this.state==='UNAVAILABLE'||this.selectionRevision||this.offline())){
   const previous=this.recovering;
   const revision=this.selectionRevision=(this.selectionRevision||0)+1;
   this.operation?.abort(new ProxyFailure('superseded','Connection preferences changed.'));
   this.applyConfig(next);this.nextAttempt=0;this.notify?.();
   Promise.resolve(previous).catch(()=>{}).then(()=>{
    if(this.disposed||revision!==this.selectionRevision)return;
    this.ensure({manual:true}).catch(()=>{});
   });
   return;
  }
  if(!this.disposed&&this.curl&&!this.management&&next.mode!==this.config.mode&&
     (next.mode==='automatic'||next.preferred===this.endpoint)&&
     configuredRelays(next).some(r=>r.enabled&&r.endpoint===this.endpoint)){
   this.applyConfig(next);this.notify?.();return;
  }
  this.assertIdle();
  if(this.curl&&!configuredRelays(next).some(r=>r.enabled&&r.endpoint===this.endpoint))throw new ProxyFailure('configuration','Switch away from the active server before disabling or removing it.');
  if(next.mode==='manual'&&(!this.curl||next.preferred!==this.endpoint)&&(!next.fallback||this.config.mode!=='manual'||next.preferred!==this.config.preferred))return this.switchRelay(next.preferred,next);
  this.applyConfig(next);this.record({event:'configuration-changed'});this.notify?.();
 }
 async switchRelay(value,configuration){
  const endpoint=relayUrl(value),next=checkedRelayConfig(configuration||{...this.config,mode:'manual',preferred:endpoint});
  if(!configuredRelays(next).some(r=>r.enabled&&r.endpoint===endpoint))throw new ProxyFailure('configuration','Choose an enabled, configured Wisp server.');
  if(this.recovering&&!this.management&&!this.curl){
   const pending=this.recovering;
   this.operation?.abort(new ProxyFailure('superseded','A different relay was selected.'));
   await pending.catch(()=>{});
  }
  this.assertIdle();if(this.offline())throw new ProxyFailure('offline','Your device is offline.');
  if(this.relayHealth(endpoint).cooldownUntil>Date.now())throw new ProxyFailure('cooldown','This server is cooling down after a failure. Retry shortly.');
  if(this.curl&&endpoint===this.endpoint){this.applyConfig(next);this.record({event:'configuration-changed'});this.notify?.();return;}
  this.management={kind:'switch',endpoint};this.record({event:'switch-requested',relay:this.endpoints.indexOf(endpoint)});this.notify?.();
  return this.runCycle(async signal=>{
   if(!this.curl)this.setState('CONNECTING');
   await this.loadEngine(signal);
   const previous=this.endpoint;let prepared;
   try{
    prepared=await this.prepare(endpoint,signal);signal.throwIfAborted();
    this.retire(new ProxyFailure('transport','The selected relay changed.'));
    this.applyConfig(next);this.activate(endpoint,prepared);prepared=null;
    this.setState('CONNECTED');this.record({event:'switch-completed',relay:this.endpoints.indexOf(endpoint)});
   }catch(error){
    if(prepared){this.closeSession(prepared.candidate);this.cleanLink(endpoint);}
    if(this.curl)this.engine.set_websocket(previous);
    if(failureKind(error)!=='cancelled'&&failureKind(error)!=='offline')this.failed(endpoint,error);
    this.record({event:'switch-failed',relay:this.endpoints.indexOf(endpoint),failure:failureKind(error)});throw error;
   }
  },{preserveConnection:true,management:true});
 }
 async testRelays(values){
  this.assertIdle();if(this.offline())throw new ProxyFailure('offline','Your device is offline.');
  const endpoints=[...new Set(values.map(relayUrl))];
  if(!endpoints.length||endpoints.some(e=>!this.endpoints.includes(e)))throw new ProxyFailure('configuration','Choose configured Wisp servers to test.');
  this.management={kind:'test',endpoint:null,completed:0,total:endpoints.length};this.notify?.();
  return this.runCycle(async signal=>{
   await this.loadEngine(signal);const results=[];
   for(const endpoint of endpoints){
    signal.throwIfAborted();this.management.endpoint=endpoint;this.record({event:'test-start',relay:this.endpoints.indexOf(endpoint)});this.notify?.();
    const start=performance.now();let prepared,result;
    try{
     if(this.relayHealth(endpoint).cooldownUntil>Date.now())throw new ProxyFailure('cooldown','This server is cooling down after a failure.');
     if(this.curl&&endpoint===this.endpoint){const latency=await this.validate(this.curl,signal);result={ok:true,httpsMs:latency,handshakeMs:null};this.lastRoundTrip=latency;}
     else {prepared=await this.prepare(endpoint,signal);result={ok:true,handshakeMs:prepared.probeMs,httpsMs:prepared.latency};}
     signal.throwIfAborted();const h=this.relayHealth(endpoint);h.lastSuccess=Date.now();h.consecutive=0;h.cooldownUntil=0;h.latency=result.httpsMs;if(result.handshakeMs!==null)h.handshakeMs=result.handshakeMs;
    }catch(error){result={ok:false,kind:failureKind(error),handshakeMs:null,httpsMs:null,...error.measurements};if(!['cancelled','cooldown','offline'].includes(result.kind))this.failed(endpoint,error);}
    finally{if(prepared){this.closeSession(prepared.candidate);this.cleanLink(endpoint);}if(this.curl)this.engine.set_websocket(this.endpoint);}
    result={...result,endpoint,time:Date.now(),totalMs:performance.now()-start};this.relayHealth(endpoint).lastTest=result;results.push(result);
    this.management.completed++;this.record({event:result.ok?'test-succeeded':'test-failed',relay:this.endpoints.indexOf(endpoint),failure:result.kind});this.notify?.();signal.throwIfAborted();
   }
   return results;
  },{preserveConnection:true,management:true});
 }
 cancelManagement(){if(this.management?.kind==='test')this.operation?.abort(new ProxyFailure('cancelled','Relay testing cancelled.'));}
 async loadEngine(signal){const start=performance.now();this.wasm??=Promise.resolve().then(()=>this.engine.load_wasm());await withSignal(()=>this.wasm,signal);this.wasmMs??=performance.now()-start;this.engine.logger=()=>{};}

 retire(reason){
  this.unwatch?.();this.unwatch=null;this.epoch.abort(reason);this.generation++;this.lastHealthCheck=0;
  this.closeSession(this.curl);this.curl=null;this.cleanLink(this.endpoint);
 }
 initialize(){return this.ensure();}
 ensure({manual=false}={}){
  if(this.disposed)return Promise.reject(new ProxyFailure('cancelled','The proxy session has closed.'));
  this.bindEvents();
  if(this.offline())return Promise.reject(new ProxyFailure('offline','Your device is offline. Reconnect and retry.'));
  if(this.recovering)return this.recovering;
  if(this.state==='CONNECTED'&&this.curl)return Promise.resolve();
  if(!manual&&Date.now()<this.nextAttempt)return Promise.reject(Object.assign(unavailable(),{retryAt:this.nextAttempt}));
  return this.runCycle(async signal=>{
   this.setConnectionPhase('initializing');this.setState('CONNECTING');const start=performance.now();
   await this.loadEngine(signal);
   await this.selectWithRetry(signal,manual);this.initializationMs??=performance.now()-start;
  });
 }
 setConnectionPhase(phase){if(phase!==this.connectionPhase){this.connectionPhase=phase;this.notify?.();}}
 async selectWithRetry(signal,manual,previous=''){
  const delays=this.limits.reconnect;
  try{
   for(let attempt=0;;attempt++){
    try{await this.select(signal,manual&&attempt===0,previous);return;}
    catch(error){
     signal.throwIfAborted();
     if(attempt>=delays.length)throw error;
     this.retryAttempt=attempt+1;
     const delay=delays[attempt]*(.9+this.random()*.2);
     this.retryAt=Date.now()+delay;this.setConnectionPhase('retry');this.notify?.();
     await abortableDelay(delay,signal);this.retryAt=null;
    }
   }
  }finally{this.retryAt=null;}
 }
 async select(signal,manual=false,previous=''){
  const candidates=this.eligibleEndpoints().filter(endpoint=>manual||this.relayHealth(endpoint).cooldownUntil<=Date.now());
  candidates.sort((a,b)=>this.config.mode==='manual'?(Number(b===this.config.preferred)-Number(a===this.config.preferred)):(Number(a===previous)-Number(b===previous)));
  for(const endpoint of candidates){
   signal.throwIfAborted();this.lastAttempt=Date.now();
   try{await this.connect(endpoint,signal);if(previous&&endpoint!==previous)this.failovers++;this.setState('CONNECTED');return;}
   catch(error){signal.throwIfAborted();this.failed(endpoint,error);}
  }
  throw unavailable();
 }
 runCycle(work,{preserveConnection=false,management=false}={}){
  if(this.recovering)return this.recovering;
  const scope=deadline(this.limits.cycle,null,new ProxyFailure('relay-timeout','Relay recovery timed out. Retry when the connection is available.'));this.operation=scope;
  const promise=Promise.resolve().then(()=>{scope.signal.throwIfAborted();return work(scope.signal);}).then(result=>{scope.signal.throwIfAborted();return result;}).catch(error=>{
   if(scope.signal.reason?.kind==='superseded')throw scope.signal.reason;
   if(scope.signal.aborted&&scope.signal.reason?.kind==='offline'){this.setState('DISCONNECTED');}
   else if(preserveConnection&&this.curl&&!this.lostLink()&&!this.disposed&&!this.offline()){this.setState('CONNECTED');}
   else if(!this.disposed&&!this.offline()&&!(management&&this.state==='DISCONNECTED'&&failureKind(error)==='cancelled')){
    this.retire(error);if(this.state==='CONNECTED')this.setState('DEGRADED');this.setConnectionPhase('failed');this.setState('UNAVAILABLE');this.lastFailure=failureKind(error);this.lastFailureAt=Date.now();
    this.cycleFailures=Math.min(6,this.cycleFailures+1);this.nextAttempt=Date.now()+Math.min(30000,1000*2**(this.cycleFailures-1))*(.8+this.random()*.4);
   }
   throw error;
  }).finally(()=>{
   scope.dispose();if(this.operation===scope)this.operation=null;if(management)this.management=null;
   if(this.recovering===promise){this.recovering=null;this.notify?.();if(this.state==='CONNECTED'){if(this.lostLink())this.recover(new ProxyFailure('transport','The relay disconnected.'),this.generation,true).catch(()=>{});else this.drain?.();}else if(scope.signal.reason?.kind!=='superseded')this.rejectQueued?.(this.offline()?new ProxyFailure('offline','Your device is offline. Reconnect and retry.'):unavailable());}
  });
  this.recovering=promise;return promise;
 }
 recover(cause=new ProxyFailure('transport','The relay connection was interrupted.'),generation=this.generation,confirmed=false){
  if(this.recovering)return this.recovering;
  if(generation!==this.generation)return this.ensure();
  if(!this.curl)return this.ensure();
  if(this.offline())return Promise.reject(new ProxyFailure('offline','Your device is offline. Reconnect and retry.'));
  if(!confirmed&&!this.lostLink()&&Date.now()-(this.lastHealthCheck||0)<1000)return Promise.resolve();
  this.recoveryAttempts++;
  return this.runCycle(async signal=>{
   this.setState('DEGRADED');const previous=this.endpoint;
   if(!confirmed&&!this.lostLink()){
    try{const latency=await this.validate(this.curl,signal,false);signal.throwIfAborted();this.lastHealthCheck=Date.now();this.lastRoundTrip=latency;this.succeeded(previous,latency);this.setState('CONNECTED');return;}
    catch(error){
     signal.throwIfAborted();
     // A TLS error or slow control destination is not proof of relay loss.
     if(['certificate','tls','resource','health-response'].includes(failureKind(error))||failureKind(error)==='relay-timeout'&&!this.lostLink()&&!this.stalledProtocol(previous)){
      this.lastFailure=failureKind(error);this.setState('CONNECTED');return;
     }
     cause=this.stalledProtocol(previous)?new ProxyFailure('wisp-protocol','The relay did not complete Wisp negotiation.'):error;
    }
   }
   this.failed(previous,cause);this.setState('RECOVERING');
   this.retire(new ProxyFailure('transport','The relay disconnected during the request.'));
   await this.selectWithRetry(signal,false,previous);this.record({recovered:true,relay:this.endpoints.indexOf(this.endpoint)});
  });
 }
 async exchange(operation,signal){
  await withSignal(()=>this.ensure(),signal);signal?.throwIfAborted();
  const generation=this.generation,session=this.curl,combined=signal?AbortSignal.any([signal,this.epoch.signal]):this.epoch.signal;
  const lease={generation};this.leases.add(lease);
  try{
   const result=await withSignal(()=>operation(session,combined),combined);combined.throwIfAborted();
   if(generation!==this.generation)throw new ProxyFailure('transport','The relay connection changed during the request.');
   const h=this.relayHealth(this.endpoint);h.successes++;h.lastSuccess=Date.now();this.lastSuccess=h.lastSuccess;
   if(Date.now()-this.connectedAt>=30000){this.cycleFailures=0;this.lastFailure=null;}
   return result;
  }finally{this.leases.delete(lease);}
 }
 destroy(){
  if(this.disposed)return;this.disposed=true;this.unbind?.();this.unbind=null;
  const error=new ProxyFailure('cancelled','The proxy session has closed.');this.operation?.abort(error);this.retire(error);this.setState('DISCONNECTED');this.rejectQueued?.(error);
 }
}

import {openSocket} from './socket.js';
import {RequestTiming} from './request-timing.js';
import {mediaType,streamable,pumpMedia} from './media-stream.js';
import {record,historyLog,capture} from '../public/diagnostics.js';
import {libcurl} from 'libcurl.js/bundled';
import {RequestScheduler} from './request-scheduler.js';
import {requestBudget as budget} from '../public/request-budget.js';
import {destination} from './url.js';
import {ProxyFailure,failureKind,curlCode,retryable,retryDelay,abortableDelay,deadline,withSignal} from './network-policy.js';
import {RelayConnection} from './connection.js';
export {relayEndpoints} from './connection.js';
let sequence=0;
export class Transport extends RelayConnection {
 constructor(session,changed,options={}){super(options.engine||libcurl,options);Object.assign(this,{jar:session,changed,active:0,completed:0,queue:new RequestScheduler(options.scheduling),busy:0,lastRoundTrip:null,retries:0,deduplicated:0,resourceFailures:0,samples:[],cooldowns:new Map(),inflight:new WeakMap()});}
 get capabilities(){return {protocol:'wisp',http:true,websocket:true};}
 socket(value,source,protocols=[]){if(this.state!=='CONNECTED'||this.recovering)throw new ProxyFailure('transport','The relay is reconnecting. This website must reopen its WebSocket.');const url=new URL(value,source);if(!['ws:','wss:'].includes(url.protocol))throw new Error('Unsupported WebSocket address.');destination(url.href.replace(/^ws/,'http'));return openSocket(this.engine.CurlWebSocket,url.href,Array.isArray(protocols)?protocols:[],{headers:{Origin:new URL(source).origin,Cookie:this.jar.cookieHeader(url.href.replace(/^ws/,'http'))}},this.limits.request);}
 fetch(value,options={}){
  const url=destination(value,options.source),signal=options.signal,method=(options.method||'GET').toUpperCase();
  if(signal?.aborted)return Promise.reject(new DOMException('Aborted','AbortError'));
  let shared,key;if(options.resource&&method==='GET'&&signal&&!options.beforeRequest&&!options.checkResponse){shared=this.inflight.get(signal);if(!shared)this.inflight.set(signal,shared=new Map());key=JSON.stringify([url,options.credentials,options.source,options.mode,options.redirect,options.cors,options.maxBytes,[...new Headers(options.headers||{})],this.jar.cookieHeader(url)]);if(shared.has(key)){this.deduplicated++;if(historyLog.verbose)record("Debug","Network","Shared inflight request",{tab:options.tabId,url});return shared.get(key);}}
  const bodySize=typeof options.body==='string'?2*options.body.length:options.body?.byteLength||0;
  if(this.queue.length>=budget.queueEntries||this.queue.queuedBytes+bodySize>budget.queuedBodyBytes){
   this.queue.failures++;return Promise.reject(new ProxyFailure('resource','Too many queued page requests.'));
  }
  const queued=performance.now(),timing=new RequestTiming(queued),request=++sequence,route={};
  if(historyLog.verbose)record('Debug','Network','Queued '+method,{url,request,tab:options.tabId,pending:this.queue.length});
  const promise=new Promise((resolve,reject)=>{
   const item={route,timing,job:()=>this.runItem?this.runItem(item,{...options,method,queued,logTiming:timing}):this.request(url,{...options,method,queued,logTiming:timing}),resolve,reject,signal,queued,bodySize,
    origin:new URL(url).origin,tabId:options.tabId??null,documentSignal:options.documentSignal,priority:options.priority??1,contended:this.busy>=this.queue.limit};
   if(this.runItem){
    item.url=url;
    item.sendsCookies=options.credentials!=='omit'&&(!options.source||options.credentials==='include'||new URL(options.source).origin===item.origin);
    item.locked=!['GET','HEAD'].includes(method)||options.credentials==='include'||!!options.beforeRequest||
     !!options.source&&new URL(options.source).origin===item.origin||new Headers(options.headers).has('authorization')||
     new Headers(options.headers).has('range')||/\.(m3u8|mpd|m4s|ts|mp4)(?:$|[?#])|[?&]ip=/i.test(url);
   }
   item.cleanup=()=>{clearTimeout(item.timer);signal?.removeEventListener('abort',item.abort);};
   const remove=error=>{
    if(!this.queue.remove(item))return;
    if(error.kind==='queue-timeout'){this.queue.timeouts++;this.queue.failures++;}
    item.cleanup();timing.finish();reject(error);this.notify();
   };
   item.abort=()=>remove(new DOMException('Aborted','AbortError'));
   item.timer=setTimeout(()=>remove(new ProxyFailure('queue-timeout','The request waited too long for a connection. Retry the page.')),this.limits.queue);
   signal?.addEventListener('abort',item.abort,{once:true});this.queue.add(item);
   if((this.queue.origins.get(item.origin)||0)<budget.perOrigin)this.drain();
   this.notify();
  });
  const finish=(response,error)=>{
   const status=response?.status,cancelled=!!error&&failureKind(error)==='cancelled',stream=response?.streamBytes!=null||mediaType(new Headers(response?.headers).get("content-type"))||/\.(mp4|m3u8|m4s|webm|mpd|mp3|aac|opus|ogg|ts)([?#]|$)/i.test(url);
   const measurement=timing.finish();
   const missingIcon=options.siteIcon&&!error&&(status===404||status===410);
   record(cancelled?'Warn':missingIcon?'Info':error||status>=400?'Err':stream?'Stream':'OK','Network',
    [options.connectivityCheck?'Internal HTTPS check':options.siteIcon?'Website icon':'',method,cancelled?'Cancelled':error?[error.kind||error.name,measurement.streamOpenMs!==null?'after stream opened':''].filter(Boolean).join(' '):'HTTP '+status,response?.redirected?'redirected':'',response?.streamBytes!=null?'streamed '+response.streamBytes+' bytes':''].filter(Boolean).join(' '),
    {url,tab:options.tabId,transport:route.protocol||this.capabilities.protocol,request,status,ms:measurement.executionMs,timing:measurement,limit:this.queue.limit,active:this.active,pending:this.queue.length});
  };
  promise.then(r=>finish(r),e=>finish(null,e)).catch(()=>{});
  if(shared){shared.set(key,promise);promise.finally(()=>{if(shared.get(key)===promise)shared.delete(key);}).catch(()=>{});}return promise;
 }
 configureScheduling(value){
  if(this.queue.reconfigure(value)){
   if(this.curl)this.applyConnectionBudget(this.curl);
   this.drain();this.notify();
  }
 }
 setSelectedTab(id){this.queue.selected=id??null;}
 rejectQueued(error){
  for(const lane of this.queue.lanes.values())for(const item of lane){
   this.queue.remove(item);item.cleanup();item.timing?.finish();item.reject(error);
   if(error.kind!=='cancelled')this.queue.failures++;
  }
  this.notify();
 }
 drain(){
  if(this.recovering||!this.queue.length)return;
  if(this.state!=='CONNECTED'){this.ensure().catch(error=>{if(error.kind!=='superseded')this.rejectQueued(error);});return;}
  while(this.busy<this.queue.limit&&this.queue.length){
   const item=this.queue.next(this.canDispatch);if(!item)break;
   item.cleanup();item.dispatched=performance.now();item.timing?.start(item.dispatched);this.busy++;this.active++;void this.dispatch(item);
  }
 }
 async dispatch(item){
  const pressureEpoch=this.pressureEpoch,lagEpoch=this.lagEpoch;
  let result,error;
  try{item.signal?.throwIfAborted();result=await item.job();}
  catch(cause){error=cause;}
  finally{
   const end=performance.now();
   item.timing?.finish(end);
   this.busy--;this.active--;this.completed++;
   const previousLimit=this.queue.limit;
   if(!this.runItem&&this.curl&&result){
    const h=this.relayHealth(this.endpoint),ms=result.timings?.bodyMs;
    const size=result.streamBytes??result.bytes?.byteLength;
    if(ms>=5&&size>=8192)h.bytesPerMs=h.bytesPerMs==null?size/ms:h.bytesPerMs*.75+size/ms*.25;
   }
   this.queue.received(item,{end:performance.now(),kind:error?failureKind(error):null,retried:result?.timings?.retries>0,
    pressure:this.pressureEpoch!==pressureEpoch||this.lagEpoch!==lagEpoch,bytes:result?.streamBytes??result?.bytes?.byteLength,headersMs:result?.timings?.headersMs,bodyMs:result?.timings?.bodyMs});
   if(this.queue.limit!==previousLimit)this.record({event:'adjust',limit:this.queue.limit});
   this.drain();this.notify();
  }
  if(error)item.reject(error);else item.resolve(result);
 }
 notify(){
  // Coalesce bursts of counts. Connection transitions still reach the host immediately.
  const publish=()=>{clearTimeout(this.countTimer);this.countTimer=null;this.publishedState=this.state;this.publishedPhase=this.connectionPhase;
   try{this.changed?.({active:this.active,completed:this.completed,queued:this.queue.length,connectionState:this.state,connectionPhase:this.connectionPhase});}catch{}};
  if(this.publishedState!==this.state||this.publishedPhase!==this.connectionPhase||this.disposed){publish();return;}
  if(this.countTimer==null){
   const scheduled=performance.now();this.countTimer=setTimeout(()=>{
    if(this.document?.visibilityState==='visible'&&performance.now()-scheduled>130)this.lagEpoch=(this.lagEpoch||0)+1;
    publish();
   },32);
  }
 }
 async readBody(response,maxBytes=64*1024*1024,signal,logTiming,progress){
  if(!response.body)return new ArrayBuffer(0);
  const reader=response.body.getReader(),chunks=[];let length=0;
  try{
   for(;;){
    const {done,value}=await withSignal(()=>reader.read(),signal);if(done)break;
    if(value.byteLength)progress?.();
    logTiming?.read(value.byteLength);
    length+=value.byteLength;this.queue.buffered+=value.byteLength;
    if(this.queue.buffered>=budget.bufferPressure)this.pressureEpoch=(this.pressureEpoch||0)+1;
    if(length>maxBytes)throw new ProxyFailure('resource',maxBytes===64*1024*1024?'This resource exceeds the standalone 64 MB limit.':'This resource exceeds its size limit.');
    chunks.push(value);
   }
   // The pinned transport yields owned buffers. Never expose adjacent bytes of a view.
   const first=chunks[0];if(chunks.length===1&&first.byteOffset===0&&first.buffer instanceof ArrayBuffer&&first.byteLength===first.buffer.byteLength)return first.buffer;
   const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}return bytes.buffer;
  }catch(error){reader.cancel(error).catch(()=>{});throw error;}
  finally{this.queue.buffered-=length;reader.releaseLock();}
 }
 async request(url,{method='GET',headers={},body,signal:callerSignal,source,credentials='same-origin',queued=performance.now(),resource=false,cors=false,mode='cors',redirect='follow',maxBytes=64*1024*1024,beforeRequest,checkResponse,openMedia,logTiming}={}){
  const scope=deadline(this.limits.request,callerSignal,new ProxyFailure('response-timeout','The website response timed out (25-second request limit).')),signal=scope.signal,started=performance.now();let streamed=false,streamBytes=0,response,attempt=0,headersMs=0,bodyMs=0;
  try{for(let count=0;count<=12;count++){
   if(mode==='same-origin'&&source&&new URL(url).origin!==new URL(source).origin)throw new ProxyFailure('cors','A same-origin request cannot access another origin.');
   if(beforeRequest)await beforeRequest(url,{method,headers,signal,adapter:this});signal.throwIfAborted();
   for(const [key,until]of this.cooldowns)if(until<=Date.now())this.cooldowns.delete(key);
   const origin=new URL(url).origin,cooldown=this.cooldowns.get(origin);if(cooldown>Date.now())throw new ProxyFailure('rate-limit',`This service is rate limiting requests. Try again in ${Math.ceil((cooldown-Date.now())/1000)} seconds.`,{retryAt:cooldown});
   const outgoing=Object.fromEntries(new Headers(headers));for(const key of Object.keys(outgoing))if(/^(host|cookie|origin|referer|connection|content-length|sec-)/i.test(key))delete outgoing[key];
   const include=credentials==='include'||credentials==='same-origin'&&(!source||new URL(source).origin===origin),cookie=include?this.jar.cookieHeader(url):'';if(cookie)outgoing.Cookie=cookie;
   if(source){const ref=new URL(source);ref.hash='';ref.username=ref.password='';outgoing.Referer=ref.origin===origin?ref.href:ref.origin+'/';if(!['GET','HEAD'].includes(method)||cors&&ref.origin!==origin)outgoing.Origin=ref.origin;}
   let generation=this.generation,bytes;
   logTiming?.nextResponse();
   try{({response,bytes}=await this.exchange(async(curl,attemptSignal)=>{
    generation=this.generation;const begin=performance.now(),response=await withSignal(()=>curl.fetch(url,{method,headers:outgoing,body:['GET','HEAD'].includes(method)?undefined:body,redirect:'manual',signal:attemptSignal}),attemptSignal);attemptSignal.throwIfAborted();headersMs+=performance.now()-begin;logTiming?.headers();
    // Keep header-time cookie and Retry-After processing even if the body later fails.
    if(include)for(const [key,value]of response.raw_headers||[])if(key.toLowerCase()==='set-cookie')this.jar.setCookie(url,value);
    if(response.status===429||response.status===503&&response.headers.has('retry-after')){if(this.cooldowns.size>=256&&!this.cooldowns.has(origin))this.cooldowns.delete(this.cooldowns.keys().next().value);const delay=response.headers.get('retry-after'),now=Date.now(),requested=/^\d+$/.test(delay)?Number(delay)*1000:Date.parse(delay)-now;this.cooldowns.set(origin,Math.max(this.cooldowns.get(origin)||0,now+Math.max(retryDelay(delay),Number.isFinite(requested)?requested:0)));}
    if(checkResponse)try{checkResponse({url,status:response.status,headers:[...response.headers]});}catch(error){response.body?.cancel().catch(()=>{});throw error;}
    const bodyStart=performance.now();
    let writer;
    if(openMedia&&method!=='HEAD'&&[200,206].includes(response.status)&&response.body&&streamable(response.headers.get('content-type'))){
     writer=openMedia({url,redirected:count>0,status:response.status,statusText:response.statusText,
      headers:[...response.headers].filter(([key])=>!['set-cookie','set-cookie2'].includes(key.toLowerCase()))});
    }
    if(writer){
     streamed=true;logTiming?.openStream();
     const type=response.headers.get('content-type');
     const persistent=mediaType(type)||/^(text\/event-stream|application\/(x-ndjson|json-seq))\b/i.test(type);
     const progress=scope.idle(persistent?this.limits.streamIdle:this.limits.request,new ProxyFailure('response-timeout','The response stream stopped delivering data.'));
     streamBytes=await pumpMedia(response.body,writer,attemptSignal,maxBytes,logTiming,progress);
     bodyMs+=performance.now()-bodyStart;
     return {response,bytes:null};
    }
    // Buffered binary downloads can outlast the header deadline. Bound slow trickles too.
    const binary=method==='GET'&&[200,206].includes(response.status)&&
     (/^application\/(?:octet-stream|wasm|x-brotli)\b/i.test(response.headers.get('content-type'))||/\.(?:br|wasm|data|bin)$/i.test(new URL(url).pathname));
    const progress=binary?scope.idle(this.limits.request,new ProxyFailure('response-timeout','Binary transfer stalled or reached the five-minute limit.'),started+300000):null;
    const bytes=await this.readBody(response,maxBytes,attemptSignal,logTiming,progress);bodyMs+=performance.now()-bodyStart;return{response,bytes};
   },signal));}
   catch(error){
    // Headers were delivered. A retry would duplicate the exposed response.
    if(streamed)throw error;
    const kind=failureKind(error),safe=['GET','HEAD'].includes(method);
    if(!signal.aborted&&['connection','transport','wisp-protocol'].includes(kind)){
     const recovery=this.recover(error,generation);
     if(!safe){recovery.catch(()=>{});throw new ProxyFailure(kind,'The connection failed. This request was not replayed because it may already have taken effect.',{code:curlCode(error),detail:String(error.message||'')});}
     await withSignal(()=>recovery,signal);
    }
    if(!signal.aborted&&attempt===0&&safe&&retryable(error)){
     attempt++;this.retries++;
     const waitStarted=performance.now();
     if(logTiming)logTiming.retries++;
     try{await abortableDelay(this.limits.retry*(.8+this.random()*.4),signal);}
     finally{if(logTiming)logTiming.retryWait+=performance.now()-waitStarted;}
     count--;continue;
    }
    throw error;
   }
   const location=response.headers.get('location');
   if([301,302,303,307,308].includes(response.status)&&location&&redirect==='error')throw new ProxyFailure('redirect','This request does not allow redirects.');
   if([301,302,303,307,308].includes(response.status)&&location&&redirect!=='manual'){if(count===12)throw new ProxyFailure('redirect','The website redirected too many times.');const next=destination(location,url);if(new URL(next).origin!==origin){headers=Object.fromEntries(new Headers(headers));delete headers.authorization;delete headers['proxy-authorization'];}url=next;if(response.status===303&&!['GET','HEAD'].includes(method)||[301,302].includes(response.status)&&method==='POST'){method='GET';body=undefined;headers=Object.fromEntries(new Headers(headers));for(const name of ['content-type','content-encoding','content-language','content-location'])delete headers[name];}continue;}
   const timings={queuedMs:started-queued,headersMs,bodyMs,totalMs:performance.now()-started,retries:attempt};if(resource&&response.status>=400)this.resourceFailures++;this.samples.push({url,status:response.status,resource,...timings});if(this.samples.length>30)this.samples.shift();
   return {url,redirected:count>0,status:response.status,statusText:response.statusText,headers:[...response.headers].filter(([key])=>!['set-cookie','set-cookie2'].includes(key)),bytes,timings,...(streamed?{streamBytes}:{})};
  }}catch(error){if(callerSignal?.aborted)throw new DOMException('Aborted','AbortError');if(resource)this.resourceFailures++;if(signal.aborted)throw signal.reason;if(error instanceof ProxyFailure)throw error;const kind=failureKind(error),messages={'response-timeout':'The website response timed out (25-second request limit).','certificate':'The website’s TLS certificate could not be verified. No security checks were bypassed.','tls':'The destination TLS connection failed.','connection':'The destination connection could not be established.','transport':'The relay transport connection was interrupted. Retry the page.'};throw new ProxyFailure(kind,messages[kind]||error.message,{code:curlCode(error),detail:String(error.message||'')});}finally{scope.dispose();}
 }
}

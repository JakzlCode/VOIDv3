// A single RequestScheduler admits work. Members execute request() directly,
// so a redirect, body stream and any CORS preflight share one reservation.
import {Transport} from './transport.js';
import {BareTransport} from './bare.js';
import {ProxyFailure,failureKind} from './network-policy.js';

const ewma=(old,value)=>old==null?value:old*.75+value*.25;
const failed=new Set(['transport','connection','response-timeout','bare','wisp-protocol','relay-timeout']);
export class Capacity {
 constructor(config){
  this.active=this.successes=this.failures=this.consecutive=this.until=0;
  this.configure(config);
 }
 configure({adaptive,maximum}){
  this.max=maximum;this.adaptive=adaptive;this.limit=adaptive?Math.min(maximum,12):maximum;
  this.reset(performance.now());
 }
 reset(now){this.start=now;this.count=this.errors=this.slow=0;this.busy=false;}
 score(){
  return (this.active+1)/this.limit+Math.min(.35,(this.ms??200)/2000)
   +.2/(1+(this.speed??500)/500)+Math.min(.5,this.consecutive*.15);
 }
 sample(result,kind,now=performance.now()){
  if(kind==='cancelled')return;
  const ms=result?.timings?.headersMs,body=result?.timings?.bodyMs,bytes=result?.streamBytes??result?.bytes?.byteLength;
  const bad=failed.has(kind)||kind==='rate-limit'||result?.status===429;
  if(!bad&&!result)return;
  this.count++;
  if(bad){
   if(kind==='rate-limit'||result?.status===429)this.rateLimited=true;
   this.failures++;this.errors++;this.consecutive++;
   if(this.consecutive>=3)this.until=Date.now()+Math.min(30000,1000*2**Math.min(5,this.consecutive-3));
  }else{
   this.successes++;this.consecutive=0;
   if(Number.isFinite(ms)){
    if(this.ms!=null&&ms>Math.max(200,this.ms*2))this.slow++;
    this.ms=ewma(this.ms,ms);
   }
   if(bytes>=8192&&body>=5)this.speed=ewma(this.speed,bytes/body);
  }
  if(!this.adaptive||now-this.start<1000)return;
  if(this.errors>=3||this.slow>=4&&this.slow>=this.count/3)this.limit=Math.max(1,Math.floor(this.limit/2));
  else if(this.busy&&!this.errors&&!this.slow&&this.count>=this.limit)this.limit=Math.min(this.max,this.limit+1);
  this.reset(now);
 }
}

export class Pool extends Transport {
 constructor(jar,changed,options){
  super(jar,changed,options);
  this.relayStats=new Map();
  this.root=options.endpoint;this.backup=options.backup||'';this.pins=new Map();this.members=[];
  const add=(client,id)=>{
   const member={client,id,stats:new Capacity(this.queue.config)};
   client.changed=()=>this.refresh();
   client.cooldowns=this.cooldowns;
   client.readBody=this.readBody.bind(this);
   this.members.push(member);
  };
  if(options.mode==='hybrid'){
   this.wisp=new Transport(jar,null,options);
   this.wisp.hasOpenSockets=()=>this.hasOpenSockets?.();
   add(this.wisp,'wisp');
  }
  if(this.root||!this.wisp)add(new BareTransport(jar,null,options),'bare');
  if(this.root&&this.backup&&this.backup!==this.root)add(new BareTransport(jar,null,{...options,endpoint:this.backup}),'backup');
  for(const endpoint of options.extraRoots||[])add(new BareTransport(jar,null,{...options,endpoint}),'bare-'+this.members.length);
  this.canDispatch=item=>this.pick(item)!==null;
 }
 get capabilities(){return {protocol:this.wisp?'hybrid':'bare-v3',http:true,websocket:!!this.wisp};}
 socket(...args){
  if(this.wisp?.state==='CONNECTED')return this.wisp.socket(...args);
  this.record({event:'socket-unavailable'});
  throw new ProxyFailure('unsupported','Website WebSockets require a connected Wisp relay.');
 }
 diagnostics(){
  const base=this.wisp?.diagnostics()??super.diagnostics();
  const bare=this.members.filter(m=>m.client!==this.wisp);
  return {...base,ready:this.state==='CONNECTED',activeRequests:this.active,pendingRequests:this.queue.length,
   bareReady:bare.some(m=>m.client.state==='CONNECTED'),error:bare.find(m=>m.client.problem)?.client.problem.message,
   effective:this.queue.limit,decisions:this.history.slice(),pool:this.members.map(({id,client,stats:s})=>({
    id,endpoint:client.root||client.endpoint,lastSuccess:client.lastConnected,discovery:client.initializationMs,unsupported:client.unsupported,state:client.state,websocket:client.capabilities.websocket,active:client.active,limit:s.limit,success:s.successes,
    failures:s.failures,latencyMs:s.ms,bytesPerMs:s.speed,cooldownUntil:Math.max(s.until,client.retryAt||0)
   }))};
 }
 configureScheduling(value){
  if(!this.queue.reconfigure(value))return;
  for(const stats of this.relayStats.values())stats.configure(this.queue.config);
  for(const m of this.members){m.stats.configure(this.queue.config);m.client.configureScheduling(value);}
  this.drain();this.notify();
 }
 refresh(){
  if(this.disposed)return;
  if(this.wisp?.state==='CONNECTED'&&this.wisp.endpoint!==this.currentRelay){
   this.currentRelay=this.wisp.endpoint;
   const m=this.members[0];
   if(!this.relayStats.has(this.currentRelay)){
    if(this.relayStats.size>=16)this.relayStats.delete(this.relayStats.keys().next().value);
    this.relayStats.set(this.currentRelay,new Capacity(this.queue.config));
   }
   m.stats=this.relayStats.get(this.currentRelay);
  }
  // A verified new Wisp session or successful health probe supersedes
  // transport failures, never origin throttling or server rate limits.
  if(this.wisp?.state==='CONNECTED'){
   const m=this.members[0],s=m.stats,c=this.wisp;
   if(m.generation!==c.generation||m.checked!==c.lastHealthCheck){
    m.generation=c.generation;m.checked=c.lastHealthCheck;
    if(!s.rateLimited||s.until<=Date.now()){s.until=s.consecutive=0;s.rateLimited=false;}
   }
  }
  const ready=this.members.find(m=>m.client.state==='CONNECTED');
  const state=ready?'CONNECTED':this.members.some(m=>m.client.recovering||m.client.state==='CONNECTING')?'CONNECTING':'UNAVAILABLE';
  for(const m of this.members){
   if(m.state!==m.client.state){
    m.state=m.client.state;this.record({id:m.id,state:m.state});
    if(m.state==='UNAVAILABLE'&&!m.next)m.next=Date.now()+5000;
    if(m.state==='CONNECTED')m.next=0;
   }
  }
  if(this.state!==state)this.record({state});
  this.state=state;this.endpoint=this.wisp?.endpoint||ready?.client.endpoint||'';
  this.connectionPhase=ready?'ready':state==='CONNECTING'?'initializing':'failed';
  this.notify();if(ready)this.drain();
 }
 probe(m,manual){
  if(m.pending)return m.pending;
  const c=m.client;
  m.next=0;
  const retry=manual&&c===this.wisp&&c.state==='CONNECTED'&&m.stats.until>Date.now()&&!m.stats.rateLimited;
  m.pending=(retry?c.recover():c.ensure({manual})).then(()=>{m.next=0;},error=>{
   m.next=Math.max(Date.now()+5000,c.retryAt||0,c.nextAttempt||0);throw error;
  }).finally(()=>{m.pending=null;this.refresh();});
  return m.pending;
 }
 async ensure({manual=false}={}){
  this.epoch.signal.throwIfAborted();
  if(this.state==='CONNECTED'&&!manual)return;
  if(this.starting)return this.starting;
  const jobs=this.members.filter(m=>manual||!m.next||Date.now()>=m.next).map(m=>this.probe(m,manual));
  this.starting=Promise.any(jobs).catch(error=>{
   this.epoch.signal.throwIfAborted();
   if(this.members.some(m=>m.client.state==='CONNECTED'))return;
   if(error.errors?.some(e=>e.kind==='superseded'))throw error.errors.find(e=>e.kind==='superseded');
   throw error.errors?.[0]||new ProxyFailure('bare','No transport available. Check Advanced settings and retry.');
  }).finally(()=>{this.starting=null;this.refresh();});
  return this.starting;
 }
 drain(){
  if(this.disposed||!this.queue.length)return;
  for(const m of this.members)if(m.next&&Date.now()>=m.next&&!m.pending)this.probe(m,true).catch(()=>{});
  super.drain();
 }
 pick(item){
  const now=Date.now(),pin=this.pins.get(item.origin);
  const locked=item.locked||pin&&item.sendsCookies&&this.jar.cookieHeader(item.url);
  if(this.cooldowns.get(item.origin)>now)return false;
  // Never route around an endpoint throttle. A failed active request is not replayed.
  if(this.members.some(m=>m.client!==this.wisp&&m.client.retryAt>now))return false;
  let best=null,score=Infinity,healthy=false;
  for(const m of this.members){
   if(m.client.state!=='CONNECTED'||m.client.recovering||m.stats.until>now)continue;
   if(locked&&pin&&pin!==m)continue;
   healthy=true;
   if(m.client.active>=m.stats.limit)continue;
   // Browser HTTP/1.1 can serialize additional work behind six connections.
   // Prefer a free Wisp slot beyond that point, without capping HTTP/2 or Bare Only.
   const backlog=m.client!==this.wisp&&this.wisp&&m.stats.active>=6?1:0;
   const cost=backlog+m.stats.score()-(m===pin?0.08:0);
   if(cost<score){best=m;score=cost;}
  }
  if(!healthy&&this.members.some(m=>m.client.recovering||m.pending))return null;
  return healthy?best:false;
 }
 async runItem(item,options){
  const m=this.pick(item);
  if(!m){
   const limited=this.cooldowns.get(item.origin)>Date.now()||this.members.some(x=>x.client!==this.wisp&&x.client.retryAt>Date.now());
   this.record({event:limited?'cooldown':'affinity-unavailable'});
   throw new ProxyFailure(limited?'rate-limit':'transport',limited?'Server cooldown active. Try again later.':'Session transport unavailable. Retry when connected.');
  }
  const {stats,client,id}=m;if(item.route)item.route.protocol=client.capabilities?.protocol;
  const remember=origin=>{
   if(this.pins.size>=512&&!this.pins.has(origin))this.pins.delete(this.pins.keys().next().value);
   this.pins.set(origin,m);
  };
  if(item.locked||!this.pins.has(item.origin))remember(item.origin);
  stats.active++;client.active++;stats.busy ||= stats.active>=stats.limit;
  this.record({event:'dispatch',id,limit:this.queue.limit,active:this.active});
  let result,kind;
  try{
   result=await client.request(item.url,{...options,signal:AbortSignal.any([this.epoch.signal,...(options.signal?[options.signal]:[])])});
   if(result.redirected&&item.locked)remember(new URL(result.url).origin);
   return result;
  }catch(error){
   // request() normalizes caller aborts to AbortError. Preserve a retired
   // transport's explicit cancellation reason for the host and diagnostics.
   const reason=this.disposed&&!options.signal?.aborted?this.epoch.signal.reason:error;
   kind=failureKind(reason);throw reason;
  }
  finally{
   stats.active--;client.active--;
   const limit=stats.limit;
   stats.sample(result,kind);
   if(kind||limit!==stats.limit||result?.status===429)this.record({id,event:kind|| (result.status===429?'cooldown':'adjust'),limit:stats.limit});
   if(kind&&kind!=='cancelled'&&options.resource)this.resourceFailures++;
   if(result?.status>=400&&options.resource)this.resourceFailures++;
   this.retries+=result?.timings?.retries||0;
  }
 }
 destroy(){
  if(this.disposed)return;
  for(const {client} of this.members){client.changed=null;client.destroy();}
  this.pins.clear();this.relayStats.clear();super.destroy();
 }
 retire(reason){this.epoch.abort(reason);}
}

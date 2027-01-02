import {requestBudget as budget,schedulingConfig} from '../public/request-budget.js';

const sampleLimit=128;
const labels=['Critical','High','Normal','Background','Low'];
const transportErrors=new Set(['bare','response-timeout','connection','transport','wisp-protocol','offline','relay-timeout']);
const fairInterval=6;

export function resourcePriority(kind,hint,blocking=false){
 const base=kind==='document'||kind==='css'||blocking?0:kind==='script'?1:2;
 if(hint==='low')return Math.min(3,base+1);
 if(hint==='high')return Math.max(0,base-1);
 return base;
}

export class RequestScheduler {
 constructor(config){
  this.documents=new WeakMap();this.lanes=new Map();this.origins=new Map();this.length=0;this.sequence=0;this.grants=0;
  this.buffered=0;this.queuedBytes=0;this.selected=null;this.samples=[];this.failures=0;this.timeouts=0;
  this.reconfigure(config);
 }
 reconfigure(value){
  const next=schedulingConfig(value);
  if(this.config?.maximum===next.maximum&&this.config.adaptive===next.adaptive)return false;
  this.config=next;this.limit=next.adaptive?Math.min(next.maximum,budget.initial):next.maximum;
  this.probe=null;this.cooldown=0;this.resetWindow(performance.now());return true;
 }
 resetWindow(now){this.window={start:now,count:0,failures:0,pressure:0,backlog:0,bytes:0,latency:0,timed:0};}
 add(item){
  if(item.documentSignal){
   let doc=this.documents.get(item.documentSignal);
   if(!doc){doc={lane:this.sequence,active:0,limit:budget.documentStart,delayed:0};this.documents.set(item.documentSignal,doc);}
   item.doc=doc;
  }
  const key=JSON.stringify([item.tabId,item.origin,item.priority,item.doc?.lane]);
  let lane=this.lanes.get(key);if(!lane){lane=new Set();this.lanes.set(key,lane);}
  item.key=key;item.order=++this.sequence;lane.add(item);this.length++;this.queuedBytes+=item.bodySize;
 }
 remove(item){
  const lane=this.lanes.get(item.key);if(!lane?.delete(item))return false;
  if(!lane.size)this.lanes.delete(item.key);
  this.length--;this.queuedBytes-=item.bodySize;return true;
 }
 priority(item){
  if(item.priority>=4)return 4;
  if(this.selected!=null&&item.tabId!==this.selected)return 3;
  return Math.min(2,item.priority);
 }
 next(eligible){
  if(this.buffered>=budget.bufferPressure)return null;
  // Only inspect each nonempty lane's oldest job. Switching tabs needs no queue rebuild.
  let best,rank=Infinity;const now=performance.now(),oldestFirst=(this.grants+1)%fairInterval===0;
  for(const lane of this.lanes.values()){
   const item=lane.values().next().value;
   if((this.origins.get(item.origin)||0)>=budget.perOrigin)continue;
   if(this.config.adaptive&&item.doc&&item.doc.active>=item.doc.limit)continue;
   if(eligible&&!eligible(item))continue;
   const effective=this.priority(item);
   const score=oldestFirst||now-item.queued>=1500?-1:effective*5+item.priority;
   if(score<rank||score===rank&&item.order<best.order){rank=score;best=item;}
  }
  if(!best)return null;
  if(best.doc)best.doc.active++;
  this.remove(best);this.grants++;this.origins.set(best.origin,(this.origins.get(best.origin)||0)+1);
  best.classification=labels[this.priority(best)];return best;
 }
 received(item,outcome){
  const doc=item.doc;
  if(doc){
   // A fresh document's first simultaneous burst measured best at 16. Let a
   // sustained backlog borrow further slots after each healthy wave of transfers.
   doc.active--;
   if(this.config.adaptive&&!outcome.kind&&!outcome.pressure&&item.dispatched-item.queued>=8){
    if(++doc.delayed>=doc.limit){doc.delayed=0;doc.limit=Math.min(this.config.maximum,doc.limit+2);}
   }
  }
  const remaining=this.origins.get(item.origin)-1;
  if(remaining)this.origins.set(item.origin,remaining);else this.origins.delete(item.origin);
  if(outcome.kind&&outcome.kind!=='cancelled')this.failures++;
  if(outcome.kind==='response-timeout')this.timeouts++;
  this.samples.push({priority:item.classification,queuedMs:item.dispatched-item.queued,dispatchMs:item.dispatched,
   createdMs:item.queued,completedMs:outcome.end,headersMs:outcome.headersMs,bodyMs:outcome.bodyMs,kind:outcome.kind});
  if(this.samples.length>sampleLimit)this.samples.shift();
  if(!this.config.adaptive||outcome.kind==='cancelled')return;
  const w=this.window;w.count++;
  if(transportErrors.has(outcome.kind)||outcome.retried)w.failures++;
  if(outcome.pressure)w.pressure++;
  if(item.contended&&item.dispatched-item.queued>=8)w.backlog++;
  if(Number.isFinite(outcome.headersMs)&&Number.isFinite(outcome.bytes)){
   w.bytes+=outcome.bytes;w.latency+=outcome.headersMs;w.timed++;
  }
  const elapsed=outcome.end-w.start;
  if(w.count<12||elapsed<1000)return;
  const busy=w.backlog>=w.count/3,latency=w.latency/w.timed,throughput=w.bytes/elapsed;
  const size=w.bytes/w.timed,previous=this.probe;
  // Compare adjacent busy windows only when response sizes and sampling are comparable.
  const comparable=busy&&previous&&w.timed>=w.count*.8&&size>=previous.size*.75&&size<=previous.size*1.25;
  this.probe=null;
  if(w.failures>=3&&w.failures>=w.count*.15||w.pressure>=3&&w.pressure>=w.count*.2){
   this.limit=Math.max(budget.minimum,Math.floor(this.limit*.8));
   this.cooldown=2;
  }else if(comparable&&throughput<previous.throughput*.8&&latency>previous.latency*1.25){
   this.limit=previous.limit;this.cooldown=2;
  }else if(this.cooldown)this.cooldown--;
  else if(!w.failures&&!w.pressure&&busy&&this.limit<this.config.maximum){
   if(w.timed>=w.count*.8&&size>0&&latency>0)this.probe={size,throughput,latency,limit:this.limit};
   this.limit++;
  }
  this.resetWindow(outcome.end);
 }
 snapshot(active,connected){
  let foreground=0,originBlocked=0;
  for(const lane of this.lanes.values()){
   const item=lane.values().next().value;if(this.selected!=null&&item.tabId===this.selected)foreground+=lane.size;
   if((this.origins.get(item.origin)||0)>=budget.perOrigin)originBlocked+=lane.size;
  }
  const waits=this.samples.map(s=>s.queuedMs).sort((a,b)=>a-b);
  return {active,queued:this.length,foreground,background:this.length-foreground,originBlocked,
   waitingForRelay:connected?0:this.length,limit:this.limit,...this.config,perOrigin:budget.perOrigin,
   physicalConnections:Math.min(this.config.maximum,budget.connections),hostConnections:budget.hostConnections,
   meanWait:waits.length?waits.reduce((a,b)=>a+b,0)/waits.length:null,
   p50Wait:waits[Math.ceil(waits.length*.5)-1]??null,p95Wait:waits[Math.ceil(waits.length*.95)-1]??null,
   failures:this.failures,timeouts:this.timeouts,samples:this.samples.slice(-6)};
 }
}

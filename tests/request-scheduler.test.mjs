import test from 'node:test';
import assert from 'node:assert/strict';
import {RequestScheduler} from '../standalone/request-scheduler.js';
import {requestBudget as budget,schedulingConfig} from '../public/request-budget.js';
import {fixture,deferred,until} from './reliability-fixture.mjs';

const add=(queue,tabId,priority=2,origin=tabId,queued=performance.now())=>{
 const item={tabId,priority,origin,bodySize:0,queued};queue.add(item);return item;
};
const finish=(queue,item,details={})=>{
 item.dispatched??=performance.now();queue.received(item,{end:performance.now(),...details});
};
test('selection applies to the next free slot without disturbing running requests',()=>{
 const q=new RequestScheduler();q.selected='a';const a=add(q,'a',2),b=add(q,'b',0),script=add(q,'a',0);
 assert.equal(q.next(),script);q.selected='b';assert.equal(q.next(),b);assert.equal(q.next(),a);
 for(const job of [script,b,a])finish(q,job);assert.equal(q.origins.size,0);assert.equal(q.lanes.size,0);
});
test('a waiting background request gets a slot during continuous foreground traffic',()=>{
 const q=new RequestScheduler();q.selected='a';const waiting=add(q,'b',4);
 for(let i=0;i<5;i++){add(q,'a',0);const next=q.next();assert.equal(next.tabId,'a');finish(q,next);}
 add(q,'a',0);assert.equal(q.next(),waiting);finish(q,waiting);
 const aged=add(q,'b',2,'b',performance.now()-2000);assert.equal(q.next(),aged);
});
test('saturated origins and partial buffers do not block unrelated eligible origins after release',()=>{
 const q=new RequestScheduler(),running=[];
 for(let i=0;i<budget.perOrigin+1;i++)add(q,'a',0);
 for(let i=0;i<budget.perOrigin;i++)running.push(q.next());
 assert.equal(q.next(),null);const b=add(q,'b',1);assert.equal(q.next(),b);
 q.buffered=budget.bufferPressure;finish(q,running.pop());assert.equal(q.next(),null);
 q.buffered=0;assert.equal(q.next().tabId,'a');
});
test('fixed and adaptive budgets span 4–64. Repeated pressure matters, HTTP status does not',()=>{
 assert.deepEqual(schedulingConfig(),{maximum:32,adaptive:true});const q=new RequestScheduler();assert.equal(q.limit,24);
 const window=(details,count=12)=>{
  q.window.start=performance.now()-1100;
  for(let i=0;i<count;i++){add(q,'a',1);const item=q.next();item.contended=true;item.dispatched=item.queued+10;finish(q,item,details(i));}
 };
 window(()=>({}));assert.equal(q.limit,25);
 window(i=>({kind:i===0?'response-timeout':null}));assert.equal(q.limit,25);
 window(()=>({kind:'transport'}));assert(q.limit<25);
 for(let i=0;i<10;i++)window(()=>({pressure:true}));assert.equal(q.limit,4);
 q.reconfigure({adaptive:false,maximum:64});window(()=>({pressure:true}));assert.equal(q.limit,64);
 assert(q.samples.length<=128);assert.equal(schedulingConfig({maximum:500}).maximum,64);
});
test('real transport queue starts over ten transfers, obeys live reductions, aborts waiters and reuses one session',async t=>{
 const f=fixture({limits:{request:5000,queue:5000}}),p=f.transport;t.after(()=>p.destroy());await p.initialize();
 const transfers=[];f.plans.set(p.endpoint,{request:()=>{const gate=deferred();transfers.push(gate);return gate.promise;}});
 const jobs=Array.from({length:26},(_,i)=>p.fetch('https://r'+i+'.example/',{tabId:'one'}));
 await until(()=>transfers.length===24);assert.equal(p.active,24);assert.equal(p.queue.length,2);
 p.configureScheduling({adaptive:false,maximum:4});
 const ctrl=new AbortController();const aborted=p.fetch('https://other.example/',{signal:ctrl.signal});ctrl.abort();await assert.rejects(aborted,{name:'AbortError'});
 for(const gate of transfers)gate.resolve(new Response('ok'));
 await until(()=>transfers.length===26);for(const gate of transfers.slice(24))gate.resolve(new Response('ok'));
 await Promise.all(jobs);assert.equal(f.sessions.length,1);assert.equal(p.queue.queuedBytes,0);assert.equal(p.queue.origins.size,0);assert.equal(p.active,0);
});
test('single-chunk fast path returns exactly the response bytes, including for partial views',async t=>{
 const {transport:p}=fixture();t.after(()=>p.destroy());const raw=new Uint8Array([7,8,9,10]);
 const response=view=>new Response(new ReadableStream({start(c){c.enqueue(view);c.close();}}));
 assert.equal(await p.readBody(response(raw)),raw.buffer);
 assert.deepEqual([...new Uint8Array(await p.readBody(response(raw.subarray(1,3))))],[8,9]);
 await assert.rejects(p.readBody(response(raw),1));assert.equal(p.queue.buffered,0);
});
test('adaptive documents grow past their opening burst and fixed mode honors its configured ceiling',()=>{
 const q=new RequestScheduler(),scope=new AbortController().signal;
 for(let i=0;i<64;i++)q.add({tabId:'a',documentSignal:scope,priority:1,bodySize:0,origin:'o'+i,queued:performance.now()-20});
 const first=Array.from({length:budget.documentStart},()=>q.next());
 assert(first.every(Boolean));assert.equal(q.next(),null);
 for(const item of first)finish(q,item);
 const second=Array.from({length:budget.documentStart+2},()=>q.next());assert(second.every(Boolean));assert.equal(q.next(),null);
 q.reconfigure({adaptive:false,maximum:64});assert(q.next());
});
test('document fetch hints are bounded and never override the host-owned tab identity',async()=>{
 const {resourcePriority}=await import('../standalone/request-scheduler.js');
 const {pageMessage}=await import('../standalone/bridge-policy.js');
 assert.equal(resourcePriority('script',null,true),0);assert.equal(resourcePriority('script'),1);assert.equal(resourcePriority('asset','high'),1);
 assert.throws(()=>pageMessage({type:'resource',url:'https://example.com/a',requestId:3,kind:'asset',fetchPriority:{value:'high'}}));
 const q=new RequestScheduler();q.selected='selected';
 const bg=add(q,'other',resourcePriority('asset','high'));const fg=add(q,'selected',2);assert.equal(q.next(),fg);assert.equal(q.next(),bg);
});

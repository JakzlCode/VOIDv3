import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,historyLog,pause,deferred,until,curlError} from './reliability-fixture.mjs';
import {RequestTiming} from '../standalone/request-timing.js';
import {report,matches} from '../public/diagnostics.js';
import {DocumentAssetCache,sharedResource} from '../standalone/resource-cache.js';

function entry(origin){return historyLog.values().findLast(row=>row.origin==='https://'+origin&&row.timing);}

test('completion timing is immutable even past three minutes',()=>{
 const timing=new RequestTiming(40000);
 timing.start(61000);
 const final=timing.finish(61075);
 assert.equal(final.queueMs,21000);
 assert.equal(final.executionMs,75);
 assert.equal(final.totalMs,21075);
 assert.equal(final.firstByteMs,null);
 assert.equal(timing.finish(241075),final);
 assert(Object.isFrozen(final));
});

test('queued, out-of-order, aborted and cached work keep independent timings',async t=>{
 const f=fixture({limits:{request:1500,queue:1500}}),transport=f.transport;
 t.after(()=>transport.destroy());
 historyLog.clear();
 await transport.initialize();
 transport.configureScheduling({maximum:4,adaptive:false});
 const gate=deferred(),slow=deferred();
 f.plans.set(transport.endpoint,{async request({url}){
  if(url.includes('hold'))await gate.promise;
  if(url.includes('slow.example'))await slow.promise;
  return new Response('ok');
 }});
 const held=Array.from({length:4},(_,i)=>transport.fetch('https://hold'+i+'.example/'));
 const slowRequest=transport.fetch('https://slow.example/');
 const fast=transport.fetch('https://fast.example/');
 const abort=new AbortController();
 const cancelled=assert.rejects(transport.fetch('https://cancel.example/',{signal:abort.signal}),{name:'AbortError'});
 await pause(110);
 abort.abort();
 await cancelled;
 assert.equal(entry('cancel.example').ms,null);
 assert.equal(entry('cancel.example').timing.executionMs,null);
 assert(entry('cancel.example').timing.queueMs>=85);
 gate.resolve();
 await fast;
 const quick=entry('fast.example');
 assert.equal(entry('slow.example'),undefined);
 assert(quick.timing.queueMs>=85);
 assert.equal(quick.ms,quick.timing.executionMs);
 assert(!matches(quick,{q:'object'}));
 assert(quick.timing.firstByteMs>=quick.timing.headersMs);
 await pause(75);
 slow.resolve();
 await Promise.all([...held,slowRequest]);
 assert(entry('slow.example').ms>quick.ms);
 const ctx={assets:new DocumentAssetCache(),signal:new AbortController().signal};
 const load=()=>transport.fetch('https://cached.example/');
 await sharedResource(ctx,'asset',load);
 await sharedResource(ctx,'asset',load);
 assert.equal(historyLog.values().filter(r=>r.origin==='https://cached.example'&&r.timing).length,1);
 assert.deepEqual(JSON.parse(report([quick],true)).entries[0].timing,quick.timing);
});

test('retries, redirects, absent body, failed requests and interrupted streams keep their own timing',async t=>{
 const f=fixture({limits:{request:1000,retry:40}}),transport=f.transport;
 t.after(()=>transport.destroy());
 historyLog.clear();
 await transport.initialize();
 let tries=0;
 const streamGate=deferred();
 f.plans.set(transport.endpoint,{async request({url}){
  if(url.endsWith('/retry')&&tries++===0)throw curlError(28);
  if(url.endsWith('/redirect'))return new Response(null,{status:302,headers:{Location:'/empty'}});
  if(url.endsWith('/empty'))return new Response(null,{status:204});
  if(url.endsWith('/stream'))return new Response(new ReadableStream({
   start(controller){
    controller.enqueue(new Uint8Array([4]));
    streamGate.promise.then(()=>{try{controller.close();}catch{}});
   }
  }),{headers:{'content-type':'text/plain'}});
  if(url.endsWith('/failure'))return new Response('no',{status:404});
  return new Response('ok');
 }});
 await transport.fetch('https://retry.example/retry');
 assert.equal(entry('retry.example').timing.retries,1);
 assert(entry('retry.example').timing.retryWaitMs>=25);
 await transport.fetch('https://redirect.example/redirect');
 const redirected=entry('redirect.example');
 assert.match(redirected.message,/redirected/);
 assert.equal(redirected.timing.firstByteMs,null);
 assert.equal(redirected.status,204);
 await transport.fetch('https://failure.example/failure');
 assert.equal(entry('failure.example').level,'Err');
 assert(Number.isInteger(entry('failure.example').ms));
 for(const abort of [false,true]){
  const host=abort?'abort-stream.example':'stream.example',signal=new AbortController();
  let opened=false;
  const gate=abort?new ReadableStream({start(c){c.enqueue(new Uint8Array([4]));}}):null;
  if(gate){
   const old=f.plans.get(transport.endpoint).request;
   f.plans.get(transport.endpoint).request=args=>args.url.includes(host)?new Response(gate,{headers:{'content-type':'text/plain'}}):old(args);
  }
  const response=transport.fetch('https://'+host+'/stream',{signal:signal.signal,openMedia(){
   opened=true;
   return new WritableStream().getWriter();
  }});
  const finished=abort?assert.rejects(response,{name:'AbortError'}):response;
  await until(()=>opened);
  assert.equal(entry(host),undefined);
  await pause(50);
  if(abort)signal.abort();else streamGate.resolve();
  await finished;
  const row=entry(host);
  assert.equal(row.level,abort?'Warn':'Stream');
  assert(row.timing.streamMs>=35);
  assert(row.timing.firstByteMs>=row.timing.streamOpenMs);
  assert(row.timing.executionMs>=row.timing.streamMs);
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {RequestScheduler} from '../standalone/request-scheduler.js';
import {dataURL} from '../standalone/url.js';

test('response embedding preserves UTF-8, padding and sliced byte views on both encoders',()=>{
 for(const payload of [new Uint8Array(),new Uint8Array([0]),new Uint8Array([0,255,1,2]).subarray(1,3),new Uint8Array(70001),'λ🙂']){
  const bytes=typeof payload==='string'?new TextEncoder().encode(payload):payload;
  const expected='data:text/plain;base64,'+Buffer.from(bytes).toString('base64');
  assert.equal(dataURL(payload,'text/plain'),expected);
  const fallback=bytes.slice();fallback.toBase64=undefined;
  assert.equal(dataURL(fallback,'text/plain'),expected);
 }
});

test('a slower higher-concurrency probe returns to its prior limit and holds before retrying',()=>{
 const q=new RequestScheduler();
 function window(duration,latency,bytes=1024){
  q.window.start=0;
  for(let i=0;i<12;i++){
   q.add({queued:0,bodySize:0,origin:'x',priority:0,tabId:'x',contended:true});
   const item=q.next();item.dispatched=12;q.received(item,{end:duration,headersMs:latency,bytes});
  }
 }
 window(1000,100);assert.equal(q.limit,25);
 window(1500,150);assert.equal(q.limit,24);
 window(1000,100);window(1000,100);assert.equal(q.limit,24);
 window(1000,100);assert.equal(q.limit,25);
 // A material change in payload size is a different workload.
 window(2000,150,550);assert.equal(q.limit,26);
 q.reconfigure({adaptive:false,maximum:32});window(3000,200);assert.equal(q.limit,32);
});

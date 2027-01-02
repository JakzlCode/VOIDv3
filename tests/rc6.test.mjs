import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,relayEndpoints,pause,historyLog} from './reliability-fixture.mjs';
import {brotliCompressSync,brotliDecompressSync} from 'node:zlib';
test('progressing buffered binary GET survives initial deadline and preserves Brotli bytes',async t=>{
 const f=fixture({limits:{request:200}});t.after(()=>f.transport.destroy());
 const data=Buffer.alloc(2*1024*1024,45),encoded=brotliCompressSync(data);
 f.plans.set(relayEndpoints[0],{request:()=>new Response(new ReadableStream({i:0,async pull(c){
 const i=this.i++;await pause(75);if(c.desiredSize===null)return;c.enqueue(encoded.subarray(i*4,i===3?undefined:(i+1)*4));if(i===3)c.close()
 }}),{headers:{'content-type':'application/octet-stream'}})});
 await f.transport.initialize();
 const r=await f.transport.fetch('https://site.example/build.data.br');
 assert.deepEqual(Buffer.from(r.bytes),encoded);assert.deepEqual(brotliDecompressSync(r.bytes),data);
 assert.equal(f.transport.queue.buffered,0);
});
test('stalled binary GET cancels its reader and releases memory',async t=>{
 const f=fixture({limits:{request:100}});t.after(()=>f.transport.destroy());
 let stopped=false;
 f.plans.set(relayEndpoints[0],{request:()=>new Response(new ReadableStream({
 start(c){c.enqueue(new Uint8Array(8))},cancel(){stopped=true}
 }))});
 await f.transport.initialize();
 await assert.rejects(f.transport.fetch('https://site.example/build.data.br'),{kind:'response-timeout'});
 assert.ok(stopped);assert.equal(f.transport.queue.buffered,0);
});
test('internal HTTPS check and icon failures have distinct labels and retain HTTP status',async t=>{
 const f=fixture();t.after(()=>f.transport.destroy());historyLog.clear();
 f.plans.set(relayEndpoints[0],{request:()=>new Response(null,{status:404})});
 await f.transport.initialize();
 await f.transport.fetch('https://site.example/favicon.ico',{siteIcon:true});
 const rows=historyLog.values();
 assert.ok(rows.some(r=>r.message.includes('Internal HTTPS check')&&r.status===200));
 assert.ok(rows.some(r=>r.message.includes('Website icon')&&r.status===404&&r.level==='Info'));
});
import {runtimeFixture} from './stage3-runtime-fixture.mjs';
test('bridge allows binary GET progress but retains ordinary watchdog and abort',async t=>{
 const delays=[];
 const f=runtimeFixture(t,undefined,c=>{const timer=c.setTimeout;c.setTimeout=(fn,ms)=>{delays.push(ms);return timer(fn,ms)}});
 for(const [url,method,expected] of [['game.data.br?v=1','GET',350000],['api?name=x.br','GET',30000],['save.bin','POST',30000]]){
  const controller=new AbortController();
  const result=f.context.fetch(url,{method,signal:controller.signal});
  assert.equal(delays.at(-1),expected);
  controller.abort();
  await assert.rejects(result,{name:'AbortError'});
  assert.equal(f.messages.at(-1).type,'cancel-request');
 }
});
test('optional icon misses retain status and ordinary HTTP errors remain errors',async t=>{
 const f=fixture();t.after(()=>f.transport.destroy());historyLog.clear();
 let status=410;
 f.plans.set(relayEndpoints[0],{request:()=>new Response(null,{status})});
 await f.transport.initialize();
 for(const [code,siteIcon,level] of [[410,true,'Info'],[404,false,'Err'],[410,false,'Err'],[500,true,'Err']]){
  status=code;
  const r=await f.transport.fetch('https://site.example/favicon.ico',{siteIcon});
  assert.equal(r.status,code);
  assert.equal(historyLog.values().findLast(r=>r.status===code).level,level);
 }
});

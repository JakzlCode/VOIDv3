import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fixture} from './stage1a-fixture.mjs';
import {SiteSession} from '../standalone/session.js';
import {bareRoot} from '../public/transport-config.js';
import {defaultSettings,migrateSettings} from '../public/settings.js';
import {sharedPreferences} from '../public/appearance-sync.js';
const bundle=await build({entryPoints:['standalone/bare.js'],bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'no-wisp',setup(b){
 b.onResolve({filter:/^libcurl\.js\/bundled$/},()=>({path:'unused',namespace:'disabled'}));
 b.onLoad({filter:/.*/,namespace:'disabled'},()=>({contents:'export const libcurl={};'}));
}}]});
const {BareTransport}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text+'\n//# sourceURL=bare.js').toString('base64'));
const base='https://site.example',text=r=>new TextDecoder().decode(r.bytes);
async function setup(t){
 const f=await fixture(),tr=new BareTransport(new SiteSession(),()=>{},{endpoint:f.endpoint});
 t.after(()=>{tr.destroy();f.close();});
 await tr.initialize();return {...f,tr};
}
test('transport settings validate URLs and sync mode and server together',()=>{
 for(const url of ['http://site.example/','https://user:pw@example.com','https://example.org/#a','file:///x','https://site.example?key=x'])assert.equal(bareRoot(url),'');
 assert.equal(defaultSettings().transport.mode,'wisp');
 const target={mode:'bare',endpoint:'https://server.example/bare/'};
 assert.deepEqual(sharedPreferences(migrateSettings({transport:target})).transport,target);
});
test('Bare HTTP verbs, byte bodies, metadata split in both directions',async t=>{
 const {tr,calls}=await setup(t);
 for(const method of ['GET','POST','PUT','PATCH','DELETE','HEAD']){
  const body=Uint8Array.of(255,0,42),r=await tr.fetch('http://site.example/split#private',{method,headers:{'X-Long':'z'.repeat(4096)},body});
  const c=calls.at(-1);assert.equal(c.method,method);assert.equal(c.headers.Host,'site.example');assert.equal(c.url,'http://site.example/split');
  assert.equal(c.headers['x-long'].length,4096);assert.equal(new Headers(r.headers).get('x-test'),'yes');
  if(method==='GET')assert.equal(text(r),'hello');else if(method==='HEAD')assert.equal(r.bytes.byteLength,0);else assert.deepEqual(new Uint8Array(r.bytes),body);
 }
});
test('Bare redirects, cookies, JSON and destination errors',async t=>{
 const {tr,calls}=await setup(t);
 const page=await tr.fetch(base+'/redirect',{method:'POST',body:'ok'});
 assert.equal(page.url,base+'/page');assert.equal(calls[1].method,'GET');assert.match(calls[1].headers.cookie,/a=1/);assert.match(calls[1].headers.cookie,/b=2/);
 assert.equal((await tr.fetch(base+'/error')).status,404);
 assert.equal(JSON.parse(text(await tr.fetch(base+'/api'))).ok,true);
 assert.equal((await tr.fetch(base+'/redirect',{redirect:'manual'})).status,302);
});
test('Bare ranges, incremental reads, buffer ceiling and cleanup',async t=>{
 const {tr}=await setup(t);
 const r=await tr.fetch(base+'/range',{headers:{Range:'bytes=1-2'}});assert.equal(r.status,206);assert.deepEqual([...new Uint8Array(r.bytes)],[255,0]);assert.equal(new Headers(r.headers).get('content-range'),'bytes 1-2/4');
 const stream=await tr.client.fetch(base+'/stream',{method:'GET',headers:{},signal:new AbortController().signal});
 const reader=stream.body.getReader();assert.equal(new TextDecoder().decode((await reader.read()).value),'one');assert.equal(new TextDecoder().decode((await reader.read()).value),'two');await reader.cancel();
 await assert.rejects(tr.fetch(base+'/stream',{maxBytes:4}),{kind:'resource'});assert.equal(tr.queue.buffered,0);
});
test('Bare malformed envelope, no replay, cooldown and explicit WebSocket rejection',async t=>{
 const {tr,calls}=await setup(t);
 assert.throws(()=>tr.socket(),{kind:'unsupported'});
 await assert.rejects(tr.fetch(base+'/bad'),{kind:'bare'});
 await assert.rejects(tr.fetch(base+'/fail',{method:'POST',body:'x'}),{kind:'bare'});
 await assert.rejects(tr.fetch(base+'/limit'),{kind:'rate-limit'});
 await assert.rejects(tr.fetch(base+'/api'),{kind:'rate-limit'});assert.equal(calls.length,3);
});
test('Bare cancellation, transport retirement, stale requests and cleanup',async t=>{
 const {tr}=await setup(t);
 for(const stop of [false,true]){
  const ac=new AbortController(),promise=tr.fetch(base+'/hang',{signal:ac.signal});
  for(let i=0;i<100&&!tr.queue.buffered;i++)await new Promise(r=>setTimeout(r,5));
  assert.equal(tr.queue.buffered,3);
  if(stop)tr.destroy();else ac.abort();
  await assert.rejects(promise,stop?{kind:'cancelled'}:{name:'AbortError'});
  await new Promise(r=>setImmediate(r));assert.equal(tr.queue.buffered,0);assert.equal(tr.busy,0);
 }
 await assert.rejects(tr.fetch(base+'/api'),{kind:'cancelled'});
});
test('Bare DELETE forwards only browser framing and identifies relay-local OPTIONS',async()=>{
 const tr=new BareTransport(new SiteSession(),()=>{},{endpoint:'https://bare.example/'});
 let envelope;
 tr.send=async(url,init)=>{envelope=init.headers;return new Response(null,{status:init.method==='OPTIONS'?200:204,headers:init.method==='OPTIONS'?{}:{'x-bare-status':'204','x-bare-headers':'{}'}})};
 try{
  await tr.client.fetch(base,{method:'DELETE',body:new Uint8Array(2),headers:{'content-length':'99'}});
  assert.equal(envelope.get('x-bare-forward-headers'),'content-length');
  assert.equal(JSON.parse(envelope.get('x-bare-headers'))['content-length'],undefined);
  await assert.rejects(tr.client.fetch(base,{method:'OPTIONS'}),{kind:'unsupported'});
 }finally{tr.destroy()}
});

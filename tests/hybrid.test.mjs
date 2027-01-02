import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fixture as relay,until,pause,relayEndpoints} from './reliability-fixture.mjs';
import {fixture} from './stage1a-fixture.mjs';
import {transportConfig} from '../public/transport-config.js';
import {sharedPreferences} from '../public/appearance-sync.js';
import {migrateSettings} from '../public/settings.js';
const compiled=await build({entryPoints:['standalone/pool.js'],bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'injected-engine',setup(b){
 b.onResolve({filter:/^libcurl\.js\/bundled$/},()=>({path:'unused',namespace:'test'}));
 b.onLoad({filter:/.*/,namespace:'test'},()=>({contents:'export const libcurl={};'}));
}}]});
const {Pool,Capacity}=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text+'\n//# sourceURL=pool.js').toString('base64'));
const url=i=>'https://a'+i+'.example/api';
async function setup(t,opts={}){
 const f=relay(),bare=await fixture();
 const p=new Pool(f.transport.jar,()=>{},{engine:f.engine,WebSocket:f.transport.WebSocket,mode:'hybrid',endpoint:bare.endpoint,limits:{reconnect:[],probe:100,health:1000},...opts});
 t.after(()=>{p.destroy();bare.close();f.transport.destroy();});
 return {p,bare,f};
}
test('settings retain Hybrid endpoint pair and shared concurrency ceiling',()=>{
 const transport={mode:'hybrid',endpoint:'https://one.example/',backup:'https://two.example/'};
 const settings=migrateSettings({transport,requestScheduling:{adaptive:false,maximum:12}});
 assert.deepEqual(sharedPreferences(settings).transport,transport);
 assert.equal(sharedPreferences(settings).requestScheduling.maximum,12);
 assert.equal(transportConfig({mode:'unknown'}).mode,'wisp');
 assert.equal(transportConfig({...transport,backup:transport.endpoint}).backup,undefined);
});
test('AIMD increases once per healthy busy interval, halves on congestion and observes bounds',()=>{
 const s=new Capacity({maximum:16,adaptive:true}),start=s.start;
 const good={timings:{headersMs:100,bodyMs:10},bytes:{byteLength:10000}};
 s.busy=true;for(let i=0;i<12;i++)s.sample(good,null,start+100);
 assert.equal(s.limit,12);s.sample(good,null,start+1001);assert.equal(s.limit,13);
 s.sample({timings:{headersMs:200,bodyMs:20},bytes:good.bytes},null,start+1100);
 assert.equal(s.ms,125);assert.equal(s.speed,875);
 for(let i=0;i<3;i++)s.sample(null,'bare',start+1200);
 assert.equal(s.limit,13);assert(s.until>Date.now());s.sample(good,null,start+2100);assert.equal(s.limit,6);
 s.configure({adaptive:false,maximum:64});for(let i=1;i<=20;i++)s.sample(null,'transport',start+i*2000);
 assert.equal(s.limit,64);
});
test('Hybrid dispatches to both concurrently under one ceiling and cleans up on cancellation',async t=>{
 const {p}=await setup(t,{scheduling:{adaptive:false,maximum:4}});
 await p.initialize();await until(()=>p.members.every(m=>m.client.state==='CONNECTED'));
 for(const m of p.members)m.client.request=async(u,{signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
 const pending=Promise.allSettled(Array.from({length:35},(_,i)=>p.fetch(url(i))));
 assert.equal(p.active,4);assert.equal(p.queue.length,31);assert.deepEqual(p.members.map(m=>m.stats.active),[2,2]);
 p.destroy();assert((await pending).every(r=>r.status==='rejected'));assert.equal(p.active+p.queue.length,0);
});
test('sustained load honors individual caps, global limit and active-tab fairness',async t=>{
 const {p}=await setup(t,{scheduling:{maximum:8,adaptive:false}});await p.initialize();await until(()=>p.members.every(m=>m.client.state==='CONNECTED'));
 let peak=0;const order=[];
 for(const m of p.members){m.stats.limit=2;m.client.request=async u=>{order.push(u);peak=Math.max(peak,p.active);assert(m.stats.active<=2);await pause(3);return {status:200};};}
 p.setSelectedTab('a');
 await Promise.all(Array.from({length:120},(_,i)=>p.fetch(url(i),{tabId:i===4?'b':'a'})));
 assert.equal(peak,4);assert(order.indexOf(url(4))<10);assert.equal(new Set(order).size,120);assert.equal(p.queue.length,0);
});
test('Wisp unavailable leaves Bare functional, socket never sent over HTTP, Wisp rejoins',async t=>{
 const {p,f}=await setup(t);for(const e of relayEndpoints)f.plans.set(e,{probe:'fail'});
 await p.initialize();await until(()=>p.wisp.state==='UNAVAILABLE');assert.throws(()=>p.socket(),{kind:'unsupported'});
 assert.equal((await p.fetch(url(0))).status,200);
 f.plans.clear();await p.probe(p.members[0],true);assert.equal(p.wisp.state,'CONNECTED');
});
test('failed Bare discovery leaves Wisp functional and supports explicit retry',async t=>{
 const {p,bare}=await setup(t);const b=p.members[1];b.client.root=bare.endpoint.replace('bare/','bad/');
 await p.initialize();await until(()=>b.client.state==='UNAVAILABLE');assert.equal((await p.fetch(url(0))).status,200);
 b.client.root=bare.endpoint;await p.probe(b,true);assert(p.diagnostics().bareReady);
});
test('Bare Only can use an authorized secondary without a Wisp attempt',async t=>{
 const alt=await fixture();t.after(()=>alt.close());
 const {p,f}=await setup(t,{mode:'bare',backup:alt.endpoint});p.members[0].client.root=alt.endpoint.replace('bare/','bad/');
 await p.initialize();assert.equal((await p.fetch(url(0))).status,200);assert.equal(alt.calls.length,1);assert.equal(f.sockets.length,0);
});
test('credentialed origin stays pinned and failed POST is never resubmitted',async t=>{
 const {p}=await setup(t);await p.initialize();await until(()=>p.members.every(m=>m.client.state==='CONNECTED'));
 const calls=[];for(const m of p.members)m.client.request=async(u,o)=>{calls.push(m.id);if(o.method==='POST')throw Error('failed');return {status:200};};
 await p.fetch(url(3),{credentials:'include'});p.members[0].stats.ms=4000;
 await assert.rejects(p.fetch(url(3),{method:'POST',body:'once'}));assert.deepEqual(calls,['wisp','wisp']);
 assert(!JSON.stringify(p.diagnostics().decisions).includes('example'));
});
test('endpoint rate limit does not spill to a peer and expired cooldown releases work',async t=>{
 const {p,bare}=await setup(t,{mode:'bare'});await p.initialize();
 await assert.rejects(p.fetch('https://a.example/limit'),{kind:'rate-limit'});
 await assert.rejects(p.fetch(url(7)),{kind:'rate-limit'});assert.equal(bare.calls.length,1);
 p.members[0].client.retryAt=Date.now()-1;assert.equal((await p.fetch(url(7))).status,200);
});
test('manual selection supersedes automatic retries, rapid changes keep last intent',async t=>{
 const f=relay({limits:{cycle:3000,reconnect:[1800]}}),p=f.transport;t.after(()=>p.destroy());
 for(const e of relayEndpoints)f.plans.set(e,{probe:'fail'});
 const pending=p.initialize().catch(e=>e.kind);await until(()=>p.connectionPhase==='retry');
 const preferred=relayEndpoints[2];f.plans.delete(preferred);
 await p.configure({...p.config,mode:'manual',preferred,fallback:false});
 await p.configure({...p.config,mode:'automatic'});
 await p.configure({...p.config,mode:'manual',preferred,fallback:false});
 assert.equal(await pending,'superseded');await until(()=>p.state==='CONNECTED');assert.equal(p.endpoint,preferred);
 assert.equal(p.config.mode,'manual');assert.equal(p.retryAt,null);await p.configure({...p.config,mode:'automatic'});assert.equal(p.config.mode,'automatic');
});
test('retiring a pooled Bare upload preserves cancellation and removes its buffered bytes',async t=>{
 const {p,bare}=await setup(t,{mode:'bare'});await p.initialize();
 const pending=p.fetch('https://a.example/hang',{method:'POST',body:'once'});
 await until(()=>p.queue.buffered>0);p.destroy();await assert.rejects(pending,{kind:'cancelled'});
 await until(()=>!p.queue.buffered&&!p.active);assert.equal(bare.calls.length,1);
});
test('destination Retry-After is shared by members and preserves delays over two minutes',async t=>{
 const {p,f}=await setup(t);await p.initialize();await until(()=>p.members.every(m=>m.client.state==='CONNECTED'));
 f.plans.set(p.wisp.endpoint,{request:()=>new Response('limited',{status:429,headers:{'retry-after':'600'}})});
 const r=await p.fetch(url(4));assert.equal(r.status,429);assert(p.cooldowns.get('https://a4.example')-Date.now()>590000);
 await assert.rejects(p.fetch(url(4)),{kind:'rate-limit'});
});
test('three Bare members share one scheduler and retire together',async t=>{
 const b=await fixture(),c=await fixture();t.after(()=>{b.close();c.close();});
 const {p}=await setup(t,{mode:'bare',backup:b.endpoint,extraRoots:[c.endpoint]});
 await p.ensure();await until(()=>p.members.every(m=>m.state==='CONNECTED'));
 assert.equal(p.members.length,3);
 await Promise.all(Array.from({length:9},(_,i)=>p.fetch(url(i),{credentials:'omit'})));
 assert(p.members.every(m=>m.stats.successes>0));
 p.destroy();assert(p.members.every(m=>m.client.disposed&&!m.client.active));
});
test('manual retry validates cooled Wisp without clearing a rate limit',async t=>{
 const {p}=await setup(t);await p.initialize();await until(()=>p.members.every(m=>m.client.state==='CONNECTED'&&!m.pending));
 const m=p.members[0],s=m.stats;
 for(let i=0;i<3;i++)s.sample(null,'response-timeout');
 assert.ok(s.until>Date.now());
 await p.probe(m,true);assert.equal(s.until,0);assert.equal(s.consecutive,0);
 for(let i=0;i<3;i++)s.sample(null,'rate-limit');
 const untilAt=s.until;await p.probe(m,true);assert.equal(s.until,untilAt);assert.ok(untilAt>Date.now());
});

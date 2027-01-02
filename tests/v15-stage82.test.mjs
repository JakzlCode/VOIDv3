import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {History,reportBlob} from '../public/diagnostics.js';
import {RequestScheduler} from '../standalone/request-scheduler.js';
import {runtimeFixture} from './stage3-runtime-fixture.mjs';
test('routers can copy Location fields and detect unavailable opaque storage',t=>{
 const f=runtimeFixture(t,undefined,c=>{c.origin='null';c.indexedDB={}});
 assert.equal(f.run('indexedDB'),undefined);
 for(const k of ['href','search','pathname','hash','origin'])assert.equal(f.run('({...__voidLocation}).'+k),f.run('__voidLocation.'+k));
});
test('one document cannot block another in a shared priority and origin',()=>{
 const q=new RequestScheduler(),a={},b={};
 const add=documentSignal=>{const item={documentSignal,priority:0,tabId:1,origin:'o',queued:0,bodySize:0};q.add(item);return item};
 const blocked=add(a);blocked.doc.active=blocked.doc.limit;
 const free=add(b);assert.equal(q.next(),free);assert.equal(q.next(),null);
});
test('the rotating ring leaves the tab slot stationary',async()=>{
 const css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8');
 assert.match(css,/\.tab-glyph\.loading:not\(:has\(\.site-favicon\)\)::before\{[^}]*inset:0;[^}]*transform-origin:50% 50%;[^}]*animation:spin/);
 assert.match(css,/data-motion=off\] .tab-glyph.loading::before\{animation:none/);
});
for(const count of [500,1000,10000,50000])test('complete diagnostics snapshot '+count,async()=>{
 const h=new History();h.resize('unlimited');
 for(let i=1;i<=count;i++)h.add(i%7?'OK':'Err','Network','token=hidden-value',{request:i,tab:String(i%3),ms:i,timing:{totalMs:i}});
 const rows=h.values();h.resize(1000);assert.equal(h.dropped,Math.max(0,count-1000));
 for(const json of [true,false]){
  const text=await (await reportBlob(rows,json,0)).text();assert(!text.includes('hidden-value'));
  const entries=json?JSON.parse(text).entries:text.split('\n').slice(1).map(x=>JSON.parse(x));
  assert.equal(entries.length,count);assert(entries.every((e,i)=>e.id===i+1&&e.request===i+1&&e.time===rows[i].time&&e.timing.totalMs===i+1));
 }
 const retained=JSON.parse(await (await reportBlob(h.values(),true,h.dropped)).text());
 assert.equal(retained.evicted,h.dropped);assert.equal(retained.entries[0].id,h.dropped+1);
});
test('a script font uses one bridged URL request and binary faces stay native',async t=>{
 const f=runtimeFixture(t,undefined,c=>{
  c.document.fonts=new Set(); c.FontFace=class {constructor(family,src){this.family=family;this.status='unloaded';this.src=src} load(){return Promise.resolve(this)}};
 });
 const result=f.run('var face=new FontFace("Demo","url(/type.woff2)");face.load()');
 assert.equal(f.run('face.load()'),result);
 assert.equal(f.run('new FontFace("Demo",new Uint8Array(1)).load===FontFace.prototype.load'),true);
 await new Promise(resolve=>setImmediate(resolve));
 const requests=f.messages.filter(m=>m.type==='fetch');
 assert.equal(requests.length,1);assert.equal(requests[0].url,'https://site.example/type.woff2');
 f.reply(requests[0],null,'fixture failure');await assert.rejects(result);
 assert.equal(f.run('face.status'),'error');
});

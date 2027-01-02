import test from 'node:test';
import assert from 'node:assert/strict';
import {workerGraph} from '../standalone/worker.js';
import {runtimeFixture} from './stage3-runtime-fixture.mjs';
import {FixtureDOMParser} from './stage3-dom-fixture.mjs';
import {Renderer} from '../standalone/renderer.js';

const url='https://site.example/app/';
function worker(routes,controller=new AbortController()){
 const calls=[];
 const renderer={fetch:async(input,context,priority,options)=>{
  calls.push(input);assert.equal(options.credentials,'same-origin');
  const path=new URL(input).pathname;
  assert(Object.hasOwn(routes,path));
  return {url:input,bytes:new TextEncoder().encode(routes[path]),headers:[['Content-Type','text/javascript']],status:200};
 }};
 return {calls,load:()=>workerGraph(renderer,{url,signal:controller.signal},url+'main.js',false)};
}
test('classic importScripts literals retain argument order and use entry-relative resolution',async()=>{
 const {calls,load}=worker({'/app/main.js':'importScripts("sub/a.js","b.js","sub/a.js")','/app/sub/a.js':'importScripts("b.js")','/app/b.js':'self.answer=42'});
 const graph=await load();
 assert.deepEqual(calls,[url+'main.js',url+'sub/a.js',url+'b.js']);
 assert.deepEqual(graph.map(n=>n.imports.map(i=>i[2])),[[],[0],[1,0,1]]);
 for(const {source,imports} of graph)for(const [start,end] of imports)assert.match(source.slice(start,end),/^".*\.js"$/);
});
test('worker dependency checks stop cross-origin imports and cyclic graphs',async()=>{
 const remote=worker({'/app/main.js':'importScripts("https://other.example/a.js")'});
 await assert.rejects(remote.load(),/origin/);assert.equal(remote.calls.length,1);
 await assert.rejects(worker({'/app/main.js':'importScripts("main.js")'}).load(),/Cyclic/);
});
test('worker dependency discovery ignores conditional, computed and shadowed references',async()=>{
 for(const source of ['if(false)importScripts("off.js")','importScripts(name)','const importScripts=()=>{};importScripts("test.js")','function importScripts(){};importScripts("test.js")']){
  const {load}=worker({'/app/main.js':source});
  assert.deepEqual(await load(),[{source,imports:[]}]);
 }
});
test('abandoned worker graph cannot schedule further imports',async()=>{
 const controller=new AbortController();
 const {load,calls}=worker({'/app/main.js':'importScripts("sub.js")'},controller);
 controller.abort();await assert.rejects(load(),{name:'AbortError'});assert(calls.length<=1);
});
test('document script paths remain available before async download',async t=>{
 const previous=globalThis.DOMParser;globalThis.DOMParser=FixtureDOMParser;t.after(()=>globalThis.DOMParser=previous);
 const page={id:'doc',controller:new AbortController(),tokens:new Set(),index:0,entries:[]};
 const r=new Renderer({jar:{cookieHeader:()=>'',snapshot:()=>({})},preferences:{},emit(){}});
 const html=await r.html('<html><head><script async src="./app.js?q=1"></script></head><body></body></html>',r.context(page,url));
 const node=new FixtureDOMParser().parseFromString(html).querySelectorAll('script').find(s=>s.hasAttribute('async'));
 assert.equal(node.getAttribute('data-void-authored'),'./app.js?q=1');
 assert.equal(node.getAttribute('data-void-original'),url+'app.js?q=1');
 assert(!node.hasAttribute('src'));
});
test('script and stylesheet attributes expose authored paths until assignment or removal',t=>{
 const f=runtimeFixture(t);
 for(const [tag,name] of [['script','src'],['link','href']]){
  const el=f.document.createElement(tag);
  el.setAttribute('data-void-authored','./file');el.setAttribute('data-void-original',url+'file');
  assert.equal(el.getAttribute(name),'./file');assert.equal(el[name],url+'file');
  el.setAttribute(name,'./next');assert.equal(el.getAttribute(name),'./next');
  el.removeAttribute(name);assert.equal(el.getAttribute(name),null);
 }
});
test('plain classic inline insertion retains its body without a bridge round trip',t=>{
 const f=runtimeFixture(t),s=f.document.createElement('script');
 s.textContent='self.started=true';f.document.head.appendChild(s);
 assert.equal(s.textContent,'self.started=true');assert(!f.messages.some(m=>m.type==='script'));
});

test('opaque pages can detect unavailable storage without gaining host access',t=>{
 const f=runtimeFixture(t,undefined,context=>{
  context.origin='null';context.indexedDB={};
  Object.defineProperty(context,'caches',{configurable:true,get(){throw new DOMException('Opaque','SecurityError')}});
 });
 assert.equal(f.run('typeof window.caches'),'undefined');
 assert.equal(f.run('typeof window.indexedDB'),'undefined');
 assert.equal(f.run('window.origin'),'https://site.example');
});
test('working storage capabilities are left untouched',t=>{
 const f=runtimeFixture(t,undefined,context=>{
  context.origin='https://site.example';context.indexedDB={ok:true};context.caches={ok:true};
 });
 assert(f.run('window.caches.ok && window.indexedDB.ok'));
});

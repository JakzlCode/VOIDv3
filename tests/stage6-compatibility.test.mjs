import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {Renderer} from '../standalone/renderer.js';
import {rewriteJavaScript} from '../standalone/javascript.js';
import {runtimeFixture} from './stage3-runtime-fixture.mjs';
import {setup} from './stage4-proxy-fixture.mjs';
import {createProxyFetch} from '../standalone/fetch.js';
import {createProxyXHR} from '../standalone/xhr.js';

const base='https://site.example/app/';
const absolute=v=>new URL(v,base).href;
const bytes=s=>new TextEncoder().encode(s).buffer;
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fetchFixture(extra={},calls=[]){
 return createProxyFetch(absolute,fetch,async(_,call)=>{
  calls.push(call);
  return {url:call.url,status:200,headers:[],bytes:bytes('data'),...extra};
 });
}
test('resource properties resolve against the current virtual document and attributes retain their spelling',t=>{
 const f=runtimeFixture(t),script=f.document.createElement('script');
 script.src='./chunk.mjs';
 assert.equal(script.getAttribute('src'),'./chunk.mjs');
 assert.equal(script.src,absolute('./chunk.mjs'));
 f.run("history.pushState(null,'','/albums/42')");
 assert.equal(script.src,'https://site.example/albums/chunk.mjs');
});
test('clearing a pending primary resource prevents late publication and permits reassignment',async t=>{
 const f=runtimeFixture(t),image=f.document.createElement('img');
 image.src='/first.png';const first=f.messages.find(e=>e.type==='resource');
 image.removeAttribute('src');f.reply(first,{url:'data:image/png,old'});await tick();
 assert.equal(image.getAttribute('src'),null);assert.equal(image.attrs.src,undefined);
 image.src='/second.png';f.reply(f.messages.filter(e=>e.type==='resource').at(-1),{url:'data:image/png,new'});
 await tick();assert.equal(image.attrs.src,'data:image/png,new');
});
for(const [type,result,options] of [
 ['basic',{url:absolute('/landing')},{}],
 ['cors',{url:'https://assets.example/api'},{}],
 ['opaque',{url:'',type:'opaque',status:0},{mode:'no-cors'}],
 ['opaqueredirect',{url:'',type:'opaqueredirect',status:0},{redirect:'manual'}]
]){
 test('Fetch preserves '+type+' response metadata through repeated cloning',async()=>{
  const response=await fetchFixture(result)('/start',options),clone=response.clone().clone();
  for(const r of [response,clone]){
   assert.equal(r.url,result.url);assert.equal(r.type,type);
   if(type.startsWith('opaque')){assert.equal(r.body,null);assert.equal(r.status,0);assert.equal(r.ok,false);assert.equal(r.redirected,false);}
   else{assert.equal(r.redirected,true);assert.equal(await r.text(),'data');assert.throws(()=>r.clone(),TypeError);}
  }
 });
}
test('Fetch converts URL-like input and distinguishes absent POST data from a zero-byte body',async()=>{
 const calls=[],run=fetchFixture({},calls);
 await run({toString:()=>'/custom?x=1'},{method:'POST'});
 await run('/empty',{method:'POST',body:''});
 assert.equal(calls[0].url,absolute('/custom?x=1'));assert.equal(calls[0].options.body,undefined);
 assert.equal(calls[1].options.body.byteLength,0);
});
test('identical JavaScript at distinct module URLs has distinct ESM identity',async()=>{
 const renderer=new Renderer({transport:{fetch:async url=>({url,status:200,headers:[['content-type','application/javascript']],bytes:bytes('export const instance = {};')})}});
 const page={id:'module',tokens:new Set(),controller:new AbortController()},c=renderer.context(page,base);
 try{
  const left=await renderer.module(absolute('a.mjs'),c),right=await renderer.module(absolute('b.mjs'),c);
  const a=await import(left.url),b=await import(right.url);assert.notEqual(a.instance,b.instance);
  assert.equal((await import((await renderer.module(absolute('a.mjs'),c)).url)).instance,a.instance);
 }finally{renderer.releaseContext(c);}
});
test('dynamic import options are evaluated once and passed with the original expression result',async()=>{
 const calls=[];const source="import(('./' + 'chunk.js'), {with: attrs()})";
 await vm.runInNewContext(rewriteJavaScript(source,base),{attrs(){calls.push('attributes');return{};},__voidImportFrom(...args){calls.push(args);}});
 assert.equal(calls[0],'attributes');assert.equal(calls.length,2);assert.equal(calls[1][1],'./chunk.js');
 assert.equal(calls[1][0],base);assert.deepEqual(Object.keys(calls[1][2]),['with']);
});
test('a document-level SPA router gets first refusal on a link, without a second host navigation',t=>{
 const f=runtimeFixture(t);let handled=0;
 f.document.addEventListener('click',e=>{if(!e.defaultPrevented){e.preventDefault();handled++;f.run("history.pushState({id:1},'', '/route')");}});
 const link={getAttribute:()=>'/route',closest(){return this;}};
 const e=new Event('click',{cancelable:true});Object.defineProperties(e,{button:{value:0},target:{get:()=>link}});
 f.document.dispatchEvent(e);f.context.dispatchEvent(e);
 assert.equal(handled,1);assert.equal(f.messages.filter(m=>m.type==='navigate').length,0);
 assert.equal(f.messages.filter(m=>m.type==='history').length,1);
});
test('binary XHR reports completion progress with correct bytes and skips decoding as text',async t=>{
 const previous=globalThis.document;globalThis.document={baseURI:base};t.after(()=>{globalThis.document=previous;});
 const XHR=createProxyXHR(async()=>new Response(new Uint8Array([255,1]),{headers:{'Content-Length':'2','Content-Type':'application/octet-stream'}}));
 const x=new XHR(),events=[];x.addEventListener('progress',e=>events.push([e.loaded,e.total,e.lengthComputable,x.readyState]));
 x.open('GET','/media');x.responseType='arraybuffer';const done=new Promise(resolve=>x.onloadend=resolve);x.send();await done;
 assert.deepEqual([...new Uint8Array(x.response)],[255,1]);assert.deepEqual(events,[[2,2,true,3]]);
});
test('failed API requests record safe distinct status diagnostics even when a site handles the response',async t=>{
 const f=await setup(t),p=f.proxy;await p.navigate('a',base);
 const page=p.pages.get('a'),c=page.context;
 f.plans.set(p.transport.endpoint,{request:()=>new Response('private response',{status:403})});
 await p.receive({source:c.window,data:{voidPage:c.token,type:'fetch',requestId:1,url:absolute('/private/id?token=secret'),options:{method:'GET'}}});
 assert.equal(c.window.messages.at(-1).result.status,403);
 const entry=page.scriptDiagnostics?.find(e=>e.kind==='api-http');
 assert.equal(entry?.status,403);assert.equal(new URL(entry.url).pathname,'/');assert.doesNotMatch(JSON.stringify(entry),/private|secret/);
});
test('style text added after mount goes through the CSS bridge and a late result cannot restore old CSS',async t=>{
 const f=runtimeFixture(t),style=f.document.createElement('style');f.document.head.append(style);
 const change=source=>{style.textContent=source;f.mutation({type:'childList',target:style});};
 change('.cover{background:url(first.jpg)}');
 change('.cover{background:url(second.jpg)}');
 const jobs=f.messages.filter(m=>m.type==='css');assert.equal(jobs.length,2);
 const final='.cover{background:url("data:image/png,second")}';
 f.reply(jobs[1],{source:final});f.reply(jobs[0],{source:'.old{}'});await tick();
 assert.equal(style.textContent,final);f.mutation({type:'childList',target:style});
 assert.equal(f.messages.filter(m=>m.type==='css').length,2);
});
test('dynamic inline CSS rewrites through the resource bridge without disturbing a newer declaration',async t=>{
 const f=runtimeFixture(t),cover=f.document.createElement('div');f.document.body.append(cover);
 const change=value=>{cover.setAttribute('style',value);f.mutation({type:'attributes',attributeName:'style',target:cover});};
 change('background:url(cover.webp)');const job=f.messages.find(m=>m.type==='css');assert.ok(job);
 change('color:red');f.reply(job,{source:'background:url(data:,old)'});await tick();
 assert.equal(cover.getAttribute('style'),'color:red');
});
test('metadata for one module is stable and mutable while another module has its own object',async t=>{
 const f=runtimeFixture(t),saved=globalThis.__voidMeta;globalThis.__voidMeta=f.context.__voidMeta;
 t.after(()=>{if(saved===undefined)delete globalThis.__voidMeta;else globalThis.__voidMeta=saved;});
 const code="export const read=()=>import.meta.tag, write=()=>{import.meta.tag='bundle'}, url=import.meta.url";
 const load=url=>import('data:text/javascript;base64,'+Buffer.from(rewriteJavaScript(code,absolute(url),{module:true})).toString('base64'));
 const a=await load('a.mjs'),b=await load('b.mjs');a.write();
 assert.equal(a.read(),'bundle');assert.equal(b.read(),undefined);assert.equal(a.url,absolute('a.mjs'));
});
test('rewriting also visits location reads inside dynamic import options',async()=>{
 const values=[];
 const code="import /* ( */ (('./chunk.js'), {with: {label: location.pathname}},)";
 await vm.runInNewContext(rewriteJavaScript(code,base),{__voidLocation:new URL(base),__voidImportFrom(...args){values.push(args[2].with.label);}});
 assert.deepEqual(values,['/app/']);
});
test('a history state beyond the bridge limit leaves URL and cursor at the last committed entry',t=>{
 const f=runtimeFixture(t);
 f.run("history.pushState({ok:1},'', 'good')");
 assert.throws(()=>f.run("history.pushState('a'.repeat(1100000),'','bad')"),e=>e.name==='QuotaExceededError');
 assert.equal(f.run('document.URL'),absolute('good'));assert.equal(f.run('history.length'),2);
 assert.equal(f.messages.filter(e=>e.type==='history').length,1);
});
test('module and classic requests for one URL apply their own MIME rules',async()=>{
 const renderer=new Renderer({emit(){},jar:{cookieHeader:()=>''},transport:{fetch:async url=>({url,status:200,headers:[['content-type','text/plain']],bytes:bytes('void 0')})}});
 const page={id:'scripts',tokens:new Set(),controller:new AbortController()},c=renderer.context(page,base);
 try{
  const classic=await renderer.resource(absolute('legacy.js'),c,'script',false);assert.match(classic.url,/^data:/);
  await assert.rejects(renderer.resource(absolute('legacy.js'),c,'script',true),/MIME/);
 }finally{renderer.releaseContext(c);}
});
test('aborting a still-open upload releases its reader before the request reaches the bridge',{timeout:1500},async()=>{
 const calls=[],controller=new AbortController();let cancelled=false;
 const stream=new ReadableStream({cancel(){cancelled=true;}});
 const op=fetchFixture({},calls)('/upload',{method:'POST',body:stream,duplex:'half',signal:controller.signal});
 await tick();controller.abort();
 await assert.rejects(op,e=>e.name==='AbortError');assert.equal(calls.length,0);assert.ok(cancelled);
});

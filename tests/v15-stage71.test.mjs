import test from 'node:test';
import assert from 'node:assert/strict';
import {History,matches} from '../public/diagnostics.js';
import {Renderer} from '../standalone/renderer.js';
import {DocumentAssetCache,sharedResource,reuseUntil} from '../standalone/resource-cache.js';
import {rewriteJavaScript,moduleSpecifiers} from '../standalone/javascript.js';

test('log text stays lazy, searchable, redacted and absent from exports',()=>{
 const log=new History();
 const row=log.add('Info','Network','Fetch https://public.example/secret-path?auth=abc',{ms:57,request:82});
 assert.ok(Object.getOwnPropertyDescriptor(row,'search').get);
 assert(matches(row,{q:'network'}));assert(matches(row,{q:'57'}));
 assert(!matches(row,{q:'secret-path'}));
 assert(!JSON.stringify(row).includes('"search"'));
 assert.equal(log.add('Info','Network','Fetch https://public.example/secret-path?auth=abc',{ms:57,request:82}),row);
});
test('reuse honors explicit age, variation, expiry and revalidation',()=>{
 const now=Date.UTC(2026,0,1);
 const age=h=>reuseUntil(new Headers(h),now);
 for(const policy of ['no-cache','private','no-store','max-age=0','max-age=oops'])
  assert(age({'cache-control':policy})<=now);
 assert.equal(age({'cache-control':'max-age=50',age:'20'}),now+30000);
 assert.equal(age({expires:new Date(now+5000).toUTCString()}),now+5000);
 for(const k of ['vary','set-cookie','content-range'])assert.equal(age({[k]:'*'}),0);
});
test('a stale response leaves no settled cache entry, concurrent consumers still share',async()=>{
 const c={assets:new DocumentAssetCache(),signal:new AbortController().signal};let count=0;
 const read=()=>sharedResource(c,'one',async scope=>{
  scope.responsePolicy(new Headers({'Cache-Control':'no-cache'}));return {url:String(++count)};
 });
 assert.deepEqual((await Promise.all([read(),read()])).map(x=>x.url),['1','1']);
 assert.equal((await read()).url,'2');
});
test('one stylesheet rewrite schedules one load per URL including distinct font subsets',async()=>{
 const r=new Renderer({}),c={signal:new AbortController().signal};let calls=0;
 r.resource=async url=>{calls++;return {url}};
 const css=Array.from({length:163},(_,i)=>'@font-face{font-family:f;src:url(/f'+(i%8)+'.woff2)}').join('');
 const out=await r.css(css,'https://site.example/',c);
 assert.equal(calls,8);assert.equal(out.match(/woff2/g).length,163);
});
test('module graph analysis reuses the AST and preserves imported names on cache hits',()=>{
 const r=new Renderer({}),c={signal:new AbortController().signal},base='https://site.example/entry';
 const text='import "./a";export * from "./b";export default import.meta.url';
 const options={module:true,resolveImport:s=>new URL(s,base).href};let imports;
 const run=s=>r.rewrite(s,base,{...options,onModuleImports:i=>imports=i},c);
 const a=run(text);imports=null;assert.equal(run(text),a);assert.deepEqual(imports,moduleSpecifiers(text));
 assert.notEqual(run(text.replace('./a','./c')),a);
 assert.equal(c.transformHits,1);assert.equal(c.transforms.size,1);
 assert.equal(rewriteJavaScript('function f(location){return {location}}',base),'function f(location){return {location}}');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {rewriteJavaScript} from '../standalone/javascript.js';
import {Renderer} from '../standalone/renderer.js';
import {scriptResponse,executableScript,normalizeImportMap,resolveModule,diagnosticUrl} from '../standalone/script-policy.js';

test('location transforms preserve sequence receivers, optional computed access and object keys',()=>{
 const source='globalThis.result=[(0,window).location.href,missing?.child["location"],({location}).location.href,({[location.href]:7})[location.href]];';
 const result=rewriteJavaScript(source,'https://example.com/'),window={},loc={href:'https://example.com/'};
 const global={__voidLocation:loc,__voidReceiver:value=>value===window?{location:loc}:value};
 new Function('window','missing','globalThis',result)(window,undefined,global);
 assert.deepEqual(global.result,[loc.href,undefined,loc.href,7]);
});
test('script MIME checks respect nosniff, legacy classic scripts and strict modules',()=>{
 const response=(mime,status=200,nosniff=false)=>({status,headers:[['content-type',mime],...(nosniff?[['x-content-type-options','nosniff']]:[])]});
 assert.equal(scriptResponse(response('application/javascript; charset=utf-8'),true),null);
 assert.equal(scriptResponse(response('text/plain')),null);
 assert.equal(scriptResponse(response('text/plain',200,true)).kind,'mime');
 assert.equal(scriptResponse(response('text/html'),true).kind,'mime');
 assert.equal(scriptResponse(response('text/javascript',404)).kind,'http');
 for(const type of ['','module','text/javascript','application/ecmascript','text/javascript1.5'])assert(executableScript(type));
 for(const type of ['importmap','application/json','text/plain'])assert(!executableScript(type));
});
test('import maps use document-relative targets, longest prefixes, scopes and blocked entries',()=>{
 const map=normalizeImportMap({imports:{pkg:'./pkg.js','lib/':'./lib/','lib/deep/':'./special/',blocked:null},scopes:{'./feature/':{pkg:'./feature-pkg.js'}}},'https://example.com/base/');
 assert.equal(resolveModule('pkg','https://example.com/base/other/main.js',map),'https://example.com/base/pkg.js');
 assert.equal(resolveModule('lib/deep/a.js','https://example.com/base/main.js',map),'https://example.com/base/special/a.js');
 assert.equal(resolveModule('pkg','https://example.com/base/feature/main.js',map),'https://example.com/base/feature-pkg.js');
 assert.throws(()=>resolveModule('blocked','https://example.com/',map),/blocks/);
 assert.throws(()=>resolveModule('missing','https://example.com/',map),/resolved/);
});
test('parallel and cyclic module entries reuse requests and script transformations',async()=>{
 const sources={'https://example.com/a.js':'import {b} from "./b.js";export const a=1;export const read=()=>b;', 'https://example.com/b.js':'import {a} from "./a.js";export const b=2;export const read=()=>a;'},counts=new Map();
 const engine={emit(){},jar:{cookieHeader:()=>''},transport:{async fetch(url){counts.set(url,(counts.get(url)||0)+1);await new Promise(resolve=>setTimeout(resolve,5));return {url,status:200,headers:[['content-type','text/javascript']],bytes:new TextEncoder().encode(sources[url]).buffer};}}};
 const renderer=new Renderer(engine),page={id:'test',tokens:new Set(),controller:new AbortController()},context=renderer.context(page,'https://example.com/');
 const [a,again,b]=await Promise.all([renderer.module('https://example.com/a.js',context),renderer.module('https://example.com/a.js',context),renderer.module('https://example.com/b.js',context)]);
 assert.equal(a.url,again.url);assert(b.url.startsWith('data:text/javascript'));assert.equal(context.modules.size,2);assert([...counts.values()].every(count=>count===1));
 renderer.rewrite('window.location.href','https://example.com/a.js',{},context);renderer.rewrite('window.location.href','https://example.com/a.js',{},context);assert.equal(context.transformHits,1);
 renderer.diagnostic(context,{kind:'load',url:'https://example.com/a.js?access_token=secret#code',message:'Script load failed.'});assert(!JSON.stringify(page.scriptDiagnostics).includes('secret'));assert.equal(diagnosticUrl('https://user:secret@example.com/a.js?q=secret'),'https://example.com/a.js');
});

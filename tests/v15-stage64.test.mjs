import test from 'node:test';
import assert from 'node:assert/strict';
import {createProxyFetch} from '../standalone/fetch.js';
import {mediaType,streamable} from '../standalone/media-stream.js';
import {runtimeFixture} from './stage3-runtime-fixture.mjs';
import {historyLog,summary} from '../public/diagnostics.js';
import {Renderer} from '../standalone/renderer.js';

function bridge(){
 const calls=[];
 const fetch=createProxyFetch(s=>new URL(s,'https://site.example/').href,globalThis.fetch,async(type,{url,options})=>{
  calls.push({url,options});
  return {url,status:200,headers:[],bytes:new Uint8Array([1])};
 });
 return {calls,fetch};
}
test('a local Request with shadowed fields stays local and produces no synthetic network GET',async()=>{
 const {calls,fetch}=bridge(),r=new Request('data:application/json,%7B%22ok%22%3Atrue%7D');
 Object.defineProperties(r,{url:{get:()=> 'https://site.example/player'},method:{get:()=> 'POST'},body:{get(){throw Error('not a real body')}}});
 assert.deepEqual(await (await fetch(r)).json(),{ok:true});
 assert.equal(calls.length,0);
});
test('a network request cannot use a shadow URL to move its headers or body to another origin',async()=>{
 const {calls,fetch}=bridge();
 const r=new Request('https://site.example/post',{method:'POST',body:'test',credentials:'omit'});
 Object.defineProperty(r,'url',{value:'https://elsewhere.example/'});
 await fetch(r);
 assert.equal(calls[0].url,'https://site.example/post');
 assert.equal(calls[0].options.credentials,'omit');
 assert.equal(calls[0].options.method,'POST');
 assert.equal(new TextDecoder().decode(calls[0].options.body),'test');
});
test('UMP is incremental media with an exact MIME boundary',()=>{
 for(const type of ['application/vnd.yt-ump','Application/Vnd.YT-UMP ; version=1'])assert(mediaType(type)&&streamable(type));
 for(const type of ['application/vnd.yt-ump-extra','text/vnd.yt-ump','application/vndXyt-ump'])assert(!mediaType(type));
});


import {FixtureDOMParser} from './stage3-dom-fixture.mjs';
test('only the intended player origin gets inline data reads, never a direct network connection',async t=>{
 const saved=globalThis.DOMParser;globalThis.DOMParser=FixtureDOMParser;t.after(()=>globalThis.DOMParser=saved);
 for(const [host,policy] of [['www.youtube.com','data:'],['m.youtube.com','data:'],['www.youtube.com.example',"'none'"],['example.com',"'none'"]]){
  const r=new Renderer({jar:{snapshot:()=>({cookies:'',local:{},session:{}})},preferences:{shortcuts:{}},emit(){}});
  const ctx=r.context({id:'html',tokens:new Set(),controller:new AbortController(),entries:[],index:0},'https://'+host+'/watch');
  const doc=new FixtureDOMParser().parseFromString(await r.html('<html><head></head><body></body></html>',ctx));
  const csp=doc.querySelector('meta[http-equiv="Content-Security-Policy"]').content;
  assert.equal(csp.match(/connect-src ([^;]+)/)[1],policy);
 }
});

import {mediaFailure} from '../standalone/media-stream.js';
test('media network failures are distinct from decode failures and benign interruptions',t=>{
 const f=runtimeFixture(t);
 for(const code of [1,2,3,4]){
  const event=new Event('error');
  Object.defineProperty(event,'target',{value:{tagName:'VIDEO',error:{code}}});
  f.document.dispatchEvent(event);
 }
 assert.deepEqual(f.messages.filter(x=>x.kind==='media').map(x=>x.mediaCode),[2,3,4]);
});
test('explicit service playback decisions use fixed labels and omit identifiers from the copied summary',()=>{
 const renderer=new Renderer({}),page={id:'clip'},context={page,url:'https://www.youtube.com/watch?v=hiddenID&token=private',signal:new AbortController().signal};
 const message=mediaFailure({mediaReason:'login',error:'never print'},context.url);
 assert.match(message,/LOGIN_REQUIRED/);
 renderer.diagnostic(context,{kind:'media',message,url:new URL(context.url).origin});
 const copied=summary(historyLog.last,'wisp','auto');
 assert.match(copied,/LOGIN_REQUIRED/);
 assert.doesNotMatch(copied,/hiddenID|private|never print/);
 assert.doesNotMatch(mediaFailure({mediaReason:'login'},'https://www.youtube.com.invalid/'),/LOGIN_REQUIRED/);
 assert.match(mediaFailure({mediaReason:'no-mse'},context.url),/Extensions/);
 assert.match(mediaFailure({mediaCode:2},context.url),/download/);
});

import {rewriteJavaScript} from '../standalone/javascript.js';
test('player coordination uses the isolated document without rewriting frame checks, navigation or messages',()=>{
 const src='var w=window===window.top?window:local()?window:window.top,v=w[key];window.top.postMessage(v,"*")';
 const script='https://www.youtube.com/s/player/main.js';
 const out=rewriteJavaScript(src,script,{playerDocument:true});
 assert.equal(out,src.replace(':window.top,v',':window,v'));
 assert.equal(rewriteJavaScript(src,script),src);
 assert.equal(rewriteJavaScript(src,'https://www.youtube.com.invalid/main.js',{playerDocument:true}),src);
 const ordinary='var w=window===window.top?window:window.top;';
 assert.equal(rewriteJavaScript(ordinary,script,{playerDocument:true}),ordinary);
});

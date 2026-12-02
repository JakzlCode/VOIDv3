import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './stage4-proxy-fixture.mjs';
import {createProxyFetch} from '../standalone/fetch.js';
import {runtimeFixture} from './stage3-runtime-fixture.mjs';

const pageUrl='https://fixture.example/docs/';
async function apiFixture(t){
 const f=await setup(t),p=f.proxy;await p.navigate('api',pageUrl);
 const page=p.pages.get('api'),c=page.context;let requestId=0;
 const run=createProxyFetch(v=>new URL(v,pageUrl).href,fetch,async(type,data)=>{
  const id=++requestId;await p.receive({source:c.window,data:{...data,type,voidPage:c.token,requestId:id}});
  const reply=c.window.messages.find(m=>m.requestId===id);
  if(reply.error)throw new TypeError(reply.error);return reply.result;
 });
 f.plans.set(p.transport.endpoint,{request:async({url,init})=>{
  if(new URL(url).pathname==='/redirect')return new Response(null,{status:307,headers:{Location:'/echo'}});
  const headers=new Headers(init.headers);
  return Response.json({url,method:init.method,type:headers.get('Content-Type'),marker:headers.get('X-Example'),body:await new Response(init.body).text()});
 }});
 return {...f,page,run};
}
for(const [method,input,body,contentType]of [
 ['GET','?q=spaces+%26+symbols',undefined,null],
 ['POST','/echo','{"hello":"world"}','application/json'],
 ['POST','/form',new URLSearchParams({name:'a & b'}),'application/x-www-form-urlencoded;charset=UTF-8'],
 ['PUT','/echo','replace','text/plain;charset=UTF-8'],
 ['PATCH','/echo','{"name":"updated"}','application/json'],
 ['DELETE','/echo','remove','text/plain;charset=UTF-8']
]){
 test('controlled echo through Fetch, page bridge and transport for '+method+' '+input,async t=>{
  const f=await apiFixture(t),headers={'X-Example':'allowed'};if(contentType==='application/json')headers['Content-Type']=contentType;
  const response=await f.run(input,{method,body,headers});
  const json=await response.clone().json();
  assert.equal(json.method,method);assert.equal(json.url,new URL(input,pageUrl).href);
  assert.equal(json.body,body?.toString()||'');assert.equal(json.type,contentType);assert.equal(json.marker,'allowed');
  assert.equal(f.calls.filter(c=>c.url===json.url).length,1);
 });
}
test('multipart submission includes its generated boundary and a 307 preserves method and bytes',async t=>{
 const f=await apiFixture(t),form=new FormData();form.append('name','Ada');
 const result=await f.run('/redirect',{method:'POST',body:form}),echo=await result.json();
 assert.equal(echo.method,'POST');assert.equal(result.redirected,true);assert.equal(echo.url,new URL('/echo',pageUrl).href);
 assert.match(echo.type,/^multipart\/form-data; boundary=/);assert.ok(echo.body.includes('--'+echo.type.split('boundary=')[1]));
 assert.match(echo.body,/name="name"\r\n\r\nAda/);
});
test('denied cross-origin API replies produce an origin-only diagnostic and no readable response',async t=>{
 const f=await apiFixture(t);
 await assert.rejects(f.run('https://elsewhere.example/private/token'),/origin/);
 const log=f.page.scriptDiagnostics.find(e=>e.kind==='cors');assert.equal(log.url,'https://elsewhere.example/');
});
test('invalid JSON emits a bounded diagnostic and still rejects the consumer promise',async t=>{
 const f=runtimeFixture(t);
 const promise=f.run("fetch('/api').then(r=>r.clone().json())");
 await new Promise(r=>setImmediate(r));const m=f.messages.find(m=>m.type==='fetch');
 f.reply(m,{url:m.url,status:200,headers:[],bytes:new TextEncoder().encode('invalid').buffer});
 await assert.rejects(promise,e=>e.name==='SyntaxError');
 assert.equal(f.messages.filter(m=>m.kind==='response-parse').length,1);
});
test('typed dynamic import fails explicitly before fetching an incompatible JavaScript module',async t=>{
 const f=runtimeFixture(t);
 await assert.rejects(f.run("window.__voidImport('./settings.json',document.URL,{with:{type:'json'}})"),/Typed module/);
 assert.equal(f.messages.filter(m=>m.type==='module').length,0);
 assert.equal(f.messages.filter(m=>m.kind==='unsupported').length,1);
});
test('page reports genuine unsupported media and rejected promises as separate categories',t=>{
 const f=runtimeFixture(t),event=new Event('error');
 Object.defineProperty(event,'target',{value:{tagName:'VIDEO',error:{code:4}}});
 f.document.dispatchEvent(event);f.context.dispatchEvent(new Event('unhandledrejection'));
 assert.deepEqual(f.messages.filter(m=>m.type==='script-diagnostic').map(m=>m.kind),['media','promise']);
});
test('documentation app hydrates a loading label, follows a route, and returns Back through the serialized frame bridge',async t=>{
 const {FixtureDOMParser}=await import('./stage3-dom-fixture.mjs');
 const old=globalThis.DOMParser;globalThis.DOMParser=FixtureDOMParser;t.after(()=>{globalThis.DOMParser=old;});
 const f=await setup(t),p=f.proxy,html='<html><head><title>Reference</title></head><body><p>Loading</p><script src="./client.js"></script></body></html>';
 p.renderer.html=Object.getPrototypeOf(p.renderer).html;
 const script=`const card=document.createElement('article');card.textContent='Loading';document.body.append(card);
 window.finished=fetch('./entries').then(r=>r.clone().json()).then(v=>{card.textContent=v.title;});
 card.addEventListener('click',()=>history.pushState({id:7},'', './entry/7'));
 addEventListener('popstate',()=>{card.textContent='Index'});`;
 f.plans.set(p.transport.endpoint,{request:({url})=>{
  if(url.endsWith('/client.js'))return new Response(script,{headers:{'content-type':'text/javascript'}});
  if(url.endsWith('/entries'))return Response.json({title:'Entry seven'});
  return new Response(html,{headers:{'content-type':'text/html'}});
 }});
 await p.navigate('docs',pageUrl);
 const page=p.pages.get('docs'),c=page.context;
 const output=new FixtureDOMParser().parseFromString(page.frame.html),scripts=output.querySelectorAll('script');
 const bootstrap=scripts.find(n=>!n.hasAttribute('src')&&!n.type);
 const site=scripts.find(n=>n.hasAttribute('data-void-original'));
 const frame=runtimeFixture(t,bootstrap.textContent);
 frame.context.PopStateEvent=class extends Event{constructor(type,init){super(type);this.state=init.state;}};
 frame.run(Buffer.from(site.src.split(',')[1],'base64').toString());
 const request=frame.messages.find(m=>m.type==='fetch');
 await p.receive({source:c.window,data:structuredClone(request)});
 frame.reply(request,c.window.messages.at(-1).result);
 await frame.run('window.finished');assert.equal(frame.run('card.textContent'),'Entry seven');
 frame.run("card.dispatchEvent(new Event('click'))");
 await p.receive({source:c.window,data:structuredClone(frame.messages.find(m=>m.type==='history'))});
 assert.equal(page.url,new URL('./entry/7',pageUrl).href);
 await p.command({type:'back',id:'docs'});const route=c.window.messages.findLast(m=>m.type==='route');
 const e=new Event('message');Object.defineProperties(e,{source:{value:frame.context.top},data:{value:route}});
 frame.context.dispatchEvent(e);assert.equal(frame.run('document.URL'),pageUrl);assert.equal(frame.run('card.textContent'),'Index');
 assert.equal(f.calls.filter(call=>call.url===pageUrl).length,1);
});

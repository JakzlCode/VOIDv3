import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,pause} from './reliability-fixture.mjs';
import {runtimeFixture} from './stage3-runtime-fixture.mjs';
import {setup} from './stage4-proxy-fixture.mjs';
import {Renderer} from '../standalone/renderer.js';
import {FixtureDOMParser} from './stage3-dom-fixture.mjs';

const root='https://site.example/';
async function network(t,request){
 const f=fixture({limits:{request:180,streamIdle:180}});
 t.after(()=>f.transport.destroy());
 await f.transport.initialize();
 f.plans.set(f.transport.endpoint,{request});
 return f;
}
test('streamed POST delivers split UTF-8 before EOF and does not expire while making progress',async t=>{
 let push;
 const f=await network(t,()=>new Response(new ReadableStream({start(c){push=c}}),{headers:{'Content-Type':'text/event-stream'}}));
 const pipe=new TransformStream(),reader=pipe.readable.pipeThrough(new TextDecoderStream()).getReader();
 const result=f.transport.fetch(root,{method:'POST',body:'sample',openMedia:()=>pipe.writable.getWriter()});
 result.catch(()=>{});
 const first=reader.read();first.catch(()=>{});
 const bytes=new TextEncoder().encode('🌎');
 await pause(15);
 assert(push);
 for(const byte of bytes){push.enqueue(Uint8Array.of(byte));await pause(62)}
 assert.deepEqual(await first,{value:'🌎',done:false});
 push.close();assert((await reader.read()).done);
 assert.equal((await result).streamBytes,4);assert.equal(f.calls.filter(c=>c.url===root).length,1);
});
test('stalled streams time out, free the lease, and do not replay after headers',async t=>{
 let cancelled=false;
 const f=await network(t,()=>new Response(new ReadableStream({cancel(){cancelled=true}}),{headers:{'content-type':'video/webm'}}));
 const writer=new TransformStream().writable.getWriter();
 await assert.rejects(f.transport.fetch(root,{openMedia:()=>writer}),e=>e.kind==='response-timeout');
 await pause(5);assert(cancelled);assert.equal(f.transport.leases.size,0);assert.equal(f.transport.active,0);
 assert.equal(f.calls.filter(c=>c.url===root).length,1);
});
test('an opaque response never offers a body to page code',async t=>{
 const {proxy:p,plans}=await setup(t);await p.navigate('a',root);const c=p.pages.get('a').context;
 plans.set(p.transport.endpoint,{request:()=>new Response('hidden',{headers:{'content-type':'text/event-stream'}})});
 await p.receive({source:c.window,data:{voidPage:c.token,type:'fetch',url:'https://foreign.example/',options:{mode:'no-cors',method:'POST'},requestId:100}});
 const result=c.window.messages.find(m=>m.requestId===100).result;
 assert.equal(result.type,'opaque');assert(!result.stream);assert.equal(result.bytes.byteLength,0);
});
test('invalid WebSocket protocols fail synchronously without starting a handshake',t=>{
 const f=runtimeFixture(t);
 for(const arg of ['["bad name"]','["a","a"]','""'])assert.throws(()=>f.run('new WebSocket("/socket",'+arg+')'),{name:'SyntaxError'});
 assert(!f.messages.some(m=>m.type==='socket-open'));
});
test('valid WebSocket protocol is visible before the open handler; bytes retain their slice',t=>{
 const f=runtimeFixture(t);
 f.run('var w=new WebSocket("/socket",["chat","chat2"]),opened;w.onopen=()=>opened=w.protocol;w.binaryType="arraybuffer";w.deliver("open","chat2")');
 assert.equal(f.run('opened'),'chat2');
 const size=f.run('var size;w.onmessage=e=>size=e.data.byteLength;w.deliver("message",new Uint8Array([1,2,3]).subarray(1,2));size');
 assert.equal(size,1);
});
test('async classic script does not hold the document or lose integrity metadata',async t=>{
 const previous=globalThis.DOMParser;globalThis.DOMParser=FixtureDOMParser;t.after(()=>globalThis.DOMParser=previous);
 const page={id:'doc',controller:new AbortController(),tokens:new Set(),index:0,entries:[]};
 const r=new Renderer({jar:{cookieHeader:()=>'',snapshot:()=>({})},preferences:{},emit(){},transport:{fetch(){throw Error('parser must not block on async script')}}});
 const html=await r.html('<html><head><script async integrity="sha256-YWJj" src="./slow.js"></script></head><body>ready</body></html>',r.context(page,root));
 const doc=new FixtureDOMParser().parseFromString(html),node=doc.querySelectorAll('script').find(s=>s.hasAttribute('async'));
 assert(node);assert.equal(node.getAttribute('data-void-original'),root+'slow.js');assert.equal(node.getAttribute('integrity'),'sha256-YWJj');assert(!node.hasAttribute('src'));
});
import {workerGraph} from '../standalone/worker.js';
import {openSocket} from '../standalone/socket.js';
import {createProxyXHR} from '../standalone/xhr.js';

test('worker scripts require same origin at every hop and JavaScript MIME',async()=>{
 const context={url:root,signal:new AbortController().signal};
 const render=(source,mime='text/javascript',target)=>({fetch:async(url,c,priority,options)=>{
  assert(options.document);assert(options.maxBytes<=16*1024*1024);
  return {url:target||url,status:200,headers:[['content-type',mime]],bytes:new TextEncoder().encode(source)};
 }});
 const graph=(r,url=root)=>workerGraph(r,context,url,true);
 await assert.rejects(graph(render(''),'https://foreign.example/w.js'),/origin/);
 await assert.rejects(graph(render('import "https://foreign.example/x.js"')),/origin/);
 await assert.rejects(graph(render('','text/javascript','https://foreign.example/')),/origin/);
 await assert.rejects(graph(render('','text/html')),/MIME/);
 await assert.rejects(graph(render('import "./"')),/Cyclic/);
 assert.equal((await graph(render('postMessage(1)'))).length,1);
});

test('socket rejects unoffered handshake selections and reclaims the handle on a stalled handshake',async()=>{
 class Fixture{
  constructor(){this.session_ptr=1;this.closed=0;this.create_request(root,null,()=>assert.fail('unexpected open'),()=>{})}
  create_request(url,data,finish,header){this.finish=finish;this.line=s=>header(new TextEncoder().encode(s))}
  close_now(){this.session_ptr=null;this.closed++}
 }
 for(const reason of ['stall','invalid','failure']){
  const s=openSocket(Fixture,root,['echo'],{},15);
  let errors=0;s.onerror=()=>errors++;
  if(reason==='invalid'){s.line('Sec-WebSocket-Protocol: other');s.finish(0)}
  if(reason==='failure')s.finish(7);
  await pause(35);
  assert.equal(errors,1);assert.equal(s.closed,1);
 }
});

test('text XHR reports decoded progress before EOF without splitting UTF-8 characters',async t=>{
 const previous=globalThis.document;globalThis.document={baseURI:root};t.after(()=>globalThis.document=previous);
 let controller;
 const XHR=createProxyXHR(async()=>new Response(new ReadableStream({start(c){controller=c}})));
 const x=new XHR(),states=[];x.open('POST','/events');
 const done=new Promise(resolve=>x.onloadend=resolve);
 x.onprogress=()=>states.push([x.readyState,x.responseText]);x.send('sample');
 const bytes=new TextEncoder().encode('a🌎');controller.enqueue(bytes.slice(0,2));
 await pause(10);assert.deepEqual(states,[[3,'a']]);controller.enqueue(bytes.slice(2));controller.close();
 await done;assert.deepEqual(states.at(-1),[3,'a🌎']);assert.equal(x.responseText,'a🌎');
});

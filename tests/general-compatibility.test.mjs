import test from 'node:test';
import assert from 'node:assert/strict';
import {eventSourceClass} from '../standalone/event-source.js';
import {streamable} from '../standalone/media-stream.js';
function events(chunks,status=200,mime='text/event-stream'){
 let options;
 const E=eventSourceClass(async(url,init)=>{
  options=init;
  return {status,url,headers:new Headers({'Content-Type':mime}),body:new ReadableStream({start(c){for(const v of chunks)c.enqueue(v);c.close()}})};
 },s=>new URL(s,'https://fixture.example/').href);
 return [E,()=>options];
}
test('event parsing handles split Unicode, CRLF, comments, named and multiline messages',async()=>{
 const [E,options]=events([...new TextEncoder().encode(':comment\rid: 4\r\ndata: ä\ndata: b\n\nevent: final\ndata: c\n\n')].map(n=>Uint8Array.of(n)));
 const s=new E('/events'),rows=[];
 await new Promise((resolve,reject)=>{s.onerror=reject;s.onmessage=e=>rows.push(e.data,e.lastEventId);s.addEventListener('final',e=>{rows.push(e.data);s.close();resolve()})});
 assert.deepEqual(rows,['ä\nb','4','c']);assert.equal(s.readyState,2);assert(options().signal.aborted);
});
test('event errors are terminal on wrong MIME and 204, credentials are explicit',async()=>{
 for(const [status,mime] of [[204,'text/event-stream'],[200,'text/html']]){
  const [E,options]=events([],status,mime);const s=new E('/events',{withCredentials:true});
  await new Promise(resolve=>s.onerror=resolve);assert.equal(s.readyState,2);assert.equal(options().credentials,'include');
  assert.throws(()=>new E('file:///private'),{name:'SyntaxError'});
 }
});
test('only selected text and binary MIME types join existing media streams',()=>{
 for(const type of ['video/webm','application/octet-stream','text/event-stream; charset=UTF-8','application/x-ndjson','text/plain','application/json-seq'])assert(streamable(type));
 for(const type of ['application/json','text/html','application/javascript','text/css','text/plainx'])assert(!streamable(type));
});
import {runtimeFixture} from './stage3-runtime-fixture.mjs';
test('Blob sends preserve wire order and snapshot the requested view',async t=>{
 const f=runtimeFixture(t);
 f.run("var sock=new WebSocket('wss://site.example/'),bytes=new Uint8Array([9,8,7,6]);sock.readyState=1;sock.send(new Blob(['first']));sock.send('second');sock.send(bytes.subarray(1,3));bytes.fill(0)");
 await f.run('sock.pending');
 const sent=f.messages.filter(m=>m.type==='socket-send');
 assert.equal(new TextDecoder().decode(sent[0].data),'first');
 assert.equal(sent[1].data,'second');assert.deepEqual([...sent[2].data],[8,7]);
});

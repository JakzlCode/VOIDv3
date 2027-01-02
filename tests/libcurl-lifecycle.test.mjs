import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFile} from 'node:fs/promises';
import {RelayConnection} from '../standalone/connection.js';
// Execute the installed, unmodified JS classes. Only their native WASM calls
// and timer scheduler are stubbed; this is not a browser or live-network test.
const source=await readFile(new URL('../node_modules/libcurl.js/libcurl.mjs',import.meta.url),'utf8');
const classes=source.slice(source.indexOf('class CurlSession {'),source.indexOf('class CurlWebSocket extends'));
function pinned(){
 const timers=[],intervals=new Map(),cleaned=[],callbacks=new Map(),nativeCalls=[];let id=0,ptr=0;
 const ctx=vm.createContext({setTimeout(fn){timers.push(fn);return ++id;},setInterval(fn){intervals.set(++id,fn);return id;},clearInterval(i){intervals.delete(i);},ReadableStream,Response,Request,Headers,AbortSignal,DOMException,TextEncoder,Uint8Array,ArrayBuffer,URL,ProxyFailure:Error,
  check_loaded(){},check_proxy(){},Module:{addFunction(fn){callbacks.set(++ptr,fn);return ptr;},removeFunction(p){callbacks.delete(p);},HEAPU8:new Uint8Array()},c_func:(fn,args)=>fn(...args),c_func_str:()=>JSON.stringify({status:200,headers:[]}),allocate_array:()=>++ptr,_free(){},error_msg(){},get_error_str:()=>'',HeadersDict:class extends Headers{},navigator:{userAgent:'fixture'},
  _session_create:()=>++ptr,_session_set_options(){},_session_add_request(){},_session_remove_request(){},_session_get_active(p){nativeCalls.push(['get',p]);return 0;},_session_perform(p){nativeCalls.push(['perform',p]);},_session_cleanup(p){nativeCalls.push(['close',p]);},_create_request:()=>++ptr,_request_cleanup:p=>cleaned.push(p),_http_get_info(){},_http_set_options(){},_request_set_proxy(){},status_messages:{200:'OK'}
 });
 vm.runInContext(classes+';globalThis.CurlSession=CurlSession;globalThis.HTTPSession=HTTPSession;',ctx);
 const flush=()=>{while(timers.length)timers.shift()();};return{ctx,timers,intervals,cleaned,nativeCalls,flush};
}
test('baseline pinned session leaves interval alive after abort and close (confirmed upstream behavior)',()=>{
 const h=pinned(),session=new h.ctx.HTTPSession(),controller=new AbortController();
 const handle=session.stream_response('https://example.com',()=>{},()=>session.remove_request(handle),controller.signal);session.start_request(handle);controller.abort();session.close();h.flush();
 assert.equal(session.session_ptr,null);assert.equal(h.intervals.size,1);for(const fn of h.intervals.values())fn();assert.ok(h.nativeCalls.some(([kind,p])=>kind==='perform'&&p===null));
});
test('retiring the pinned session clears its interval, preserves queued removal order and never double-frees',()=>{
 const h=pinned(),session=new h.ctx.HTTPSession(),manager=new RelayConnection({}),controller=manager.epoch;
 // clearInterval must address the scheduler used by these actual pinned classes.
 const nativeClear=globalThis.clearInterval;globalThis.clearInterval=id=>h.intervals.delete(id);
 try{
  manager.curl=session;
  for(let i=0;i<3;i++){const handle=session.stream_response('https://example.com',()=>{},()=>session.remove_request(handle),controller.signal);session.start_request(handle);}
  manager.retire(new Error('interrupted'));assert.equal(h.intervals.size,0);h.flush();
  assert.equal(session.session_ptr,null);assert.equal(session.requests_list.length,0);assert.equal(h.cleaned.length,3);assert.equal(new Set(h.cleaned).size,3);assert.equal(h.nativeCalls.some(([kind,p])=>kind==='perform'&&p===null),false);
  manager.closeSession(session);h.flush();assert.equal(h.nativeCalls.filter(([kind])=>kind==='close').length,1);
 }finally{globalThis.clearInterval=nativeClear;}
});
test('a delayed fetch body cannot allocate a request or restart polling on a retired pinned session',async()=>{
 const h=pinned(),session=new h.ctx.HTTPSession(),manager=new RelayConnection({});let release;
 h.ctx.HTTPSession.create_options=()=>new Promise(resolve=>release=resolve);
 const pending=session.fetch('https://example.com/',{method:'POST'});manager.closeSession(session);release(new Uint8Array([1]));
 await assert.rejects(pending,/retired/);h.flush();assert.equal(h.intervals.size,0);assert.equal(session.last_request_id,0);assert.equal(session.requests_list.length,0);
});

test('pinned fetch originally enters request_async after a body-preparation cancellation',async()=>{
 const h=pinned(),session=new h.ctx.HTTPSession(),controller=new AbortController();let release,abortedAtAllocation=false;
 h.ctx.HTTPSession.create_options=()=>new Promise(resolve=>release=resolve);session.request_async=async(_url,params)=>{abortedAtAllocation=params.signal.aborted;return 'sent';};
 const pending=session.fetch('https://example.com/',{method:'POST',signal:controller.signal});controller.abort();release(new Uint8Array([1]));assert.equal(await pending,'sent');assert.equal(abortedAtAllocation,true);
});
test('healthy-session allocation guard stops a cancelled POST before any native work',async()=>{
 const h=pinned(),session=new h.ctx.HTTPSession(),manager=new RelayConnection({}),controller=new AbortController();let release;
 manager.guardSession(session);h.ctx.HTTPSession.create_options=()=>new Promise(resolve=>release=resolve);
 const pending=session.fetch('https://example.com/',{method:'POST',signal:controller.signal});controller.abort();release(new Uint8Array([1]));
 await assert.rejects(pending,{name:'AbortError'});assert.equal(session.last_request_id,0);assert.equal(h.intervals.size,0);assert.ok(session.session_ptr);manager.closeSession(session);h.flush();
});

test('allocation guard preserves the pinned successful request and response contract',async()=>{
 const h=pinned(),session=new h.ctx.HTTPSession(),manager=new RelayConnection({});manager.guardSession(session);h.ctx.HTTPSession.create_options=async()=>null;
 const pending=session.fetch('https://example.com/');await new Promise(resolve=>setImmediate(resolve));assert.equal(session.last_request_id,1);assert.equal(session.active_requests,1);session.end_callback(0,0);
 const response=await pending;assert.equal(response.status,200);assert.equal((await response.arrayBuffer()).byteLength,0);h.flush();assert.equal(session.requests_list.length,0);assert.equal(h.cleaned.length,1);
 const nativeClear=globalThis.clearInterval;globalThis.clearInterval=id=>h.intervals.delete(id);try{manager.closeSession(session);h.flush();assert.equal(h.intervals.size,0);}finally{globalThis.clearInterval=nativeClear;}
});
test('late first bytes and late native success cannot query a detached HTTP handle',()=>{
 for(const completed of [true,false]){
  const h=pinned(),s=new h.ctx.HTTPSession(),manager=new RelayConnection({}),ctrl=new AbortController();
  manager.guardSession(s);
  let headers=0,finished=false;
  const ptr=s.stream_response('https://example.com/media',()=>headers++,()=>{if(!finished)s.remove_request(ptr);finished=true;},ctrl.signal);
  s.start_request(ptr);ctrl.abort();
  if(completed)s.end_callback(0,0);else s.request_callbacks[0].data(new Uint8Array([1]));
  h.flush();assert.equal(headers,0);assert.equal(s.active_requests,0);
  assert.deepEqual(Object.keys(s.request_callbacks),[]);assert.equal(h.cleaned.length,1);
 }
});
test('only complete bodyless final HEAD can map a representation-length mismatch to success',()=>{
 for(const [method,status,terminated,size,body,code,expected] of [
  ['HEAD',200,true,128,false,18,0],['HEAD',404,true,12,false,18,0],
  ['GET',200,true,128,false,18,18],['HEAD',103,true,128,false,18,18],
  ['HEAD',200,false,128,false,18,18],['HEAD',200,true,0,false,18,18],
  ['HEAD',200,true,128,true,18,18],['HEAD',200,true,128,false,28,28]
 ]){
  const h=pinned(),s=new h.ctx.HTTPSession();let result;
  s.request_async=url=>s.stream_response(url,()=>{},n=>result=n);
  new RelayConnection({}).guardSession(s);
  const ptr=s.request_async('https://example.com/',{method});s.start_request(ptr);
  const cb=s.request_callbacks[0],header=line=>cb.headers(new TextEncoder().encode(line+'\r\n'));
  header('HTTP/2 '+status);header('Content-Length: '+size);
  if(terminated)header('');
  if(body)cb.data(Uint8Array.of(1));
  s.end_callback(0,code);assert.equal(result,expected);
 }
});

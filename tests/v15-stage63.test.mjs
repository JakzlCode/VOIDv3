import test from 'node:test';
import assert from 'node:assert/strict';
import {errorPage} from '../public/pages.js';
import {History} from '../public/diagnostics.js';
import {runtimeFixture} from './stage3-runtime-fixture.mjs';
import {rewriteJavaScript} from '../standalone/javascript.js';
import {workerImport} from '../standalone/worker.js';
import {pageMessage} from '../standalone/bridge-policy.js';
import {Renderer} from '../standalone/renderer.js';
const site='https://site.example/app/',cdn='https://cdn.example/script.js';

test('only developer errors include a logs shortcut, after any available website response',()=>{
 for(const responseAvailable of [true,false])for(const developer of [true,false]){
  const html=errorPage(site,{status:403},{developer,responseAvailable});
  assert.equal(html.includes('View Website Response'),responseAvailable);
  assert.equal(html.includes('data-open-log'),developer);
  if(developer&&responseAvailable)assert(html.indexOf('error-view-response')<html.indexOf('data-open-log'));
 }
});
test('an opaque document base resolves relative to the active virtual route',t=>{
 const f=runtimeFixture(t,undefined,c=>{c.location={href:'about:srcdoc'};c.URL=class extends URL{}});
 assert.equal(f.run('new URL("null","about:srcdoc").href'),site+'null');
 assert.equal(f.run('new URL("./asset",location).href'),site+'asset');
 assert(f.run('URL.canParse("./asset","about:srcdoc")'));
 assert.equal(f.run('new URL("x","https://other.example/app/").origin'),'https://other.example');
 assert.throws(()=>f.run('new URL("x","about:blank")'),{name:'TypeError'});
 assert.throws(()=>f.run('new URL("")'),{name:'TypeError'});
 f.run('history.pushState({},"","/next/page")');
 assert.equal(f.run('new URL("x","about:srcdoc").pathname'),'/next/x');
});
test('blank isolated history helpers fall back without reading another window',t=>{
 const f=runtimeFixture(t);
 const helper=Object.create(null);let reads=0;
 Object.defineProperty(helper,'history',{get(){reads++;throw Error('foreign')}});
 const frame={src:'about:blank',contentWindow:helper,contentDocument:null,hasAttribute:()=>false,sandbox:{contains:k=>k==='allow-same-origin'}};
 f.document.getElementsByTagName=()=>[frame];f.context.helper=helper;
 const run=s=>f.run(rewriteJavaScript(s,site));
 assert(run('(helper.history||window.history)===history'));assert.equal(reads,0);
 assert.equal(run('({history:17}).history'),17);assert.equal(run('null?.history'),undefined);
 frame.src='https://other.example';
 assert.throws(()=>run('helper["history"]'),/foreign/);
});
test('alternating diagnostics coalesce without suppressing requests or unrelated errors',()=>{
 const h=new History();
 for(let i=0;i<2000;i++){
  h.add('Err','Website','11:10:03 AM [ERROR] Invalid URL',{tab:'t',url:site});
  h.add('Err','Renderer','runtime',{tab:'t',url:site});
 }
 assert.equal(h.size,2);assert.deepEqual(h.values().map(x=>x.count),[2000,2000]);
 h.add('Err','Website','11:10:04 AM [ERROR] Invalid URL',{tab:'t',url:site});
 assert.equal(h.at(0).count,2001);
 h.add('Err','Renderer','runtime',{tab:'other',url:site});
 h.add('Err','Renderer','runtime',{tab:'t',url:cdn});
 h.add('Err','Website','different',{tab:'t',url:site});
 for(let i=0;i<2;i++)h.add('Err','Network','HTTP 403',{request:i});
 assert.equal(h.size,7);
});
test('diagnostic burst tracking is bounded, evicts stale IDs and clears with the log',()=>{
 const h=new History();h.resize(3);
 for(let i=0;i<100;i++)h.add('Err','Website','failure '+i);
 assert.equal(h.size,3);assert(h.recentErrors.size<=32);
 h.add('Err','Website','failure 94');assert.equal(h.at(2).count,1);
 h.clear();assert.equal(h.size,0);assert.equal(h.recentErrors.size,0);
});
test('a successful websocket delivery remains a message event with no error diagnostic',t=>{
 const f=runtimeFixture(t);
 f.run('var received=0, socket=new WebSocket("/chat");socket.onmessage=()=>received++;socket.deliver("open","");for(let i=0;i<3000;i++)socket.deliver("message","hello")');
 assert.equal(f.run('received'),3000);assert(!f.messages.some(m=>m.type==='script-diagnostic'||m.level==='Err'));
});
test('classic launcher request requires explicit credential omission',()=>{
 const m={type:'worker',url:cdn,importOnly:true,module:false,credentials:'omit',requestId:1};
 assert(pageMessage(m).importOnly);
 for(const patch of [{module:true},{credentials:'same-origin'},{importOnly:'true'}])assert.throws(()=>pageMessage({...m,...patch}));
});
test('worker script imports pass CORS, status, type, size and cancellation gates',async()=>{
 const ac=new AbortController(),ctx={url:site,signal:ac.signal,page:{id:'a',controller:ac}};
 let allowed=true,mime='text/javascript',status=200;
 const renderer=new Renderer({transport:{fetch:async(url,opts)=>{
  assert.equal(opts.credentials,'omit');assert(opts.cors);assert.equal(opts.maxBytes,16*1024*1024);
  const headers=[['content-type',mime],['access-control-allow-origin',allowed?'*':'https://other.example']];
  opts.checkResponse({url,status,headers});
  return {url,status,headers,bytes:new TextEncoder().encode('self.started=true')};
 }}});
 assert.equal((await workerImport(renderer,ctx,cdn))[0].source,'self.started=true');
 allowed=false;await assert.rejects(workerImport(renderer,ctx,cdn),{kind:'cors'});
 allowed=true;mime='text/html';await assert.rejects(workerImport(renderer,ctx,cdn));
 mime='text/javascript';status=403;await assert.rejects(workerImport(renderer,ctx,cdn));
 await assert.rejects(workerImport(renderer,ctx,'http://cdn.example/js'));
 status=200;ac.abort();await assert.rejects(workerImport(renderer,ctx,cdn),{name:'AbortError'});
});


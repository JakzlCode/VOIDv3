import assert from 'node:assert/strict';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {cpus} from 'node:os';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {server as wisp,logging} from '@mercuryworkshop/wisp-js/server';
import {NodeTCPSocket} from '../node_modules/@mercuryworkshop/wisp-js/src/server/net.mjs';
import {browserPath} from './browser-path.mjs';
import {resolvePublicHost} from '../server/security.mjs';
import {captureScrollbarSequence} from './scrollbar-browser-capture.mjs';

const [file,label,mode='fixture']=process.argv.slice(2);
const root=process.env.VOID_BENCH_OUTPUT||'test-results/request-scheduler-optimization';
await mkdir(root,{recursive:true});
const report={file,mode,cpu:cpus()[0].model,runs:[],sites:[]};
const local=mode!=='live',key='/'+randomUUID()+'/',servers=[],connections=new Set();
const listen=async server=>{servers.push(server);await new Promise((r,j)=>server.once('error',j).listen(0,'127.0.0.1',r));return server.address().port;};
const fixtureHost=/^r\d+\.void-fixture\.test$/;
const large=Buffer.alloc(2*1024*1024,65),pixel='<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><rect width="12" height="12" fill="purple"/></svg>';
let latency=12,requests=0,relayDelay=0,profile='mixed';const requestLog=[];
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function fixture(req,res){
 requests++;if(mode==='stage7-startup')requestLog.push(req.url);const url=new URL(req.url,'http://'+req.headers.host),n=Number(url.searchParams.get('n'))||0;
 let body,type='text/javascript';
 if(url.pathname==='/redirect'){res.writeHead(307,{Location:'/echo','Set-Cookie':'probe=kept; HttpOnly; Path=/'}).end();return;}
 if(url.pathname==='/echo'){
  const chunks=[];for await(const part of req)chunks.push(part);
  res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({method:req.method,body:Buffer.concat(chunks).toString(),cookie:req.headers.cookie}));return;
 }
 if(url.pathname==='/range'&&req.headers.range==='bytes=2-4'){res.writeHead(206,{'Content-Range':'bytes 2-4/6'}).end('cde');return;}
 if(url.pathname==='/chunks'){res.writeHead(200,{'Content-Type':'text/plain'}).write('first');setTimeout(()=>res.end('second'),30);return;}
 if(url.pathname==='/late'){setTimeout(()=>res.end('late'),300);return;}

 if(url.pathname==='/scrollbars'){
  type='text/html';
  body=`<!doctype html><title>Website scrolling fixture</title><style>
   body{margin:20px;min-height:160vh;font:16px system-ui}main{display:flex;flex-wrap:wrap;gap:14px}
   .scroller{overflow:auto;width:200px;height:200px;border-radius:20px;border:1px solid #55427b}
   .scroller div{min-height:620px;background:linear-gradient(white,#ddd0fa)}
   #rounded{overscroll-behavior-y:contain}#square{border-radius:0}#native{scrollbar-width:none}#contained{overscroll-behavior-y:none}
   dialog{max-height:230px;border-radius:16px}dialog div{height:460px}
  </style><h1>Website scrollbar fixture</h1><main>
   <aside class="scroller" id="rounded"><div>Rounded sidebar</div></aside><aside class="scroller" id="square"><div>Square sidebar</div></aside>
   <aside class="scroller" id="native"><div>Author-hidden scrollbar</div></aside><aside class="scroller" id="contained"><div>Author-disabled overscroll</div></aside>
  </main><iframe id="nested-website" title="Square website iframe" src="/scrollbars-inner" width="220" height="120"></iframe><dialog id="site-dialog"><div>Scrollable website dialog</div></dialog>`;
 }else if(url.pathname==='/scrollbars-inner'){
  type='text/html';body='<!doctype html><title>Square iframe</title><p id="frame-content" style="min-height:500px">Square website iframe</p>';
 }else if(url.pathname==='/page'){
  const scripts=profile==='scripts'?72:24,images=profile==='images'?72:16,apis=profile==='apis'?64:12;
  type='text/html';const hosts=Array.from({length:12},(_,i)=>'http://r'+i+'.void-fixture.test');
  const external=(tag,attr,path,i,extra='')=>'<'+tag+' '+extra+' '+attr+'="'+hosts[i%hosts.length]+path+'?n='+n+'-'+i+'">'+(tag==='script'?'</script>':'');
  body='<!doctype html><title>Starting</title><h1>Fixture page</h1><script>window.seq=[];</script>'+
    Array.from({length:scripts},(_,i)=>external('script','src','/blocking',i)).join('')+
    external('link','href','/css',1,'rel="stylesheet"')+external('script','src','/async',2,'async')+external('script','src','/defer',3,'defer')+
    '<script type="module" src="/module"></script>'+
    Array.from({length:images},(_,i)=>external('img','src','/image',i)).join('')+
    '<script>Promise.all(Array.from({length:'+apis+'},(_,i)=>fetch("/api?i="+i).then(r=>r.text()))).then(()=>window.apiDone=true);window.addEventListener("load",()=>window.loaded=true);const check=setInterval(()=>{if(window.apiDone&&window.loaded&&window.moduleDone&&window.asyncDone&&window.deferDone&&window.seq.join(",")===Array.from({length:'+scripts+'},(_,i)=>i).join(",")&&[...document.images].every(i=>i.naturalWidth===12)&&getComputedStyle(document.querySelector("h1")).color==="rgb(1, 2, 3)"){clearInterval(check);if(performance.getEntriesByName("fixture-script").length)console.info("void-fixture-script-ms "+performance.getEntriesByName("fixture-script").at(-1).startTime);document.title="Fixture complete"}},10);</script>';
 }else if(url.pathname==='/blocking')body='seq.push('+Number(url.searchParams.get('n').split('-').at(-1))+');';
 else if(url.pathname==='/defer')body='window.deferDone=true';
 else if(url.pathname==='/async')body='window.asyncDone=true';
 else if(url.pathname==='/module')body=profile==='modules'?Array.from({length:18},(_,i)=>'import {ok as k'+i+'} from "./dependency?i='+i+'";').join('')+'window.moduleDone=['+Array.from({length:18},(_,i)=>'k'+i).join(',')+'].every(Boolean);':'import {ok} from "./dependency";window.moduleDone=ok';
 else if(url.pathname==='/dependency')body='export const ok=true';
 else if(url.pathname==='/api'){body='{}';type='application/json';}
 else if(url.pathname==='/css'){body='h1{color:rgb(1,2,3)}';type='text/css';}
 else if(url.pathname==='/large'){body=large;type='application/octet-stream';}
 else{body=pixel;type='image/svg+xml';}
 if(mode==='process'&&type==='text/javascript')body+=';performance.mark("fixture-script");';
 setTimeout(()=>res.writeHead(200,{'Content-Type':type,'Content-Length':Buffer.byteLength(body)}).end(body),latency);
}
let wsUrl,browser,acceptRelay=mode!=='stage7-startup';
try{
 if(local){
  const port=await listen(http.createServer(fixture));
  // Only the fixed fixture hosts can reach this process's ephemeral HTTP server.
  // The startup health check still uses a real TLS connection to example.com.
  class FixtureSocket extends NodeTCPSocket{
   constructor(host,remotePort){super(fixtureHost.test(host)?'127.0.0.1':host,fixtureHost.test(host)?port:remotePort);this.fixture=fixtureHost.test(host);}
   async send(data){if(relayDelay&&this.fixture)await pause(relayDelay);return super.send(data);}
   async recv(){const data=await super.recv();if(data&&relayDelay&&this.fixture)await pause(relayDelay);return data;}
  }
  Object.assign(wisp.options,{hostname_whitelist:[fixtureHost,/^example\.com$/],allow_loopback_ips:true,allow_direct_ip:false,allow_udp_streams:false,port_whitelist:[80,443],stream_limit_total:128,dns_method:host=>fixtureHost.test(host)?'127.0.0.1':resolvePublicHost(host)});
  logging.set_level(logging.ERROR);
  const relay=http.createServer();relay.on('upgrade',(req,socket,head)=>{
   if(!acceptRelay||req.url!==key||req.headers.origin!=='null'){socket.destroy();return;}
   connections.add(socket);socket.on('close',()=>connections.delete(socket));wisp.routeRequest(req,socket,head,{TCPSocket:FixtureSocket});
  });
  wsUrl='ws://127.0.0.1:'+await listen(relay)+key;
 }
 browser=await chromium.launch({executablePath:browserPath(),args:mode==='profiles'?['--js-flags=--max-old-space-size=128']:[],chromiumSandbox:true,headless:true});
 report.browser=browser.version();
 const ctx=await browser.newContext();
 await ctx.addInitScript(({wsUrl,mode})=>{
  if(window!==top)return;
  if(!localStorage.getItem('void-iii:settings'))localStorage.setItem('void-iii:settings',JSON.stringify({scrollingWarningDismissed:true,...(mode==='ui-scrollbars'?{appearance:{pageScrollbars:true,pageScrollbarsConfigured:true}}:{})}));
  if(wsUrl){const WS=window.WebSocket;window.WebSocket=class extends WS{constructor(url,...rest){super(wsUrl,...rest);}};}
  const dispatch=EventTarget.prototype.dispatchEvent;
  EventTarget.prototype.dispatchEvent=function(event){
   if(event.detail?.type==='fatal')window.fixtureFatal=event.detail.message;
   if(event.detail?.type==='ready'&&this.transport)window.fixtureProxy=this;
   if(event.detail?.type==='requests'&&this.transport)window.startupProxy=this;
   return dispatch.call(this,event);
  };
 },{wsUrl,mode});
 const page=await ctx.newPage();
 await page.goto(pathToFileURL(file).href);
 if(mode==='stage7-startup'){
  const go=async path=>{await page.locator('#address').fill('http://r0.void-fixture.test/'+path);await page.locator('#address').press('Enter');};
  await page.waitForFunction(()=>window.startupProxy?.transport.diagnostics().retryScheduledAt);
  await go('page?n=1');
  await page.locator('#loading-overlay').filter({hasText:'Wisp relay'}).waitFor();
  await page.locator('#reload').click();
  await page.waitForFunction(()=>!document.querySelector('#loading-overlay').checkVisibility());
  await go('page?n=2');await go('page?n=3');
  acceptRelay=true;
  await page.waitForFunction(()=>window.fixtureProxy?.pages.get(window.fixtureProxy.activeId)?.title==='Fixture complete',null,{timeout:25000});
  const observed=await page.evaluate(()=>{
   const p=fixtureProxy,t=p.transport;
   return {url:p.pages.get(p.activeId).url,ready:t.diagnostics().ready,scheduled:t.diagnostics().retryScheduledAt,attempt:t.diagnostics().retryAttempt};
  });
  assert.deepEqual(observed,{url:'http://r0.void-fixture.test/page?n=3',ready:true,scheduled:null,attempt:0});
  const docs=requestLog.filter(path=>path.startsWith('/page?'));
  assert.deepEqual(docs,['/page?n=3']);
  report.startupRecovery={observed,docs};
  await page.locator('#settings-button').click();
  await page.locator('[data-section=advanced]').click();
  await page.getByRole('combobox',{name:'Connection mode',exact:true}).click();
  await page.getByRole('option',{name:'Manual',exact:true}).click();
  await page.waitForFunction(()=>fixtureProxy.transport.config.mode==='manual'&&!fixtureProxy.transport.recovering);
  assert.equal(await page.getByRole('button',{name:'Switch server',exact:true}).count(),0);
  const relay=await page.evaluate(()=>{
   const info=fixtureProxy.relaySnapshot();
   return info.relays.find(item=>item.enabled&&item.endpoint!==info.activeRelay);
  });
  const select=page.getByRole('combobox',{name:'Preferred Wisp server',exact:true});
  await select.click();
  await page.getByRole('option',{name:relay.endpoint}).click();
  await page.waitForFunction(endpoint=>fixtureProxy.transport.endpoint===endpoint&&!fixtureProxy.transport.recovering,relay.endpoint);
  const generation=await page.evaluate(()=>fixtureProxy.transport.generation);
  await select.click();await page.getByRole('option',{name:relay.endpoint}).click();
  assert.equal(await page.evaluate(()=>fixtureProxy.transport.generation),generation);
  report.manualPreferred={endpoint:relay.endpoint,unchangedSelectionDidNotReconnect:true};


 }
 await page.waitForFunction(()=>window.fixtureProxy||window.fixtureFatal,null,{timeout:60000});
 assert.equal(await page.evaluate(()=>window.fixtureFatal),undefined);
 const cdp=await ctx.newCDPSession(page);await cdp.send('Performance.enable');
 const perf=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
 if(!local){
  for(const [url,text] of [['https://example.com/','documentation examples'],['https://www.iana.org/help/example-domains','Example Domains']]){
   const begin=performance.now();const id='live';
   const status=await page.evaluate(async({url,id})=>{
    const t=fixtureProxy.transport,fetch=t.fetch;let status=null;
    t.fetch=async function(target,options){const response=await fetch.call(this,target,options);if(target===url&&!options?.resource)status=response.status;return response;};
    try{fixtureProxy.select(id);await fixtureProxy.navigate(id,url);return status;}finally{t.fetch=fetch;}
   },{url,id});
   let match=false,body='';
   while(performance.now()-begin<25000&&!match){
    for(const frame of page.frames().filter(f=>f.parentFrame()?.parentFrame()===page.mainFrame())){
     body=(await frame.locator('body').innerText({timeout:500}).catch(()=>''))||body;match=body.includes(text);if(match)break;
    }
    if(!match)await page.waitForTimeout(100);
   }
   report.sites.push({url,status,rendered:!!match,body:body.slice(0,120),ms:Math.round(performance.now()-begin),...await page.evaluate(id=>{const p=fixtureProxy.pages.get(id);return {error:p.errorKind,failovers:fixtureProxy.transport.failovers};},id)});
   await page.evaluate(id=>fixtureProxy.close(id),id);
  }
  assert(report.sites.every(x=>x.rendered));
 }else if(mode==='ui-scrollbars'){
  page.setDefaultTimeout(12000);
  await page.locator('#address').fill('http://r0.void-fixture.test/scrollbars');await page.locator('#address').press('Enter');
  const siteFrames=()=>page.frames().filter(f=>f.parentFrame()?.parentFrame()===page.mainFrame());
  let frame;
  await page.waitForFunction(()=>fixtureProxy.pages.get(fixtureProxy.activeId)?.title==='Website scrolling fixture');
  for(const candidate of siteFrames())if(await candidate.locator('#rounded').count())frame=candidate;
  assert(frame,'An actual website document is rendered in the standalone proxy');
  await frame.waitForFunction(()=>document.documentElement.dataset.scrollReady==='true'&&['rounded','square','contained'].every(id=>document.getElementById(id).dataset.scrollReady==='true'));
  const scrollbar=(id,realm=frame)=>realm.locator(`.scrollbar-layer:has([aria-controls="${id}"][aria-orientation="vertical"])`);
  const geometry=(id,realm=frame)=>scrollbar(id,realm).evaluate(layer=>{
   const grip=layer.querySelector('[aria-orientation="vertical"]'),node=document.getElementById(grip.getAttribute('aria-controls')),bounds=layer.getBoundingClientRect();
   const rail=layer.querySelector('.scrollbar-rail'),thumb=layer.querySelector('.scrollbar-thumb');
   const css=getComputedStyle(thumb);
   return {rail:rail.getAttribute('d'),thumb:thumb.getAttribute('d'),cap:css.strokeLinecap,stroke:css.stroke,dash:css.strokeDasharray,offset:Number(node.dataset.elasticOffset),position:Number(grip.getAttribute('aria-valuenow')),layer:[bounds.x,bounds.y,bounds.width,bounds.height],radius:getComputedStyle(node).borderRadius};
  });
  const setEdge=async(id,bottom)=>frame.locator('#'+id).evaluate(async(node,end)=>{node.scrollTop=end?node.scrollHeight:0;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);},bottom);
  const mouseWheel=async(id,delta)=>{
   const {x,y,width,height}=await frame.locator('#'+id).boundingBox();
   await page.mouse.move(x+width/2,y+Math.min(height/2,70));await page.mouse.wheel(0,delta);
  };
  await mouseWheel('rounded',75);await frame.waitForFunction(()=>document.querySelector('#rounded').scrollTop>0);
  const inside=await geometry('rounded');assert.doesNotMatch(inside.thumb,/ A /);assert.equal(inside.cap,'round');
  await setEdge('rounded',false);
  const rest=await geometry('rounded');assert.equal(rest.radius,'20px');assert.equal(rest.offset,0);
  await page.screenshot({path:`${root}/${label}-website-normal.png`});
  for(const [edge,delta] of [['top',-180],['bottom',180]]){
   await setEdge('rounded',edge==='bottom');
   assert.equal((await geometry('rounded')).thumb,rest.thumb,'Reaching an edge alone does not curve');
   await mouseWheel('rounded',delta);
   await frame.waitForFunction(()=>Math.abs(Number(document.querySelector('#rounded').dataset.elasticOffset))>0,null,{timeout:3000});
   const bend=await geometry('rounded');assert.match(bend.thumb,/ A /);assert.equal(bend.rail,rest.rail);
   assert.deepEqual(bend.layer,rest.layer);assert.equal(Math.sign(bend.offset),-Math.sign(delta));
   if(edge==='top')await page.screenshot({path:`${root}/${label}-website-top.png`,animations:'allow'});
   report[edge+'Overscroll']=bend;
   await frame.waitForFunction(()=>document.querySelector('#rounded').dataset.elasticOffset==='0');
   assert.equal((await geometry('rounded')).thumb,rest.thumb);
  }
  const rootId=await frame.evaluate(()=>document.scrollingElement.id);
  const rootRest=await geometry(rootId);assert.equal(rootRest.radius,'0px');assert.doesNotMatch(rootRest.thumb,/ A /);
  await setEdge(rootId,false);await frame.locator('h1').hover();await page.mouse.wheel(0,-120);
  const waitCurve=await frame.waitForFunction(id=>document.getElementById(id).dataset.elasticOffset!=='0',rootId,{timeout:3000});await waitCurve.dispose();
  assert.match((await geometry(rootId)).thumb,/ A /);
  await page.mouse.wheel(0,200);
  await frame.waitForFunction(()=>document.scrollingElement.scrollTop>40);
  await frame.waitForFunction(id=>document.getElementById(id).dataset.elasticOffset==='0',rootId);
  const capture=(surface,id,realm,labelSuffix)=>captureScrollbarSequence({page,surface,geometry:()=>geometry(id,realm),prefix:`${root}/${label}-${labelSuffix}`});
  const websiteStates=await capture(frame.locator('#'+rootId),rootId,frame,'website');
  await frame.evaluate(()=>document.scrollingElement.style.borderRadius='24px');
  await setEdge(rootId,false);await frame.locator('h1').hover();await page.mouse.wheel(0,-140);
  await frame.waitForFunction(()=>Number(document.scrollingElement.dataset.elasticOffset)>0);
  assert.match((await geometry(rootId)).thumb,/ A 17 17 /);
  await frame.evaluate(()=>document.scrollingElement.style.removeProperty('border-radius'));
  await frame.waitForFunction(()=>document.scrollingElement.dataset.elasticOffset==='0');
  const squareFrame=await frame.locator('#nested-website').getAttribute('src');
  assert.match(squareFrame,/^data:text\/html/);
  await setEdge(rootId,false);
  await setEdge('square',false);await mouseWheel('square',-120);
  await frame.waitForFunction(()=>Number(document.querySelector('#square').dataset.elasticOffset)>0);
  assert.doesNotMatch((await geometry('square')).thumb,/ A /);
  await setEdge('contained',false);await mouseWheel('contained',-120);assert.equal((await geometry('contained')).offset,0);
  assert.equal(await scrollbar('native').count(),0);
  await frame.evaluate(()=>{
   const dynamic=document.querySelector('#rounded').cloneNode(true);dynamic.id='dynamic';document.querySelector('main').append(dynamic);
   document.querySelector('#site-dialog').showModal();
  });
  await frame.waitForFunction(()=>document.querySelector('#site-dialog').dataset.scrollReady==='true');
  await frame.evaluate(()=>document.querySelector('#site-dialog').close());
  await frame.waitForFunction(()=>document.querySelector('#dynamic').dataset.scrollReady==='true');
  await frame.locator('#dynamic').evaluate(n=>n.remove());
  await scrollbar('dynamic').waitFor({state:'detached'});
  const tab=await page.evaluate(()=>fixtureProxy.activeId);
  await page.locator('#settings-button').click();await page.locator('[data-section=appearance]').click();
  const settings=page.locator('.settings-panel');
  await page.waitForFunction(()=>document.querySelector('.settings-panel')?.dataset.scrollReady==='true');
  const settingsId=await settings.getAttribute('id');
  const settingsStates=await capture(settings,settingsId,page,'settings');
  for(const [key,website] of Object.entries(websiteStates)){
   const arcs=path=>path.match(/ A [\d.]+ [\d.]+ /g);
   assert.deepEqual(arcs(website.thumb),arcs(settingsStates[key].thumb),key);
  }
  await page.getByRole('button',{name:'Paper',exact:true}).click();
  await page.getByRole('button',{name:'Blue accent',exact:true}).click();
  await page.locator('[data-slider=radius]').press('End');
  await page.locator('[data-slider=elasticity]').press('End');
  await page.locator('[data-slider=bouncebackStrength]').press('Home');
  await page.locator(`[data-select-tab="${tab}"]`).click();
  await setEdge(rootId,false);await frame.locator('h1').hover();
  for(let i=0;i<8;i++)await page.mouse.wheel(0,-120);
  await frame.waitForFunction(()=>Number(document.scrollingElement.dataset.elasticOffset)>24);
  const changed=await geometry(rootId);assert.match(changed.thumb,/ A 33 33 /);assert.notEqual(changed.stroke,rootRest.stroke);
  await page.screenshot({path:`${root}/${label}-website-paper-accent.png`});
  await page.locator('#settings-button').click();await page.locator('[data-section=appearance]').click();
  await page.getByRole('checkbox',{name:'Elastic Scrolling',exact:true}).uncheck();
  await page.locator(`[data-select-tab="${tab}"]`).click();
  await setEdge(rootId,false);await frame.locator('h1').hover();await page.mouse.wheel(0,-120);
  await frame.waitForFunction(()=>document.documentElement.dataset.voidNativeElastic==='off');
  const disabledElastic=await geometry(rootId);assert.equal(disabledElastic.offset,0);assert.doesNotMatch(disabledElastic.thumb,/ A /);
  await page.locator('#settings-button').click();await page.locator('[data-section=appearance]').click();
  await page.getByRole('checkbox',{name:'Website Scrollbars',exact:true}).uncheck();
  await page.locator(`[data-select-tab="${tab}"]`).click();
  await frame.waitForFunction(()=>!document.documentElement.hasAttribute('data-void-page-scrollbars'));
  assert.equal(await frame.locator('.scrollbar-layer').count(),0);
  report.websiteScrollChecks={root:rootRest,straight:rest,authoredStyles:true,normalWheel:true,modal:true,dynamic:true,nestedDocumentRendered:true,rapidReversal:true,disabledElastic:true,disabled:true,changed,websiteStates,settingsStates};
 }else if(mode==='ui-monitor'){
  latency=350;
  await page.locator('#address').fill('http://r0.void-fixture.test/page?n=7');await page.locator('#address').press('Enter');
  await page.locator('#request-activity').click();
  const popup=page.getByRole('dialog',{name:'Request Activity'}),body=popup.locator('.request-monitor-content');
  const dimensions=()=>popup.evaluate(n=>({width:n.offsetWidth,height:n.offsetHeight,headerOffset:n.firstElementChild.offsetTop}));
  const initial=await dimensions();
  await page.screenshot({path:`${root}/${label}-requests-loading.png`});
  await popup.locator('.request-responses li').first().waitFor();
  const loaded=await dimensions();
  const scroll=await body.evaluate(n=>{n.scrollTop=200;return n.scrollTop;});
  assert(scroll>0);assert.deepEqual(initial,loaded);assert.deepEqual(await dimensions(),loaded);
  await page.screenshot({path:`${root}/${label}-requests-loaded.png`});
  report.monitor={initial,loaded,scroll};
 }else if(mode==='stage7-startup'){
  assert(report.startupRecovery);
 }else if(mode==='popup-load'){
  latency=45;
  const url='http://r0.void-fixture.test/page?n=0';
  await page.locator('#address').fill(url);await page.locator('#address').press('Enter');
  await page.waitForFunction(()=>fixtureProxy.pages.get(fixtureProxy.activeId)?.title==='Fixture complete');
  const heap=async()=>{await cdp.send('HeapProfiler.collectGarbage');return {heap:(await perf()).JSHeapUsedSize,...await cdp.send('Memory.getDOMCounters')};};
  report.idle=[];
  await page.waitForTimeout(400);
  for(let i=0;i<3;i++){
   const before=await perf();await page.waitForTimeout(1000);const after=await perf();
   report.idle.push({taskMs:(after.TaskDuration-before.TaskDuration)*1000,scriptMs:(after.ScriptDuration-before.ScriptDuration)*1000});
  }
  for(const tabs of [1,5])for(let trial=0;trial<3;trial++){
   await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
   const startMemory=await heap();
   const result=await page.evaluate(async({tabs,trial,url})=>{
    const p=fixtureProxy,id=p.activeId,ids=[id,...Array.from({length:tabs-1},(_,i)=>'load-'+i)];
    const panel=['#metrics-button','#quick-settings-button','#request-activity'][trial];
    const post=p.post;let cookies=0;
    p.post=function(c,data){if(data.type==='cookies')cookies++;return post.call(this,c,data);};
    const frames=[],raf=()=>new Promise(r=>requestAnimationFrame(r));
    try{
     const jobs=ids.map((tab,i)=>p.navigate(tab,i<2?url:'http://r'+i+'.void-fixture.test/page?n='+i));
     await raf();const start=performance.now(),activeAtOpen=p.transport.active;
     document.querySelector(panel).click();await raf();const firstFrame=performance.now()-start;
     let prev=performance.now();
     while(performance.now()-start<380){await raf();const now=performance.now();frames.push(now-prev);prev=now;}
     if(trial===0)document.querySelector('dialog:modal').close();else document.querySelector(panel).click();
     await Promise.all(jobs);
     while(ids.some(k=>p.pages.get(k)?.title!=='Fixture complete')||p.transport.active||p.transport.queue.length){
      if(performance.now()-start>30000)throw Error('Popup load timed out');
      await new Promise(r=>setTimeout(r,20));
     }
     return {firstFrame,frames,activeAtOpen,cookies,totalMs:performance.now()-start};
    }finally{p.post=post;}
   },{tabs,trial,url});
   assert(result.activeAtOpen>0);
   const loaded=await heap();
   if(tabs===5&&trial===2){
    const frames=page.frames().filter(f=>f.parentFrame()?.parentFrame()===page.mainFrame());
    const same=[],other=[];
    for(const f of frames){
     // Read the public fixture response URL inside its opaque document.
     const origin=await f.evaluate(async()=>{const r=await fetch('/api');return new URL(r.url).hostname;});
     (origin==='r0.void-fixture.test'?same:other).push(f);
    }
    assert(same.length>=2&&other.length>=1);
    await same[0].evaluate(()=>document.cookie='perfshare=1; Path=/');
    await same[1].waitForFunction(()=>document.cookie.includes('perfshare=1'),null,{polling:50,timeout:5000}).catch(e=>{throw Error('Cookie receive failed: '+e.message);});
    assert.equal(await other[0].evaluate(()=>document.cookie.includes('perfshare=')),false);
    await same[0].evaluate(()=>document.cookie='rejected=1; Domain=foreign.test; Path=/');
    await same[0].waitForFunction(()=>!document.cookie.includes('rejected='),null,{polling:50,timeout:5000}).catch(e=>{throw Error('Cookie reconcile failed: '+e.message);});
    await same[0].evaluate(()=>document.cookie='perfshare=; Max-Age=0; Path=/');
    await same[1].waitForFunction(()=>!document.cookie.includes('perfshare='),null,{polling:50,timeout:5000}).catch(e=>{throw Error('Cookie delete failed: '+e.message);});
    report.cookieChecks='same-origin update, isolation, rejected write and deletion passed';
   }
   await page.evaluate(()=>{for(const id of [...fixtureProxy.pages.keys()])if(id.startsWith('load-'))fixtureProxy.close(id);});
   await page.waitForTimeout(350);
   report.runs.push({tabs,trial,...result,startMemory,loaded,afterClose:await heap()});
  }
 }else if(mode==='lifecycle'){
  const url='http://r0.void-fixture.test/page?n=7';
  const go=async()=>{
   await page.locator('#address').fill(url);await page.locator('#address').press('Enter');
   await page.waitForFunction(()=>[...fixtureProxy.pages.values()].some(p=>p.title==='Fixture complete')&&!fixtureProxy.transport.active);
  };
  let start=performance.now();await go();
  const frame=page.frames().find(f=>f.parentFrame()?.parentFrame()===page.mainFrame());
  report.cold={ms:performance.now()-start,requests,frame:await frame.evaluate(()=>{
   const n=performance.getEntriesByType('navigation')[0];return {domContentLoadedMs:n.domContentLoadedEventEnd,loadMs:n.loadEventEnd,fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime};
  })};
  report.requests=await frame.evaluate(async()=>{
   const source='http://r0.void-fixture.test';
   const post=await (await fetch(source+'/redirect',{method:'POST',body:'fixture content'})).json();
   const range=await fetch(source+'/range',{headers:{Range:'bytes=2-4'}});
   const xhr=await new Promise((resolve,reject)=>{const x=new XMLHttpRequest();x.open('GET',source+'/api');x.onload=()=>resolve(x.responseText);x.onerror=reject;x.send();});
   const controller=new AbortController(),pending=fetch(source+'/late',{signal:controller.signal}).then(()=>'unexpected',e=>e.name);controller.abort();
   return {post,status:range.status,part:await range.text(),xhr,abort:await pending,chunked:await(await fetch(source+'/chunks')).text(),httpOnlyHidden:!document.cookie.includes('probe=')};
  });
  assert.deepEqual(report.requests,{post:{method:'POST',body:'fixture content',cookie:'probe=kept'},status:206,part:'cde',xhr:'{}',abort:'AbortError',chunked:'firstsecond',httpOnlyHidden:true});
  const before=requests;start=performance.now();
  await page.evaluate(async()=>{const p=fixtureProxy,id=p.activeId;await p.navigate(id,p.pages.get(id).url,{},'replace');});
  await page.waitForFunction(()=>fixtureProxy.pages.get(fixtureProxy.activeId).title==='Fixture complete'&&!fixtureProxy.transport.active);
  report.repeat={ms:performance.now()-start,requests:requests-before};
  const initial=requests;
  await page.evaluate(async()=>{const p=fixtureProxy,c=p.pages.get(p.activeId).context;const asset='http://r0.void-fixture.test/cache-proof';
   const a=await p.renderer.resource(asset,c),b=await p.renderer.resource(asset,c);if(a.url!==b.url)throw Error('Asset mismatch');});
  report.sameDocumentDownloads=requests-initial;assert.equal(report.sameDocumentDownloads,1);
  latency=100;
  await page.evaluate(()=>{window.disrupted=fixtureProxy.transport.fetch('http://r0.void-fixture.test/api?interrupt').then(r=>r.status,e=>e.kind);});
  await page.waitForFunction(()=>fixtureProxy.transport.active>0);
  for(const socket of connections)socket.destroy();
  report.interrupted=await page.evaluate(()=>window.disrupted);
  await page.waitForFunction(()=>fixtureProxy.transport.state==='CONNECTED'&&!fixtureProxy.transport.recovering,null,{timeout:50000});
  report.afterInterrupt=await page.evaluate(async()=>{const t=fixtureProxy.transport,r=await t.fetch('http://r0.void-fixture.test/api?after');return {status:r.status,failovers:t.failovers,recoveries:t.recoveryAttempts,leases:t.leases.size};});
  assert.equal(report.afterInterrupt.status,200);assert(report.afterInterrupt.recoveries>0);
  await ctx.setOffline(true);await page.waitForFunction(()=>fixtureProxy.transport.state==='DISCONNECTED');
  await ctx.setOffline(false);await page.waitForFunction(()=>fixtureProxy.transport.state==='CONNECTED',null,{timeout:50000});
  report.afterOffline=await page.evaluate(async()=>(await fixtureProxy.transport.fetch('http://r0.void-fixture.test/api?online')).status);assert.equal(report.afterOffline,200);
  if(await page.evaluate(()=>!!fixtureProxy.configureScheduling)){
   await page.locator('#settings-button').click();await page.locator('[data-section=advanced]').click();await page.getByText('Request scheduling',{exact:true}).filter({visible:true}).click();
   for(const [label,value] of [['Concurrency mode','Fixed'],['Maximum simultaneous requests','16']]){
    await page.getByRole('combobox',{name:label,exact:true}).click();await page.getByRole('option',{name:value,exact:true}).click();
   }
   await page.waitForFunction(()=>fixtureProxy.transport.queue.limit===16&&!fixtureProxy.transport.queue.config.adaptive);
   await page.locator('#request-activity').click();await page.locator('#request-monitor [data-request-scheduler] summary').click();
   await page.waitForFunction(()=>document.querySelector('[data-scheduler-summary]').textContent.includes('16 slots'));
   report.monitor=await page.locator('[data-scheduler-summary]').innerText();
   await page.reload();await page.waitForFunction(()=>window.fixtureProxy);
   report.persisted=await page.evaluate(()=>fixtureProxy.transport.queue.config);assert.deepEqual(report.persisted,{maximum:16,adaptive:false});
  }
 }else{
  const sys=mode==='process'?await browser.newBrowserCDPSession():null;
  const processInfo=async()=>(await sys.send('SystemInfo.getProcessInfo')).processInfo;
  const matrix=mode==='process'?[[5,'default',1]]:mode==='relay-delay'?[[5,'delayed relay',1]]:mode==='pool'?[12,16,20,32].flatMap(n=>[1,2,5].map(tabs=>[tabs,'pool'+n,1])):mode==='profiles'?['images','scripts','apis','modules'].map(name=>[5,name,1]):mode==='calibrate'?[8,12,16,24,32].flatMap(n=>[[1,n,1],[2,n,1]]):mode==='short'?[[1,'default',1],[2,'default',1]]:mode==='smoke'?[[2,'default',1]]:[[1,'default',1],[2,'default',1],[5,'default',1],[10,'default',1],[5,'switch',1],[5,'slow',1],[5,'default',4],...(label.includes('baseline')?[]:[8,16,24,32,48,64].map(n=>[5,n,1]))];
  for(const [tabs,config,cpu] of matrix){
   relayDelay=mode==='relay-delay'?35:0;profile=mode==='profiles'?config:'mixed';latency=config==='slow'?65:12;await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpu});
   for(let trial=0;trial<(mode==='smoke'?1:mode==='short'?7:3);trial++){
    const markers=[];const onConsole=m=>{if(m.text().startsWith('void-fixture-script-ms '))markers.push(Number(m.text().split(' ').at(-1)));};
    if(sys)page.on('console',onConsole);
    const before=await perf(),processes=sys?await processInfo():[];
    let peakRssKiB=0;
    const sampleRss=()=>{
     const output=execFileSync('ps',['-o','rss=','-p',processes.map(p=>p.id).join(',')],{encoding:'utf8'});
     peakRssKiB=Math.max(peakRssKiB,output.trim().split(/\s+/).reduce((sum,n)=>sum+Number(n),0));
    };
    const rssTimer=sys?setInterval(sampleRss,100):null;if(rssTimer)rssTimer.unref();
    const result=await page.evaluate(async({tabs,config})=>{
     const p=fixtureProxy,t=p.transport;
     if(t.configureScheduling)t.configureScheduling(typeof config==='number'?{adaptive:false,maximum:config}:{adaptive:true,maximum:32});
     if(typeof config==='string'&&config.startsWith('pool')){
      const links=Number(config.slice(4));t.configureScheduling({adaptive:false,maximum:24});t.curl.set_connections(links,Math.min(links,24),6);
     }
     const longTasks=[],obs=new PerformanceObserver(list=>longTasks.push(...list.getEntries().map(e=>e.duration)));obs.observe({type:'longtask'});
     const start=performance.now(),wait=[],headers=[],done={},visible={},loaded={},ids=Array.from({length:tabs},(_,i)=>'trial-'+i);
     let bytes=0,peak=0;const failures=t.resourceFailures;
     const orig=t.request;t.request=async function(url,opts){
      peak=Math.max(peak,t.active);const r=await orig.call(this,url,opts);wait.push(r.timings.queuedMs);headers.push(r.timings.headersMs);bytes+=r.bytes.byteLength;return r;
     };
     let selected=ids.at(-1);p.select(selected);
     const observe=({detail:d})=>{if(d.type!=='state'||!ids.includes(d.id))return;
      if(d.error)throw Error(d.error);
      if(d.title==='Fixture complete')done[d.id]??=performance.now()-start;
      const tab=p.pages.get(d.id);
      if(tab.firstDocumentMs!=null)visible[d.id]??=tab.firstDocumentMs;
      if(tab.loadTime!=null)loaded[d.id]??=tab.loadTime;
     };p.addEventListener('message',observe);
     try{
      const jobs=ids.map((id,i)=>p.navigate(id,'http://r'+i+'.void-fixture.test/page?n='+i));
      if(config==='switch'){for(const id of [ids[0],ids[2],ids[1]]){await new Promise(r=>setTimeout(r,20));p.select(id);selected=id;}}
      await Promise.all(jobs);
      while(Object.keys(done).length!==tabs||t.active||t.queue.length){
       if(performance.now()-start>30000)throw Error('Fixture completion timeout '+JSON.stringify(ids.map(id=>{const a=p.pages.get(id);return [a.title,a.error,a.scriptDiagnostics?.slice(0,2)];})));
       await new Promise(r=>setTimeout(r,10));
      }
      const totalMs=performance.now()-start,quant=(arr,q)=>arr.slice().sort((a,b)=>a-b)[Math.ceil(q*arr.length)-1]||0;
      return {rewriteMs:p.pages.get(selected)?.context?.rewriteMs,jsRewriteMs:p.pages.get(selected)?.context?.jsMs||0,activeMs:done[selected],backgroundMs:Math.max(0,...Object.entries(done).filter(([id])=>id!==selected).map(([,v])=>v)),firstDocumentMs:visible[selected],loadMs:loaded[selected],totalMs,medianWait:quant(wait,.5),p95Wait:quant(wait,.95),medianHeadersMs:quant(headers,.5),bytesPerSecond:bytes*1000/totalMs,requests:wait.length,peak,failures:t.resourceFailures-failures,longTaskMs:longTasks.reduce((a,b)=>a+b,0),failovers:t.failovers};
     }finally{obs.disconnect();t.request=orig;p.removeEventListener('message',observe);ids.forEach(id=>p.close(id));}
    },{tabs,config});
    clearInterval(rssTimer);page.off('console',onConsole);
    let processCpuMs;
    if(sys){
     sampleRss();const prior=new Map(processes.map(p=>[p.id,p.cpuTime]));
     processCpuMs=(await processInfo()).reduce((sum,p)=>sum+(p.cpuTime-(prior.get(p.id)??0))*1000,0);
    }
    const after=await perf();report.runs.push({tabs,config,cpu,trial,...result,lastScriptInFrameMs:sys?markers:undefined,processCpuMs,peakRssKiB:sys?peakRssKiB:undefined,rendererTaskMs:(after.TaskDuration-before.TaskDuration)*1000,heapAtEnd:after.JSHeapUsedSize});
    console.log(label,tabs,config,cpu,trial,Math.round(result.activeMs),result.failures);
    assert.equal(result.failures,0);
   }
  }
  report.large=await page.evaluate(async()=>{const r=await fixtureProxy.transport.fetch('http://r0.void-fixture.test/large');return {bytes:r.bytes.byteLength,ms:r.timings.totalMs};});assert.equal(report.large.bytes,large.length);
 }
}catch(error){report.error=error.message;console.error(report.error);process.exitCode=1;}
finally{for(const socket of connections)socket.destroy();await browser?.close();for(const s of servers){s.closeAllConnections();s.close();}await writeFile(root+'/'+label+'-'+mode+'.json',JSON.stringify(report,null,2)+'\n');}

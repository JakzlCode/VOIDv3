// Real browser controls on offline, deterministic documents. No remote pages or personal profiles.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath(),timeout:12000});
const bundle=await build({stdin:{contents:"export {initializeScrolling} from './public/scrolling.js';export {createPageScrolling} from './public/page-scrolling.js';",resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'VoidScroll',write:false});
const current={js:bundle.outputFiles[0].text,css:await readFile('public/scrolling.css','utf8')};
const siteCSS=await readFile('public/page-scrolling.css','utf8');
const baseline=process.env.VOID_SCROLL_BASELINE;
const baselineLabel=process.env.VOID_SCROLL_BASELINE_LABEL||'stage6-2',currentLabel=process.env.VOID_SCROLL_CURRENT_LABEL||'native';
const log={browser:browser.version(),scenarios:[],samples:[]};
const context=await browser.newContext({offline:true,viewport:{width:1024,height:700}});
const params={customScrollbars:true,motion:true,animationSpeed:90,radius:12,elasticScrolling:true,elasticity:100,bouncebackStrength:120};
const boxStyles='width:360px;height:220px;overflow:auto;border-radius:20px;position:relative;background:#211b32';
async function fixture(code,html,mode='ui'){
 const page=await context.newPage();
 page.setDefaultTimeout(4500);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<!doctype html><style>:root{--faint:#aaa;--border:#777;--accent-ink:#bbb;--hover-time:140ms;--ease:ease;--muted:#999}body{margin:20px;color:white}section{'+boxStyles+'}.spacer{height:1600px}</style>'+html);
 if(mode==='ui')await page.addStyleTag({content:code.css});
 await page.evaluate(()=>{
  window.work={raf:0,rafMs:0,wheel:0,wheelMs:0,scroll:0,scrollMs:0};
  const raf=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=fn=>raf(t=>{work.raf++;const start=performance.now();try{return fn(t);}finally{work.rafMs+=performance.now()-start;}});
  const add=EventTarget.prototype.addEventListener,remove=EventTarget.prototype.removeEventListener,aliases=new WeakMap();
  EventTarget.prototype.addEventListener=function(type,fn,...opts){
   if(['scroll','wheel'].includes(type)&&typeof fn==='function'){
    let byType=aliases.get(fn);if(!byType){byType=new Map();aliases.set(fn,byType);}
    const listener=fn;
    if(!byType.has(type))byType.set(type,function(e){work[type]++;const t=performance.now();try{return listener.call(this,e);}finally{work[type+'Ms']+=performance.now()-t;}});
    fn=byType.get(type);
   }
   return add.call(this,type,fn,...opts);
  };
  EventTarget.prototype.removeEventListener=function(type,fn,...opts){return remove.call(this,type,aliases.get(fn)?.get(type)||fn,...opts);};
 });
 await page.addScriptTag({content:code.js});
 if(mode==='ui')await page.evaluate(look=>{window.manager=VoidScroll.initializeScrolling(()=>look);},params);
 else await page.evaluate(css=>{window.manager=VoidScroll.createPageScrolling({enabled:true,radius:10,accent:'#9955ff'},{css});},siteCSS);
 await page.waitForFunction(()=>document.querySelector('#panel')?.dataset.scrollReady==='true');
 return {page,errors};
}
const section='<section id="panel" class="settings-panel" tabindex="0"><div class="spacer">Panel</div></section>';
async function railPoint(page,ratio){
 return page.locator('[data-scroll-owner="panel"] .scrollbar-hit').first().evaluate((path,r)=>{
  const p=path.getPointAtLength(path.getTotalLength()*r).matrixTransform(path.getScreenCTM());return {x:p.x,y:p.y};
 },ratio);
}
const offset=page=>page.locator('#panel').evaluate(el=>el.scrollTop);
const waitOffset=(page,min,max)=>page.waitForFunction(([a,b])=>panel.scrollTop>=a&&panel.scrollTop<=b,[min,max]);
function record(label){log.scenarios.push(label);console.log('PASS',label);}
async function nativeControls(){
 const {page,errors}=await fixture(current,section);
 try{
  const thumb=page.locator('[data-scroll-owner="panel"] .scrollbar-hit').first();
  const start=await railPoint(page,.10),end=await railPoint(page,.78);
  await page.mouse.move(start.x,start.y);await page.mouse.wheel(0,132);await waitOffset(page,132,132);
  await page.waitForFunction(()=>document.querySelector('[data-scroll-owner="panel"] [role=scrollbar]').getAttribute('aria-valuenow')==='132');
  record('Single wheel movement directly over SVG thumb reaches native panel and updates thumb');
  await thumb.focus();await page.keyboard.press('Home');await waitOffset(page,0,0);
  await page.mouse.click(end.x,end.y);await waitOffset(page,800,1380);
  await page.mouse.move(end.x,end.y);await page.mouse.down();await page.mouse.move(start.x,start.y,{steps:6});await page.mouse.up();await waitOffset(page,0,190);
  await thumb.focus();await page.keyboard.press('End');await waitOffset(page,1380,1380);
  await page.mouse.move(100,100);await page.mouse.wheel(0,140);await page.mouse.wheel(0,-150);await waitOffset(page,1230,1230);
  await page.keyboard.press('Home');await waitOffset(page,0,0);await page.mouse.wheel(0,-80);await page.mouse.wheel(0,130);await waitOffset(page,130,130);
  record('Track clicks, captured thumb drags, keyboard and immediate wheel reversals at both boundaries');
  await page.locator('#panel').evaluate(el=>{el.hidden=true;});await page.waitForFunction(()=>document.querySelector('[data-scroll-owner="panel"]').hidden);
  await page.locator('#panel').evaluate(el=>{el.hidden=false;});await page.waitForFunction(()=>!document.querySelector('[data-scroll-owner="panel"]').hidden);
  assert.equal(await offset(page),130);record('Hiding and restoring a panel preserves its native position');
  const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true});
  const touch=async(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
  await touch('touchStart',130,180);for(let y=175;y>=80;y-=10)await touch('touchMove',130,y);await touch('touchEnd');await waitOffset(page,150,1380);
  await page.waitForTimeout(750);await page.locator('#panel').evaluate(el=>{el.scrollTop=0;});await waitOffset(page,0,0);
  await touch('touchStart',start.x,start.y);for(let i=1;i<=6;i++)await touch('touchMove',start.x+(end.x-start.x)*i/6,start.y+(end.y-start.y)*i/6);await touch('touchEnd');await waitOffset(page,700,1380);
  record('Browser-emulated native touch pan and direct touch drag on the scrollbar');
  await page.evaluate(()=>manager.destroy());assert.equal(await page.locator('.scrollbar-layer').count(),0);assert.deepEqual(errors,[]);
 }catch(error){
  console.error('Panel on failure',errors,await page.evaluate(()=>{
   const area=manager.areas.get(panel),item=area?.axes.y;
   return {offset:panel.scrollTop,extent:item?.extent,ready:panel.dataset.scrollReady,displayed:area?.displayed,failed:area?.failureReason,value:item?.hit.getAttribute('aria-valuenow'),work};
  }));throw error;
 }finally{await page.close();}
}
async function nested(){
 const inner='<div id="inner" data-scroll-area style="height:94px;overflow:auto;overscroll-behavior-y:contain"><div style="height:500px">Inner</div></div>';
 for(const mode of ['ui','site']){
  const {page,errors}=await fixture(current,'<section id="panel" class="settings-panel">'+inner+'<div class="spacer"></div></section>',mode);
  try{
   await page.waitForFunction(()=>inner.dataset.scrollReady==='true');
   await page.mouse.move(70,60);await page.mouse.wheel(0,200);await page.waitForFunction(()=>inner.scrollTop===200);assert.equal(await offset(page),0);
   await page.mouse.wheel(0,700);await page.waitForFunction(()=>inner.scrollTop===406);await page.mouse.wheel(0,100);await page.waitForTimeout(80);assert.equal(await offset(page),0);
   await page.locator('#inner').evaluate(el=>{el.style.overscrollBehaviorY='auto';});await page.waitForTimeout(150);
   await page.mouse.move(72,62);await page.mouse.wheel(0,150);await waitOffset(page,1,200);
   await page.locator('#inner').evaluate(el=>el.remove());await page.waitForFunction(()=>!document.querySelector('[data-scroll-owner="inner"]'));
   await page.evaluate(()=>manager.destroy());assert.equal(await page.locator('.scrollbar-layer').count(),0);assert.deepEqual(errors,[]);
   record(mode+' nested scrollbar, local containment, native chaining and teardown');
  }finally{await page.close();}
 }
}
async function surfaces(){
 const {page,errors}=await fixture(current,section);
 try{
  for(const className of ['tab-strip','bookmarks-bar','home-bookmarks','settings-search-results','dropdown-menu','context-menu','quick-settings','newtab-page','error-page']){
   await page.evaluate(className=>{const s=document.createElement('section');s.id='secondary';s.className=className;
    s.style.cssText='position:fixed;left:460px;top:20px';s.innerHTML='<div class="spacer">Content</div>';document.body.append(s);},className);
   await page.waitForFunction(()=>secondary.dataset.scrollReady==='true');
   await page.mouse.move(540,70);await page.mouse.wheel(0,120);await page.waitForFunction(()=>secondary.scrollTop===120);
   await page.locator('#secondary').evaluate(el=>el.remove());await page.waitForFunction(()=>!document.querySelector('[data-scroll-owner="secondary"]'));
  }
  record('Wheel input and overlay cleanup in sidebar, bookmarks, menus, search results and internal-page layouts');
  await page.evaluate(()=>{const d=document.createElement('dialog');d.id='metrics';d.className='metrics-dialog';d.style.cssText='height:200px;width:360px;overflow:auto';d.innerHTML='<div class="logs-content" id="logs" data-scroll-area style="max-height:100px;overflow:auto"><div class="spacer"></div></div><div class="spacer"></div>';document.body.append(d);d.showModal();});
  await page.waitForFunction(()=>metrics.dataset.scrollReady==='true'&&logs.dataset.scrollReady==='true');
  await page.locator('#logs').hover();await page.mouse.wheel(0,120);await page.waitForFunction(()=>logs.scrollTop===120);
  assert.equal(await page.locator('#metrics').evaluate(d=>getComputedStyle(d).overscrollBehaviorY),'contain');
  await page.locator('#metrics').evaluate(el=>{el.close();el.remove();});await page.waitForFunction(()=>!document.querySelector('[data-scroll-owner="logs"]'));
  record('Modal content stays scrollable, nested logs move independently, dialog cleanup removes both overlays');
  await page.locator('#panel').evaluate(el=>{el.style.direction='rtl';el.style.overflowY='hidden';el.firstChild.style.cssText='width:1800px;height:80px';});
  const horizontal=page.locator('[data-scroll-owner="panel"] [aria-orientation="horizontal"]');
  await page.waitForFunction(()=>panel.dataset.scrollX==='true');
  await horizontal.focus();await page.keyboard.press('Home');await page.waitForFunction(()=>panel.scrollLeft===panel.clientWidth-panel.scrollWidth);
  await page.keyboard.press('End');await page.waitForFunction(()=>panel.scrollLeft===0);record('Keyboard control of a horizontal, right-to-left rail');
  assert.deepEqual(errors,[]);
 }finally{await page.close();}
}
async function performanceSample(label,code){
 const {page,errors}=await fixture(code,section);const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
 const tasks=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
 const heap=async()=>{await cdp.send('HeapProfiler.collectGarbage');return (await cdp.send('Runtime.getHeapUsage')).usedSize;};
 const dom=async()=>(await cdp.send('Memory.getDOMCounters')).nodes;
 try{
  await page.waitForTimeout(450);const initialHeap=await heap();const initialDOM=await dom();
  await page.mouse.move(110,90);await page.evaluate(()=>{for(const k in work)work[k]=0;});
  const before=await tasks();const latencyStart=await page.evaluate(()=>performance.now());
  await page.mouse.wheel(0,92);await waitOffset(page,92,92);
  const delivery=await page.evaluate(start=>performance.now()-start,latencyStart);
  for(let repeat=0;repeat<2;repeat++){
   for(const dy of [-140,-75,-75,-75,135,640,660,150,75,75,-135,-660,-660])await page.mouse.wheel(0,dy);
   await page.waitForTimeout(400);
  }
  const after=await tasks();const work=await page.evaluate(()=>({...window.work}));
  await page.waitForTimeout(350);const idle0=await tasks();const idleFrames=await page.evaluate(()=>window.work.raf);await page.waitForTimeout(500);
  const idle1=await tasks();const framesAfter=await page.evaluate(()=>window.work.raf);
  await page.evaluate(()=>{manager.destroy();window.manager=null;});await page.waitForTimeout(75);
  const finalHeap=await heap();const finalDOM=await dom();
  assert.deepEqual(errors,[]);assert.equal(await page.locator('.scrollbar-layer').count(),0);
  return {label,...work,taskMs:(after.TaskDuration-before.TaskDuration)*1000,idleTaskMs:(idle1.TaskDuration-idle0.TaskDuration)*1000,idleFrames:framesAfter-idleFrames,deliveryMs:delivery,heapBefore:initialHeap,heapAfter:finalHeap,nodesBefore:initialDOM,nodesAfter:finalDOM};
 }finally{await page.close();}
}
try{
 await nativeControls();await nested();await surfaces();
 if(baseline){
  const old={js:await readFile(baseline+'.js','utf8'),css:await readFile(baseline+'.css','utf8')};
  for(let i=0;i<3;i++)for(const [label,code] of (i===1?[[currentLabel,current],[baselineLabel,old]]:[[baselineLabel,old],[currentLabel,current]]))log.samples.push(await performanceSample(label,code));
 }
 console.log(JSON.stringify(log));
 if(process.env.VOID_SCROLL_REPORT)await writeFile(process.env.VOID_SCROLL_REPORT,JSON.stringify(log,null,2)+'\n');
}finally{await browser.close();}

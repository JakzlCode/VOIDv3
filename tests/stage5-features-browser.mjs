import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {fixture} from './stage1a-fixture.mjs';

const [file,output]=process.argv.slice(2),url=pathToFileURL(file).href;
const server=await fixture();
const browser=await chromium.launch({executablePath:browserPath(),chromiumSandbox:true});
const report={browser:browser.version(),scale:[],drops:[],errors:[]};
const context=await browser.newContext({viewport:{width:1320,height:850}});
await context.route('**/*',route=>{
 const address=route.request().url();
 if(address.startsWith('http://127.0.0.1:')||address.startsWith('file:'))return route.continue();
 if(address==='https://github.com/jakzlcode/voidv3')return route.fulfill({body:'Repository fixture'});
 return route.abort();
});
await context.routeWebSocket('**/*',socket=>socket.close());
await context.addInitScript(endpoint=>{
 if(window!==top||location.protocol!=='file:'||localStorage.getItem('void-iii:settings'))return;
 localStorage.setItem('void-iii:settings',JSON.stringify({
  version:5,autoUpdates:false,scrollingWarningDismissed:true,transport:{mode:'bare',endpoint},
  appearance:{holidayMode:true,holidayIntensity:45,pressFeedback:'scale',animationSpeed:100},
 }));
 localStorage.setItem('void-iii:bookmarks',JSON.stringify([
  {id:'stage5a',url:'https://example.test/page',title:'Fixture bookmark',autoIcon:false},
  {id:'stage5b',url:'https://example.test/links',title:'Second fixture',autoIcon:false},
 ]));
},server.endpoint);
const page=await context.newPage();
page.setDefaultTimeout(9000);
page.on('pageerror',event=>report.errors.push(event.message));
const at=selector=>page.locator(selector).first();
const click=selector=>at(selector).click();
const advance=async query=>{
 await page.goto(url+query);
 await page.waitForFunction(()=>window.__VOID_APP_INITIALIZED__);
};
const settings=async section=>{
 await click('#settings-button');
 await click(`[data-section="${section}"]`);
};
const shot=(label,target)=>target.screenshot({path:output.replace('.json',`-${label}.png`)});
const closeEnough=(a,b,t=.12)=>assert(Math.abs(a-b)<=t,`Expected ${a} and ${b} within ${t}`);
async function geometry(target){
 return target.evaluate(node=>{
  const r=node.getBoundingClientRect(),css=getComputedStyle(node);
  return {x:r.x,y:r.y,w:r.width,h:r.height,scale:css.scale,origin:css.transformOrigin,box:css.transformBox,
   offsetWidth:node.offsetWidth,offsetHeight:node.offsetHeight};
 });
}
async function scaleCheck(label,target,surface=target){
 await target.hover();
 const before=await geometry(surface);
 const neighbor=await geometry(at('#search-engine'));
 await page.mouse.down();
 await page.waitForFunction(node=>getComputedStyle(node).scale==='0.98',await surface.elementHandle());
 const pressed=await geometry(surface);
 assert.equal(pressed.box,'border-box');
 const [cx,cy]=pressed.origin.split(' ').map(parseFloat);
 closeEnough(cx,before.w/2);closeEnough(cy,before.h/2);
 closeEnough(pressed.x-before.x,before.x+before.w-pressed.x-pressed.w);
 closeEnough(pressed.y-before.y,before.y+before.h-pressed.y-pressed.h);
 closeEnough(pressed.w,before.w*.98);closeEnough(pressed.h,before.h*.98);
 const stationary=await geometry(at('#search-engine'));
 closeEnough(stationary.x,neighbor.x);closeEnough(stationary.y,neighbor.y);
 if(label==='active tab')assert(await surface.evaluate(node=>{
  const box=getComputedStyle(node.parentElement,'::before');
  return box.boxSizing==='border-box'&&box.transformBox==='border-box'&&box.scale==='0.98';
 }));
 if(label==='active tab')await shot('scale-tab',at('#tabs'));
 if(label==='spacious disclosure')await shot('scale-heading',target);
 await page.mouse.move(6,6);
 await page.mouse.up();
 await page.waitForFunction(node=>getComputedStyle(node).scale==='none',await surface.elementHandle());
 report.scale.push({label,before,pressed});
}
async function drop(target,value,type='text/plain'){
 const transfer=await page.evaluateHandle(({value,type})=>{
  const data=new DataTransfer();data.setData(type,value);return data;
 },{value,type});
 await target.dispatchEvent('dragover',{dataTransfer:transfer});
 assert.equal(await page.locator('[data-link-drop]').count(),1);
 await target.dispatchEvent('drop',{dataTransfer:transfer});
 assert.equal(await page.locator('[data-link-drop]').count(),0);
 await transfer.dispose();
}
async function nativeDrag(source,target){
 await source.scrollIntoViewIfNeeded();await target.scrollIntoViewIfNeeded();
 const a=await source.boundingBox(),b=await target.boundingBox();
 await page.mouse.move(a.x+a.width/2,a.y+a.height/2);
 await page.mouse.down();
 await page.mouse.move(a.x+a.width/2+5,a.y+a.height/2+6,{steps:3});
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:18});
 await page.mouse.move(b.x+b.width/2+1,b.y+b.height/2,{steps:2});
 await page.mouse.up();
}

try{
 await advance('?dev');
 const peer=await context.newPage();await peer.goto(url+'?dev');
 await peer.waitForFunction(()=>window.__VOID_APP_INITIALIZED__);
 await page.bringToFront();
 await settings('appearance');
 const toggle=at('[data-toggle=holidayMode]');
 assert(await toggle.isChecked());
 await click('.switch:has([data-toggle=holidayMode])');
 await peer.waitForFunction(()=>!document.querySelector('.snowfall-particles'));
 assert.equal(await page.locator('.snowfall-particles').count(),0);
 await click('.switch:has([data-toggle=holidayMode])');
 await peer.waitForFunction(()=>!!document.querySelector('.snowfall-particles'));
 await peer.close();
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.locator('.snowfall-particles').waitFor({state:'detached'});
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.locator('.snowfall-particles').waitFor();
 const slider=at('[data-slider=holidayIntensity]');
 await slider.press('End');
 assert.equal(await slider.inputValue(),'100');
 await page.reload();
 await page.waitForFunction(()=>window.__VOID_APP_INITIALIZED__);
 await settings('appearance');
 assert.equal(await slider.inputValue(),'100');
 report.persistenceAndMotion=true;

 await settings('appearance');
 await settings('appearance');
 const holidayCanvas=page.locator('.snowfall-particles');
 await page.evaluate(()=>{
  Object.defineProperty(document,'hidden',{configurable:true,value:true});
  document.dispatchEvent(new Event('visibilitychange'));
 });
 await holidayCanvas.waitFor({state:'detached'});
 await page.evaluate(()=>{
  delete document.hidden;
  document.dispatchEvent(new Event('visibilitychange'));
 });
 await holidayCanvas.waitFor();
 const speed=at('[data-slider=animationSpeed]');
 const setSpeed=value=>speed.evaluate((node,value)=>{node.value=value;node.dispatchEvent(new Event('input',{bubbles:true}));},value);
 await setSpeed(0);
 await holidayCanvas.waitFor({state:'detached'});
 await setSpeed(100);
 await holidayCanvas.waitFor();
 const perf=await context.newCDPSession(page);
 await perf.send('Performance.enable');
 await perf.send('Emulation.setCPUThrottlingRate',{rate:4});
 const sample=async enabled=>{
  await perf.send('HeapProfiler.collectGarbage');
  const metrics=async()=>Object.fromEntries((await perf.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
  const a=await metrics();
  await page.waitForTimeout(1250);
  const b=await metrics();
  return {enabled,throttle:4,windowMs:1250,taskMs:Math.round((b.TaskDuration-a.TaskDuration)*1000),
   heapBytes:b.JSHeapUsedSize,nodes:b.Nodes,canvas:await holidayCanvas.count()};
 };
 report.performance=[await sample(true)];
 await click('.switch:has([data-toggle=holidayMode])');
 await holidayCanvas.waitFor({state:'detached'});
 report.performance.push(await sample(false));
 await perf.send('Emulation.setCPUThrottlingRate',{rate:1});
 await perf.detach();
 await click('.switch:has([data-toggle=holidayMode])');
 report.hiddenAndSpeed=true;

 const style=page.getByRole('combobox',{name:'Press Feedback Style',exact:true});
 await scaleCheck('footer link',at('#github-link'));
 await scaleCheck('toggle',at('.switch:has([data-toggle=holidayMode])'));
 await scaleCheck('dropdown trigger',style);
 await style.click();
 await scaleCheck('dropdown option',page.getByRole('option',{name:'Highlight',exact:true}));
 await page.keyboard.press('Escape');
 await scaleCheck('active tab',at('.tab-row.active .tab-select'),at('.tab-row.active'));
 const density=at('[data-slider=density]');
 await density.press('Home');
 await scaleCheck('compact icon button',at('#sidebar-toggle'));
 await density.press('End');
 await click('[data-section=advanced]');
 const heading=at('#request-scheduling summary');
 await scaleCheck('spacious disclosure',heading,heading.locator('.disclosure-label'));
 await click('[data-section=browsing]');
 const row=at('[data-managed-engine=duckduckgo-html]');
 assert.match(await row.innerText(),/lightweight alternative with fewer features/i);
 assert(await at('[data-managed-engine=duckduckgo]').isVisible());
 await at('#search-engine button').click();
 await page.getByRole('option',{name:'DuckDuckGo HTML',exact:true}).click();
 const address=at('#address');
 await address.fill('lightweight search 2026');
 await address.press('Enter');
 await page.waitForFunction(()=>document.querySelector('#address').value.startsWith('https://html.duckduckgo.com/html/?q='));
 assert(server.calls.some(call=>call.url==='https://html.duckduckgo.com/html/?q=lightweight%20search%202026')||
  (await address.inputValue())==='https://html.duckduckgo.com/html/?q=lightweight%20search%202026');
 const [repo]=await Promise.all([context.waitForEvent('page'),click('#github-link')]);
 await repo.waitForURL('https://github.com/jakzlcode/voidv3');
 await repo.close();
 await page.bringToFront();
 await page.setViewportSize({width:350,height:680});
 const footer=await at('#github-link').boundingBox();
 assert(footer.x>=0&&footer.x+footer.width<=350);
 await page.setViewportSize({width:1320,height:850});

 for(const mode of ['vertical','rail','horizontal']){
  if(mode==='rail')await click('#sidebar-toggle');
  if(mode==='horizontal'){
   await settings('appearance');
   await page.getByRole('combobox',{name:'Tab orientation',exact:true}).click();
   await page.getByRole('option',{name:'Horizontal',exact:true}).click();
  }
  const count=await page.locator('.tab-row').count();
  await drop(at('#new-tab'),'https://example.test/page','text/uri-list');
  assert.equal(await page.locator('.tab-row').count(),count+1);
  const current=at('.tab-row.active');
  const id=await current.getAttribute('data-tab-id');
  await drop(current,'https://example.test/links');
  assert.equal(await current.getAttribute('data-tab-id'),id);
  await page.waitForFunction(()=>document.querySelector('#address').value==='https://example.test/links');
  await drop(address,'https://example.test/other');
  assert.equal(await address.inputValue(),'https://example.test/other');
  await address.press('Escape');
  const empty=at('#tab-strip');
  await drop(empty,'https://example.test/links');
  assert.equal(await page.locator('.tab-row').count(),count+2);
  const before=await page.locator('.tab-row').count();
  await drop(at('#new-tab'),'javascript:alert(1)');
  assert.equal(await page.locator('.tab-row').count(),before);
  report.drops.push(mode);
 }
 const tab=at('.tab-row.active');
 await tab.getByRole('tab').click();
 const frame=page.frameLocator('#engine').frameLocator('iframe[title="Proxied website"]:not([hidden])');
 const link=frame.getByRole('link',{name:'Drag this link'});
 await link.waitFor();
 await link.evaluate(node=>node.addEventListener('dragstart',event=>{
  node.dataset.fixtureDrag=JSON.stringify([...event.dataTransfer.types].map(mimeType=>({mimeType,data:event.dataTransfer.getData(mimeType)})));
 },{once:true}));
 await nativeDrag(link,address);
 const items=JSON.parse(await link.getAttribute('data-fixture-drag'));
 assert(items.some(item=>item.mimeType==='text/uri-list'&&item.data==='https://example.test/page'));
 // Some headless sessions intercept an out-of-process frame's drag without
 // forwarding it to the parent. Feed its captured native payload to Chromium.
 if(await address.inputValue()!=='https://example.test/page'){
  const session=await context.newCDPSession(page);
  const box=await address.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  for(const type of ['dragEnter','dragOver','drop']){
   await session.send('Input.dispatchDragEvent',{type,x,y,data:{items,dragOperationsMask:1}});
  }
  await session.detach();
  report.websiteDragInjected=true;
 }
 await page.waitForFunction(()=>document.querySelector('#address').value==='https://example.test/page');
 await address.press('Escape');
 const bookmark=at('#bookmarks-bar .bookmark');
 await nativeDrag(bookmark,address);
 assert.equal(await address.inputValue(),'https://example.test/page');
 await address.press('Escape');
 const second=page.locator('#bookmarks-bar .bookmark').nth(1);
 await nativeDrag(second,bookmark);
 assert.equal(await page.locator('#bookmarks-bar .bookmark').first().innerText(),'Second fixture');
 report.nativeDrops=true;
 const openTabs=page.locator('#tabs>.tab-row');
 const order=()=>openTabs.evaluateAll(rows=>rows.map(row=>row.dataset.tabId));
 const beforeReorder=await order();
 await nativeDrag(openTabs.first().locator('.tab-select'),openTabs.nth(2).locator('.tab-select'));
 await page.waitForFunction(first=>document.querySelector('#tabs>.tab-row').dataset.tabId!==first,beforeReorder[0]);
 assert.deepEqual((await order()).sort(),beforeReorder.sort());
 report.tabReorder=true;
 assert.deepEqual(report.errors,[]);
 report.passed=true;
}finally{
 await writeFile(output,JSON.stringify(report,null,2)+'\n');
 await browser.close();server.close();
}

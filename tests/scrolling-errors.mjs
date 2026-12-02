import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const browser=await chromium.launch({headless:true,executablePath:browserPath()});
const context=await browser.newContext({offline:true,viewport:{width:1440,height:960},reducedMotion:'no-preference',hasTouch:true});
const page=await context.newPage(),results=[],errors=[];page.setDefaultTimeout(10000);
page.on('pageerror',error=>errors.push(error.message));await mkdir('test-results',{recursive:true});
// Exercise the shipped file and its actual message handlers with deterministic failures.
// Network behavior is covered separately by the real relay regression suite.
await page.addInitScript(()=>{
 const original=EventTarget.prototype.dispatchEvent;
 EventTarget.prototype.dispatchEvent=function(event){
  if(event.type==='message'&&event.detail?.type&&typeof this.send==='function'){
   window.testProxy=this;
   if(window.testProxyActive&&event.detail.type==='fatal'&&!event.detail.fixture)return true;
  }
  return original.call(this,event);
 };
});
const file=pathToFileURL(process.cwd()+'/VOID-III.html').href;
const section=async name=>{if(!await page.locator('.settings-nav').isVisible())await page.locator('#settings-button').click();await page.locator(`[data-section=${name}]`).click();};
const prefs=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('void-iii:settings')));
const choose=async(label,value)=>{await page.getByRole('combobox',{name:label,exact:true}).click();await page.getByRole('option',{name:value,exact:true}).click();};
const step=async(name,fn)=>{await fn();results.push({name,passed:true});console.log('PASS',name);};
const panel=page.locator('#settings-panel');
const fixture=async failure=>{
 await page.evaluate(failure=>{
  const proxy=window.testProxy;window.testProxyActive=true;proxy.ready=true;
  proxy.send=(type,data={})=>{
   (window.testCommands??=[]).push({type,...data});
   if(type==='go')window.testTabId=data.id;
  };
  proxy.dispatchEvent(new CustomEvent('message',{detail:{type:'ready',fixture:true}}));
  window.testFailure=failure;
 },failure);
 if(!await page.locator('#start-input').isVisible())await page.locator('#home-button').click();
 await page.locator('#start-input').fill('https://exmaple.invalid/a?token=private#section');await page.locator('#start-input').press('Enter');
 await page.evaluate(()=>window.testProxy.dispatchEvent(new CustomEvent('message',{detail:{type:'state',fixture:true,id:window.testTabId,url:'https://exmaple.invalid/a?token=private#section',requestedUrl:'https://exmaple.invalid/a?token=private#section',title:'Original website title',loading:false,history:['https://exmaple.invalid/a?token=private#section'],index:0,...window.testFailure}})));
 await page.locator('#error-page').waitFor({state:'visible'});
};
try{
 await page.goto(file);await page.locator('#start-input').waitFor();await page.waitForFunction(()=>!!window.testProxy);
 await step('application-owned scrollbar replaces native visuals and reflects scroll dimensions',async()=>{
  await section('appearance');await page.waitForFunction(()=>document.querySelector('[data-scroll-owner="settings-panel"]')?.hidden===false); 
  const info=await panel.evaluate(node=>({native:getComputedStyle(node).scrollbarWidth,height:node.clientHeight,extent:node.scrollHeight,thumb:parseFloat(node.ownerDocument.querySelector(`[data-scroll-owner="${node.id}"] .scrollbar-thumb`).getAttribute('stroke-dasharray')),length:node.ownerDocument.querySelector(`[data-scroll-owner="${node.id}"] .scrollbar-rail`).getTotalLength()}));
  assert.equal(info.native,'none');assert(info.extent>info.height);assert(Math.abs(parseFloat(info.thumb)-info.length*info.height/info.extent)<1);
  assert.equal(await page.locator('[data-scroll-owner="settings-panel"]').count(),1);
  const dividers=await panel.evaluate(node=>{const group=node.querySelector('#scrolling-settings');return {section:getComputedStyle(group).borderBottomWidth,lastRow:getComputedStyle(group.lastElementChild).borderBottomWidth};});assert.deepEqual(dividers,{section:'1px',lastRow:'0px'});
 });
 await step('direct thumb dragging and keyboard scrolling reach accurate positions',async()=>{
  const hit=page.locator('[data-scroll-owner="settings-panel"] .scrollbar-hit[aria-orientation=vertical]');
  const coords=await hit.evaluate(node=>{const rect=node.ownerSVGElement.getBoundingClientRect(),rail=node.previousElementSibling.previousElementSibling,length=rail.getTotalLength(),size=Number(node.dataset.length);const start=rail.getPointAtLength(size/2),end=rail.getPointAtLength(length-size/2);return {x:rect.left+start.x,y:rect.top+start.y,endY:rect.top+end.y};});
  await page.mouse.move(coords.x,coords.y);await page.mouse.down();await page.mouse.move(coords.x,coords.endY,{steps:12});await page.mouse.up();
  assert(await panel.evaluate(node=>node.scrollTop>=node.scrollHeight-node.clientHeight-3));
  await hit.focus();await hit.press('Home');assert.equal(await panel.evaluate(node=>node.scrollTop),0);await hit.press('PageDown');assert(await panel.evaluate(node=>node.scrollTop)>100);
  await panel.evaluate(node=>node.scrollTop=0);const rect=await panel.boundingBox();await page.mouse.move(rect.x+150,rect.y+150);await page.mouse.wheel(0,180);await page.waitForTimeout(120);assert(await panel.evaluate(node=>node.scrollTop)>80);
 });
 await step('synthetic boundary wheels visibly move content and the rail at both edges, then recover',async()=>{
  for(const direction of [-1,1]){
   await panel.evaluate((node,direction)=>node.scrollTo({top:direction<0?0:node.scrollHeight,behavior:'instant'}),direction);await page.waitForTimeout(70);
   const state=await panel.evaluate(async(node,direction)=>{
    const child=[...node.children].find(child=>!child.classList.contains('scrollbar-layer')),before=child.getBoundingClientRect().top;
    const allowed=node.dispatchEvent(new WheelEvent('wheel',{deltaY:direction*120,bubbles:true,cancelable:true}));
    await new Promise(requestAnimationFrame);
    return {allowed,offset:Number(node.dataset.elasticOffset),driver:node.dataset.elasticDriver,translation:child.style.translate,movement:child.getBoundingClientRect().top-before,path:node.ownerDocument.querySelector(`[data-scroll-owner="${node.id}"] .scrollbar-track`).getAttribute('d')};
   },direction);
   assert(state.allowed);assert.equal(state.driver,'wheel');assert(state.offset*direction<0);assert(state.translation);assert(state.movement*direction<0);assert.match(state.path,/A/);
   await page.waitForFunction(()=>Number(document.querySelector('#settings-panel').dataset.elasticOffset)===0,null,{timeout:2500});
   assert(await panel.evaluate(node=>[...node.children].every(child=>!child.style.translate)));assert.doesNotMatch(await page.locator('[data-scroll-owner="settings-panel"] .scrollbar-track').first().getAttribute('d'),/A/);
  }
 });
 await step('synthetic fractional reversals consume visible stretch and forward the remainder once',async()=>{
  for(const direction of [-1,1]){
   const state=await panel.evaluate((node,direction)=>{
    node.scrollTo({top:direction<0?0:node.scrollHeight,behavior:'instant'});
    const child=[...node.children].find(child=>!child.classList.contains('scrollbar-layer'));
    const send=(delta,cancelable=true)=>node.dispatchEvent(new WheelEvent('wheel',{deltaY:delta,bubbles:true,cancelable}));
    send(direction*100000);const stretched=child.getBoundingClientRect().top;
    const tinyAllowed=send(-direction*.125),reversed=child.getBoundingClientRect().top;
    const crossingAllowed=send(-direction*200),position=node.scrollTop,maximum=node.scrollHeight-node.clientHeight;
    return {tinyAllowed,crossingAllowed,movement:reversed-stretched,position,maximum,translation:child.style.translate};
   },direction);
   assert.equal(state.tinyAllowed,false);assert(state.movement*direction>0);assert.equal(state.crossingAllowed,false);assert.equal(state.translation,'');assert(direction<0?state.position>20:state.position<state.maximum-20);
  }
 });
 await step('uncancelable synthetic momentum yields native input and clears its old stretch',async()=>{
  for(const direction of [-1,1]){
   const state=await panel.evaluate((node,direction)=>{
    node.scrollTo({top:direction<0?0:node.scrollHeight,behavior:'instant'});
    node.dispatchEvent(new WheelEvent('wheel',{deltaY:direction*120,bubbles:true,cancelable:false}));
    const position=node.scrollTop,allowed=node.dispatchEvent(new WheelEvent('wheel',{deltaY:-direction*.125,bubbles:true,cancelable:false}));
    return {allowed,position,after:node.scrollTop,clear:[...node.children].every(child=>!child.style.translate)};
   },direction);
   assert(state.allowed);assert.equal(state.after,state.position);assert(state.clear);
   // Synthetic WheelEvents have no native default action; a browser wheel
   // verifies that genuine content movement is available immediately afterward.
   const rect=await panel.boundingBox();await page.mouse.move(rect.x+150,rect.y+150);await page.mouse.wheel(0,-direction*120);
   await page.waitForFunction(direction=>{const node=document.querySelector('#settings-panel');return direction<0?node.scrollTop>40:node.scrollTop<node.scrollHeight-node.clientHeight-40;},direction);
  }
 });
 await step('synthetic touch decoration belongs to the nested scroller',async()=>{
  await page.evaluate(()=>{const outer=document.createElement('div');outer.id='nested-test';outer.dataset.scrollArea='';outer.style.cssText='position:fixed;left:300px;top:200px;width:300px;height:200px;overflow:auto;background:var(--surface);z-index:75';outer.innerHTML='<div id="inner-test" data-scroll-area style="height:110px;overflow:auto"><div style="height:450px">Nested scroll</div></div><div style="height:500px"></div>';document.body.append(outer);});
  await page.waitForFunction(()=>document.querySelector('#inner-test').dataset.scrollY==='true');await page.locator('#inner-test').evaluate(node=>{for(const [type,y] of [['touchstart',100],['touchmove',160]]){const event=new Event(type,{bubbles:true,cancelable:true});Object.defineProperty(event,'touches',{value:[{identifier:1,clientX:20,clientY:y}]});if(!node.dispatchEvent(event))throw new Error('Touch input was cancelled');}});await page.waitForTimeout(20);assert(await page.locator('#inner-test').evaluate(node=>Number(node.dataset.elasticOffset)>0));assert.equal(await page.locator('#nested-test').evaluate(node=>Number(node.dataset.elasticOffset)),0);await page.locator('#nested-test').evaluate(node=>node.remove());
 });
 await step('scrolling preferences and Quick Access stay synchronized and persist',async()=>{
  for(const id of ['customScrollbars','elasticScrolling']){const row=panel.locator(`[data-setting-key="appearance.${id}"]`);await row.hover();await row.locator('[data-star-setting]').click();}
  await section('general');const quick=page.locator('[data-quick-row="appearance.customScrollbars"] input');await quick.uncheck();await page.waitForFunction(()=>document.documentElement.dataset.scrollbars==='off'&&!document.querySelector('[data-scroll-owner="settings-panel"]'));await quick.check();
  await page.locator('[data-quick-row="appearance.elasticScrolling"] input').uncheck();await section('appearance');assert.equal(await page.locator('[data-toggle=elasticScrolling]').isChecked(),false);assert.equal(await panel.evaluate(node=>getComputedStyle(node).overscrollBehaviorY),'none');assert.equal(await page.locator('[data-slider=elasticity]').count(),1);
  await page.reload();await section('appearance');assert.equal((await prefs()).appearance.elasticScrolling,false);const reopened=await context.newPage();await reopened.goto(file);await reopened.locator('#start-input').waitFor();assert.equal(await reopened.evaluate(()=>JSON.parse(localStorage.getItem('void-iii:settings')).appearance.elasticScrolling),false);await reopened.close();await page.locator('[data-toggle=elasticScrolling]').check();
 });
 await step('reduced motion keeps the scrollbar and disables native bounce without hiding the scrollbar',async()=>{
  await page.emulateMedia({reducedMotion:'reduce'});await panel.evaluate(node=>{node.scrollTop=0;node.dispatchEvent(new WheelEvent('wheel',{deltaY:-100,bubbles:true,cancelable:true}));});await page.waitForTimeout(80);assert.equal(await panel.evaluate(node=>Number(node.dataset.elasticOffset)),0);assert.equal(await page.locator('[data-scroll-owner="settings-panel"]').evaluate(node=>!node.hidden),true);await page.emulateMedia({reducedMotion:'no-preference'});
 });
 await step('dropdowns, settings search, long dialogs and context menus use one scrollbar',async()=>{
  await page.getByRole('combobox',{name:'General Font',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.dropdown-menu')?.dataset.scrollY==='true');assert.doesNotMatch(await page.getByRole('listbox').locator('.scrollbar-rail').first().getAttribute('d'),/A/);assert.equal(await page.locator('[data-scroll-owner="settings-panel"]').evaluate(node=>!node.hidden),false);await page.getByRole('listbox').press('End');assert.equal(await page.getByRole('listbox').getAttribute('aria-activedescendant'),await page.getByRole('option').last().getAttribute('id'));await page.keyboard.press('Escape');
  await page.locator('#toggle-settings-search').click();await page.locator('#settings-search').fill('scroll');await page.locator('#settings-search').press('End');assert.match(await page.locator('#settings-search').getAttribute('aria-activedescendant'),/setting-result/);await page.locator('#clear-settings-search').click();await page.locator('#settings-search').press('Escape');
  await page.evaluate(()=>{const dialog=document.createElement('dialog');dialog.id='scroll-dialog-test';dialog.style.cssText='height:260px;width:360px;overflow:auto';dialog.innerHTML='<h2>Scrolling test</h2><div style="height:850px"></div><button>Close</button>';document.body.append(dialog);dialog.showModal();});await page.waitForFunction(()=>document.querySelector('#scroll-dialog-test').dataset.scrollY==='true');assert.equal(await page.locator('#scroll-dialog-test .scrollbar-layer').evaluate(node=>!node.hidden),true);await page.locator('#scroll-dialog-test').evaluate(node=>{node.close();node.remove();});
  await page.locator('.statusbar').click({button:'right'});await page.waitForFunction(()=>document.querySelector('[role=menu]')?.classList.contains('scroll-managed'));assert.equal(await page.getByRole('menu').evaluate(node=>node.classList.contains('scroll-managed')),true);await page.keyboard.press('Escape');
 });
 await step('design attribution preserves existing credits and is informational',async()=>{
  await section('about');assert.match(await page.locator('#credits-scrollbar').innerText(),/cbolson.*Modified and adapted for VOID III/s);assert.equal(await page.locator('#credits-scrollbar a[href^="https://codepen.io/"]').getAttribute('href'),'https://codepen.io/cbolson/pen/vELrOPz');assert.equal(await page.locator('#credits-scrollbar [data-star-setting]').count(),0);assert.equal(await page.locator('#credits-inspiration,#credits-typography,#credits-components').count(),3);
 });
 await step('DNS errors show centered spelling advice and sanitized accessible details',async()=>{
  await fixture({error:'The destination connection could not be established.',errorKind:'connection',errorCode:6,errorDetail:'Could not resolve host https://alice:secret@exmaple.invalid/a?token=private#secret'});
  assert.match(await page.locator('.error-address-hint').innerText(),/domain is typed correctly/);const bounds=await page.locator('.error-content').boundingBox(),viewport=await page.locator('#viewport').boundingBox();assert(Math.abs(bounds.x+bounds.width/2-viewport.x-viewport.width/2)<3);assert(Math.abs(bounds.y+bounds.height/2-viewport.y-viewport.height/2)<8);
  const info=page.locator('#error-page .error-info');await info.focus();await page.locator('.error-tooltip').waitFor();const text=await page.locator('.error-tooltip').innerText();assert.match(text,/DNS/);assert(!/alice|private|secret/.test(text));const box=await page.locator('.error-tooltip').boundingBox();assert(box.x>=0&&box.x+box.width<=1440&&box.y>=0&&box.y+box.height<=960);await page.keyboard.press('Escape');await page.locator('.error-tooltip').waitFor({state:'detached'});
  await page.locator('#error-edit-address').click();assert.deepEqual(await page.locator('#address').evaluate(node=>[node.selectionStart,node.selectionEnd]),[0,(await page.locator('#address').inputValue()).length]);await page.locator('#retry').click();assert.equal(await page.evaluate(()=>window.testCommands.filter(item=>item.type==='go').at(-1).url),'https://exmaple.invalid/a?token=private#section');
 });
 await step('HTTP 404 preserves the website response while offering path advice and tooltips',async()=>{
  await fixture({remoteStatus:404,error:null});assert.match(await page.locator('.error-address-hint').innerText(),/page path/);await page.locator('#error-view-response').click();assert.equal(await page.locator('#error-page').isVisible(),false);assert.equal(await page.locator('#browser-status').innerText(),'Disconnected');assert.equal(await page.locator('#browser-status .error-info').evaluate(node=>JSON.parse(node.dataset.errorTooltip).status),404);await page.locator('#browser-status .error-info').click();assert.match(await page.locator('.error-tooltip').innerText(),/404 — Not Found/);await page.keyboard.press('Escape');
 });
 await step('unrelated and unknown failures have no invented spelling or HTTP diagnosis',async()=>{
  for(const failure of [{remoteStatus:403,error:null},{remoteStatus:429,error:null},{error:'TLS certificate check failed',errorKind:'certificate',errorCode:60},{error:'Wisp WebSocket closed',errorKind:'transport'},{error:'The response timed out',errorKind:'response-timeout'},{error:'Unspecified failure'}]){
   await fixture(failure);assert.equal(await page.locator('.error-address-hint').count(),0);if(!failure.remoteStatus)assert.doesNotMatch(await page.locator('#error-page').innerText(),/HTTP 404/);
  }
  await page.locator('#error-page .error-info').hover();await page.locator('.error-tooltip').waitFor();assert.match(await page.locator('.error-tooltip').innerText(),/does not identify/);await page.mouse.click(20,20);await page.locator('.error-tooltip').waitFor({state:'detached'});
  const info=await page.locator('#error-page .error-info').boundingBox();await page.touchscreen.tap(info.x+info.width/2,info.y+info.height/2);await page.locator('.error-tooltip').waitFor();await page.touchscreen.tap(info.x+info.width/2,info.y+info.height/2);await page.locator('.error-tooltip').waitFor({state:'detached'});
 });
 await step('tab and proxy diagnostics explain failures; malformed URLs focus the original address',async()=>{
  await page.locator('.tab-row.active .tab-select').focus();await page.locator('.error-tooltip').waitFor();await page.keyboard.press('Escape');await section('advanced');assert.equal(await page.locator('#proxy-info .error-info').count(),1);
  await page.locator('#address').fill('https://bad host.invalid/path');await page.locator('#address').press('Enter');await page.locator('#error-page').waitFor();assert.match(await page.locator('.error-address-hint').innerText(),/website address/);await page.locator('#error-edit-address').click();assert.equal(await page.locator('#address').inputValue(),'https://bad host.invalid/path');
 });
 await step('theme, small viewport and removed panels remain clean with no application errors',async()=>{
  await page.locator('#home-button').click();await section('appearance');for(const theme of ['purple','midnight','light']){await page.locator(`[data-theme-choice=${theme}]`).click();await page.waitForTimeout(80);assert.equal(await panel.evaluate(node=>node.scrollWidth>node.clientWidth+1),false);}
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(450);await panel.evaluate(node=>node.scrollTop=node.scrollHeight);await page.screenshot({path:'test-results/scrolling-errors-mobile.png'});await page.setViewportSize({width:1440,height:960});await page.waitForTimeout(450);await panel.evaluate(node=>node.scrollTop=0);await page.screenshot({path:'test-results/scrolling-errors-desktop.png'});
  await page.locator('#home-button').click();await page.waitForTimeout(500);assert.equal(await page.locator('.scrollbar-layer').evaluateAll(nodes=>nodes.some(node=>!node.parentElement.isConnected)),false);assert.deepEqual(errors,[]);
 });
 await step('idle scrolling does not poll; ordinary panels work without popovers and popup fallback stays native',async()=>{
  await page.waitForTimeout(800);await page.evaluate(()=>{const original=requestAnimationFrame;window.testRafCount=0;window.requestAnimationFrame=callback=>{window.testRafCount++;return original(callback);};});await page.waitForTimeout(700);assert(await page.evaluate(()=>window.testRafCount)<5);
  const fallback=await context.newPage();await fallback.addInitScript(()=>{HTMLElement.prototype.showPopover=undefined;});await fallback.goto(file);await fallback.locator('#settings-button').click();await fallback.locator('[data-section=appearance]').click();await fallback.waitForFunction(()=>document.querySelector('#settings-panel').dataset.scrollReady==='true');assert.equal(await fallback.locator('#settings-panel').evaluate(node=>getComputedStyle(node).scrollbarWidth),'none');await fallback.getByRole('combobox',{name:'General Font',exact:true}).click();await fallback.waitForFunction(()=>document.querySelector('.dropdown-menu')?.dataset.scrollReady==='false');assert.equal(await fallback.locator('.dropdown-menu').evaluate(node=>getComputedStyle(node).scrollbarWidth),'thin');await fallback.close();
 });
}catch(error){console.error(error.stack);results.push({name:'Harness',passed:false,error:error.stack});process.exitCode=1;await page.screenshot({path:'test-results/scrolling-errors-failure.png'});}
finally{await writeFile('test-results/scrolling-errors.json',JSON.stringify({executedAt:new Date().toISOString(),mode:'file://, deterministic transport failures; browser wheel smoke checks and explicitly synthetic wheel/touch gestures',results,errors},null,2));await browser.close();}

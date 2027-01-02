import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const [file,output]=process.argv.slice(2);
const browser=await chromium.launch({executablePath:browserPath(),chromiumSandbox:true});
const report={browser:browser.version(),cases:[],errors:[]};
const url=pathToFileURL(file).href;
let page,context;
const first=selector=>page.locator(selector).first();
const click=selector=>first(selector).click();
const section=id=>click(`[data-section="${id}"]`);
const layout=()=>page.evaluate(()=>document.documentElement.dataset.sidebar);
async function finished(target){
 await target.evaluate(async node=>{
  await new Promise(resolve=>requestAnimationFrame(resolve));
  await Promise.all(node.getAnimations({subtree:true}).filter(animation=>animation.effect.getTiming().iterations!==Infinity).map(animation=>animation.finished.catch(()=>{})));
 });
}
async function paint(locator){
 return locator.evaluate(node=>{
  const style=getComputedStyle(node),rect=node.getBoundingClientRect();
  const properties=style.transitionProperty.split(',').map(value=>value.trim());
  const times=style.transitionDuration.split(',').map(value=>parseFloat(value)*1000);
  const duration=property=>properties.includes(property)?times[properties.indexOf(property)%times.length]:0;
  return {scale:style.scale,left:rect.left,top:rect.top,width:rect.width,height:rect.height,background:style.backgroundColor,scaleMs:duration('scale'),hoverMs:duration('background-color'),outline:style.outlineStyle,shadow:style.boxShadow};
 });
}
async function settings(options,reducedMotion){
 await context?.close();
 context=await browser.newContext({offline:true,viewport:{width:1380,height:900},reducedMotion});
 await context.routeWebSocket('**/*',socket=>socket.close());
 await context.addInitScript(appearance=>{
  if(window!==top||location.protocol!=='file:'||localStorage.getItem('void-iii:settings'))return;
  localStorage.setItem('void-iii:settings',JSON.stringify({
   version:5,appearance,scrollingWarningDismissed:true,autoUpdates:false,showFullUrl:true,panic:{enabled:true,action:'close'},
  }));
 },options);
 page=await context.newPage();
 page.setDefaultTimeout(8500);
 page.on('pageerror',error=>report.errors.push(error.message));
 await page.goto(url);
 await page.waitForFunction(()=>window.__VOID_APP_INITIALIZED__);
}

const center=(start,size)=>start+size/2;
const near=(a,b,tolerance=.5)=>assert(Math.abs(a-b)<=tolerance,`Expected ${a} within ${tolerance} of ${b}`);
async function address(screenshot){
 const input=first('#address'),display=first('.address-display');
 const metric=node=>{
  const computed=getComputedStyle(node),rect=node.getBoundingClientRect();
  return {x:rect.x,y:rect.y,width:rect.width,height:rect.height,font:computed.font,padding:computed.padding,
   left:computed.textIndent,tracking:computed.letterSpacing};
 };
 assert.equal(await display.locator('span').first().textContent(),'void://');
 assert.equal(await display.locator('strong').textContent(),'settings/advanced');
 const internalColor=await display.locator('span').first().evaluate(node=>getComputedStyle(node).color);
 if(screenshot)await first('.address-bar').screenshot({path:screenshot});
 const origin=await display.evaluate(metric);
 await input.click();
 assert.equal(await input.inputValue(),'void://settings/advanced');
 assert.deepEqual(await input.evaluate(metric),origin);
 assert.equal(await display.evaluate(node=>getComputedStyle(node).visibility),'hidden');
 await input.press('Escape');
 assert.deepEqual(await display.evaluate(metric),origin);
 await input.fill('https://example.com/path?q=1');
 await input.press('Enter');
 await page.waitForFunction(()=>document.querySelector('.address-display>span')?.textContent==='https://');
 assert.equal(await display.locator('span').first().evaluate(node=>getComputedStyle(node).color),internalColor);
 await click('#settings-button');
 await section('browsing');
 await first('.switch:has([data-toggle=showFullUrl])').click();
 assert.equal(await display.locator('span').first().textContent(),'');
 assert.equal(await display.locator('strong').textContent(),'settings/browsing');
 await first('.switch:has([data-toggle=showFullUrl])').click();
 await section('advanced');
 return internalColor;
}

async function checkDisclosure(control,config,screenshot){
 await control.scrollIntoViewIfNeeded();
 const label=control.locator('.disclosure-label');
 await control.hover();
 await finished(control);
 const before=await paint(control),group=await paint(label);
 const scannable=await control.evaluate(node=>node.nodeName==='SUMMARY');
 const state=()=>control.evaluate((node,summary)=>summary?node.parentElement.open:node.getAttribute('aria-expanded')==='true',scannable);
 const initial=await state();
 await page.mouse.down();
 await finished(control);
 const parent=await paint(control),pressed=await paint(label);
 assert.equal(await control.getAttribute('data-pressing'),'');
 assert.equal(parent.scale,'none');
 assert.equal(await label.getAttribute('data-pressing'),null);
 near(parent.left,before.left);near(parent.width,before.width);near(parent.top,before.top);
 if(config.activeScale){
  near(Number(pressed.scale),.98,.0005);
  near(center(pressed.left,pressed.width),center(group.left,group.width));
  near(center(pressed.top,pressed.height),center(group.top,group.height));
  near(pressed.scaleMs,105*100/config.speed,.2);
 }else{
  assert.equal(pressed.scale,'none');
  if(config.style==='highlight')assert(parent.background!==before.background||parent.shadow!==before.shadow);
 }
 if(screenshot)await control.screenshot({path:screenshot});
 await page.mouse.up();
 await finished(control);
 assert.equal(await state(),!initial);
 assert.equal((await paint(label)).scale,'none');
 await control.click();
 assert.equal(await state(),initial);
 // A keyboard reveal keeps the native disclosure surface as the focus target.
 await control.focus();
 await page.keyboard.press('Tab');
 await page.keyboard.press('Shift+Tab');
 assert(await control.evaluate(node=>document.activeElement===node));
 assert.equal((await paint(control)).outline,'solid');
 await page.keyboard.down('Space');
 await finished(control);
 assert.equal((await paint(label)).scale,config.activeScale?'0.98':'none');
 await page.keyboard.up('Space');
 assert.equal(await state(),!initial);
 await control.click();
 assert.equal(await state(),initial);
 return pressed.scaleMs;
}

async function tabGeometry(row){
 return row.evaluate(node=>{
  const close=node.querySelector('.tab-close'),icon=node.querySelector('.tab-glyph'),r=node.getBoundingClientRect();
  const c=close.getBoundingClientRect(),g=icon.getBoundingClientRect(),hit=getComputedStyle(close,'::before');
  return {top:c.top-r.top,right:r.right-c.right,closeWidth:c.width,closeHeight:c.height,
   hitWidth:c.width-(parseFloat(hit.right)||0),hitHeight:c.height-(parseFloat(hit.top)||0),
   iconX:g.x+g.width/2-r.x-r.width/2,iconY:g.y+g.height/2-r.y-r.height/2,position:getComputedStyle(close).position,
   centerSelect:!!document.elementFromPoint(g.x+g.width/2,g.y+g.height/2)?.closest('[data-select-tab]'),
   cornerClose:!!document.elementFromPoint(c.right-3,c.top+3)?.closest('.tab-close')};
 });
}
async function tabs(config,screenshot){
 await click('#new-tab');
 const host=first('#browser-sidebar .tabs'),row=host.locator('.tab-row.active');
 const other=host.locator('.tab-row:not(.active)').first();
 const otherId=await other.locator('.tab-select').getAttribute('data-select-tab');
 const current=await row.locator('.tab-select').getAttribute('data-select-tab');
 const old=await tabGeometry(row);
 assert.equal(old.position,'relative');
 await click('#sidebar-toggle');
 assert.equal(await layout(),'rail');
 const moving=await tabGeometry(row);
 assert.equal(moving.position,'absolute');
 near(moving.top,5);
 await finished(first('.browser'));
 await row.hover();
 const collapsed=await tabGeometry(row);
 near(collapsed.top,collapsed.right);
 near(collapsed.top,5);
 near(collapsed.iconX,0);near(collapsed.iconY,0);
 assert(collapsed.hitWidth===14&&collapsed.hitHeight===14&&collapsed.centerSelect&&collapsed.cornerClose,JSON.stringify(collapsed));
 if(screenshot)await row.screenshot({path:screenshot});
 const close=other.locator('.tab-close');
 const select=other.locator('.tab-select');
 await select.focus();
 await page.keyboard.press('Tab');
 assert(await close.evaluate(node=>document.activeElement===node),await page.evaluate(()=>document.activeElement?.outerHTML.slice(0,180)));
 assert.equal((await paint(close)).outline,'solid');
 await other.hover();
 await close.hover();
 await page.mouse.down();
 await finished(close);
 assert.equal(await close.getAttribute('data-pressing'),'');
 assert.equal(await other.getAttribute('data-pressing'),null);
 assert.equal((await paint(other)).scale,'none');
 assert.equal((await paint(close)).scale,config.activeScale?'0.98':'none');
 if(config.activeScale){
  const {scaleMs,hoverMs}=await paint(close);
  near(scaleMs,105*100/config.speed,.2);near(hoverMs,120*100/config.speed,.2);
 }
 assert.equal(await row.locator('.tab-select').getAttribute('data-select-tab'),current);
 await page.mouse.up();
 await host.locator(`[data-select-tab="${otherId}"]`).waitFor({state:'detached'});
 assert.equal(await row.locator('.tab-select').getAttribute('data-select-tab'),current);
 await click('#sidebar-toggle');
 assert.equal(await layout(),'expanded');
 assert.equal((await tabGeometry(row)).position,'relative');
 await finished(first('.browser'));
 const expanded=await tabGeometry(row);
 near(expanded.top,old.top);near(expanded.right,old.right);
 return {collapsed,expanded};
}

try{
 for(const [theme,density,style,speed,reduced] of [
  ['purple',85,'scale',100,false],['midnight',100,'highlight',100,false],
  ['light',115,'scale',150,false],['purple',115,'scale',100,true],['light',85,'scale',0,false],
 ]){
  const config={theme,density,style,speed,reduced,activeScale:style==='scale'&&speed>0&&!reduced};
  await settings({theme,density,pressFeedback:style,animationSpeed:speed},reduced?'reduce':'no-preference');
  const screenshot=style==='scale'&&speed===100&&!reduced;
  await click('#settings-button');
  await section('advanced');
  config.protocolColor=await address(screenshot?output.replace('.json','-address.png'):null);
  const heading=first('#request-scheduling summary');
  config.scaleMs=await checkDisclosure(heading,config,screenshot?output.replace('.json','-heading.png'):null);
  config.headings=1;
  if(theme==='purple'&&config.activeScale){
   for(const control of await page.locator('.settings-panel .disclosure-heading:visible').all()){
    if(await control.evaluate(node=>node.parentElement.id==='request-scheduling'))continue;
    await checkDisclosure(control,config);
    config.headings++;
   }
   await section('privacy');
   const panic=first('#panic-close-disclosure');
   await panic.waitFor();
   await checkDisclosure(panic,config);
   config.headings++;
  }
  config.tabs=await tabs(config,screenshot?output.replace('.json','-rail.png'):null);
  if(theme==='purple'&&config.activeScale){
   await click('#settings-button');
   await section('appearance');
   await page.getByRole('combobox',{name:'Tab orientation',exact:true}).click();
   await page.getByRole('option',{name:'Horizontal',exact:true}).click();
   await page.waitForFunction(()=>document.documentElement.dataset.tabs==='horizontal');
   const horizontal=first('#horizontal-tabs .tab-row.active');
   assert.equal((await tabGeometry(horizontal)).position,'relative');
   await click('#sidebar-toggle');
   assert.equal((await tabGeometry(horizontal)).position,'relative');
   config.horizontal=true;
  }
  report.cases.push(config);
 }
 assert.deepEqual(report.errors,[]);
 report.passed=true;
}finally{
 await writeFile(output,JSON.stringify(report,null,2)+'\n');
 await browser.close();
}

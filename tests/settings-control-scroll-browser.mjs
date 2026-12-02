import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { browserPath } from './browser-path.mjs';

const origin = 'https://settings-control-scroll.test';
const reportName = process.env.VOID_SETTINGS_SCROLL_BROWSER || 'chromium';
const output = 'test-results/settings-control-scroll';
const styles = ['styles','controls','settings','browser-ui','motion','scrolling','errors','address-tools'].map(name=>`public/${name}.css`);
const css = (await Promise.all(styles.map(file=>readFile(file,'utf8')))).join('\n');
const script = (await build({stdin:{resolveDir:process.cwd(),contents:`
 import {SettingsView} from './public/settings-view.js';
 import {settings,updateSettings,subscribeSettings} from './public/settings.js';
 import {applyAppearance} from './public/appearance.js';
 import {initializeScrolling} from './public/scrolling.js';
 import {Bookmarks} from './public/bookmarks.js';
 const view=new SettingsView(document.querySelector('#internal-page'),{section:s=>view.setSection(s),bookmarks:new Bookmarks(),dataAction:()=>{},toast:()=>{},searchEngine:searchEngine=>updateSettings({searchEngine}),proxyInfo:()=>({engine:'Fixture',canDiagnose:true}),diagnose:()=>{}});
 applyAppearance();view.setSection('appearance');
 const scrolling=initializeScrolling(()=>settings.appearance);
 subscribeSettings(()=>{applyAppearance();view.sync();scrolling.update();});
 updateSettings({startup:'home',starredSettings:['appearance.elasticity'],appearance:{customScrollbars:true,elasticScrolling:true,motion:true}});
 const probes=[];
 document.addEventListener('wheel',event=>{
   const owner=event.composedPath().find(node=>scrolling.areas.has(node));
   const area=scrolling.areas.get(owner);
   probes.push({control:event.target.closest?.('[data-test-control]')?.dataset.testControl??null,id:owner?.id,offset:area?.offset,canceled:event.defaultPrevented,path:event.composedPath().slice(0,6).map(node=>node.localName),state:area?.scrollState(),dragging:!!scrolling.rangeInteraction,strength:settings.appearance.elasticity,nativeObserved:area?.nativeObserved});
 });
 window.audit={view,scrolling,settings,probes};
 `},bundle:true,write:false})).outputFiles[0].text;

const browser = await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
const context = await browser.newContext({viewport:{width:1020,height:680},serviceWorkers:'block'});
await context.route('**/*',route=>{
 const url=new URL(route.request().url());
 if(url.origin!==origin)return route.abort();
 if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><style>${css}</style><div id="internal-page" class="internal-page"></div><script src="/fixture.js"></script>`});
 if(url.pathname==='/fixture.js')return route.fulfill({contentType:'text/javascript',body:script});
 return route.abort();
});
const page = await context.newPage(), errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.setDefaultTimeout(5500);
const report = {browser:browser.version(),checks:[],controls:[]};

async function select(section){await page.evaluate(section=>audit.view.setSection(section),section);}
async function ownerReady(id){await page.waitForFunction(id=>document.getElementById(id)?.dataset.scrollReady==='true',id);}
async function settled(id){
 await page.waitForFunction(id=>{
  const area=audit.scrolling.areas.get(document.getElementById(id));
  return !!area&&!area.offset&&!area.appliedOffset;
 },id);
}
async function wheel(delta){
 const previous=await page.evaluate(()=>audit.probes.length);
 await page.mouse.wheel(0,delta);
 await page.waitForFunction(previous=>audit.probes.length>previous,previous);
 return page.evaluate(()=>audit.probes.at(-1));
}
async function placeAtEdge(locator,ownerId,edge,label){
 await settled(ownerId);
 await locator.evaluate((target,{ownerId,edge,label})=>{
   const owner=document.getElementById(ownerId), previous=owner.querySelector(':scope > [data-test-edge]');
   if(previous){previous.marker.replaceWith(previous.control);previous.remove();}
   const control=target.closest('.switch,.slider-track,.quick-range-track,[data-dropdown],.url-setting,.setting-star,.accent-swatch') || target;
   const bank=document.createElement('div');bank.dataset.testEdge='true';
   bank.style.cssText='padding:55px 70px;min-height:150px;display:flex;align-items:center';
   bank.marker=document.createComment('fixture preserves the original control position');
   control.before(bank.marker);bank.control=control;
   target.dataset.testControl=label;
   bank.append(control);edge==='top'?owner.prepend(bank):owner.append(bank);
   const area=audit.scrolling.areas.get(owner);
   area.cancelGesture();owner.scrollTop=edge==='top'?0:owner.scrollHeight;
 },{ownerId,edge,label});
 // Unstarred buttons show only on row-hover; keep the original star interactive
 // while it is detached from its row in this edge-placement fixture.
 if(label==='favorite star')await locator.evaluate(node=>{node.style.pointerEvents='auto';});
 await page.waitForFunction(({id,edge})=>{
   const el=document.getElementById(id);
   return edge==='top'?el.scrollTop<=1:el.scrollHeight-el.clientHeight-el.scrollTop<=1;
 },{id:ownerId,edge});
 const point=await locator.evaluate((target,id)=>{
  const box=target.getBoundingClientRect(),viewport=document.getElementById(id).getBoundingClientRect();
  const top=Math.max(box.top,viewport.top+2),bottom=Math.min(box.bottom,viewport.bottom-2);
  if(top>=bottom)throw new Error('Test control is outside the scroll viewport');
  return {x:box.left+box.width/2,y:(top+bottom)/2};
 },ownerId);
 await page.mouse.move(point.x,point.y);
}

try {
 await page.goto(origin);
 await page.waitForFunction(()=>!!window.audit);
 await ownerReady('settings-panel');
 const controls = [
  ['switch','appearance','[data-toggle="showBookmarks"]'],
  ['range','appearance','[data-slider="elasticity"]'],
  ['dropdown trigger','appearance','[data-dropdown="font"] button'],
  ['action button','appearance','#reset-appearance'],
  ['color swatch','appearance','#custom-accent'],
  ['favorite star','appearance','[data-star-setting="appearance.elasticity"]'],
  ['text field','appearance','#host-tab-title'],
  ['URL field','general','#home-url'],
  ['Quick Access range','general','[data-quick-slider="appearance.elasticity"]'],
  ['shortcut button','shortcuts','[data-record="newTab"]'],
 ];
 for(const [label,section,selector] of controls){
   // Recreate each section so an edge-positioned control never leaks into the next case.
   await select('privacy');await select(section);
   const target=page.locator(selector).first();
   const initial=await target.evaluate(node=>[node.value,node.checked,node.getAttribute('aria-pressed'),node.getAttribute('aria-expanded')]);
   for(const edge of ['top','bottom']){
    await placeAtEdge(target,'settings-panel',edge,label);
    const probe=await wheel(edge==='top'?-90:90);
    assert.equal(probe.control,label,JSON.stringify(probe));
    assert.equal(probe.id,'settings-panel');
    assert(edge==='top'?probe.offset>0:probe.offset<0,`${label} / ${edge}: ${JSON.stringify(probe)}`);
    assert.equal(probe.canceled,false);
    assert.deepEqual(await target.evaluate(node=>[node.value,node.checked,node.getAttribute('aria-pressed'),node.getAttribute('aria-expanded')]),initial);
    report.controls.push({label,edge,...probe});
   }
   await settled('settings-panel');
 }
 report.checks.push('Trusted wheel pulls on both edges over all ten Settings control types without canceling the outward event or changing values');

 await select('appearance');
 const toggle=page.locator('[data-toggle="showBookmarks"]');
 const shown=await toggle.isChecked();
 await toggle.click();assert.equal(await toggle.isChecked(),!shown);
 await toggle.focus();await page.keyboard.press('Space');assert.equal(await toggle.isChecked(),shown);
 const star=page.locator('[data-star-setting="appearance.elasticity"]');
 await star.click();assert.equal(await star.getAttribute('aria-pressed'),'false');
 await star.hover();await star.click();assert.equal(await star.getAttribute('aria-pressed'),'true');
 const slider=page.locator('[data-slider="elasticity"]');
 await placeAtEdge(slider,'settings-panel','top','range');
 const bounds=await slider.boundingBox();
 const sliderState=()=>page.evaluate(()=>{const panel=document.getElementById('settings-panel'),area=audit.scrolling.areas.get(panel);return {state:area.scrollState(),seen:area.nativeObserved,active:!!audit.scrolling.rangeInteraction,applied:area.appliedOffset};});
 const trace=[await sliderState()];
 await page.mouse.move(bounds.x+bounds.width*.25,bounds.y+bounds.height/2);
 await page.mouse.down();
 trace.push(await sliderState());
 await page.mouse.move(bounds.x+bounds.width*.7,bounds.y+bounds.height/2,{steps:4});
 trace.push(await sliderState());
 assert(await page.evaluate(()=>!!audit.scrolling.rangeInteraction));
 assert.equal((await wheel(-90)).offset,0);
 trace.push(await sliderState());
 const draggedValue=await slider.inputValue();
 await page.mouse.up();
 assert.equal(await page.evaluate(()=>!!audit.scrolling.rangeInteraction),false);
 assert.equal(await slider.inputValue(),draggedValue);
 const afterDrag=await wheel(-90);
 assert(afterDrag.offset>0,JSON.stringify({afterDrag,trace,after:await sliderState()}));
 assert.equal(await slider.inputValue(),draggedValue);
 await page.mouse.move(43,bounds.y+bounds.height/2);
 assert((await wheel(-90)).offset>0);
 await page.mouse.move(bounds.x+bounds.width*.65,bounds.y+bounds.height/2);
 assert((await wheel(-90)).offset>0);
 await page.waitForFunction(()=>Number(document.querySelector('#settings-panel').dataset.elasticOffset)===0);
 await slider.press('ArrowLeft');
 assert(Number(await slider.inputValue())<Number(draggedValue));
 await slider.evaluate(node=>document.getElementById('settings-panel').scrollTop=70);
 await slider.hover();
 const start=await page.locator('#settings-panel').evaluate(panel=>panel.scrollTop);
 assert.equal((await wheel(50)).canceled,false);
 await page.waitForFunction(start=>document.getElementById('settings-panel').scrollTop===start+50,start);
 assert.equal(Number(await page.locator('#settings-panel').getAttribute('data-elastic-offset')),0);
 report.checks.push('Native slider dragging and keyboard input, immediate post-drag pull, rapid target changes, spring return and one native in-bounds scroll');

 const fonts=page.locator('.font-manager-list');
 await fonts.scrollIntoViewIfNeeded();
 const fontsId=await fonts.getAttribute('id');
 await ownerReady(fontsId);
 const panel=page.locator('#settings-panel');
 await fonts.hover();
 const outerTop=await panel.evaluate(node=>node.scrollTop);
 assert.equal((await wheel(56)).id,fontsId);
 await page.waitForFunction(id=>document.getElementById(id).scrollTop>0,fontsId);
 assert.equal(await panel.evaluate(node=>node.scrollTop),outerTop);
 report.checks.push('The nested font list scrolls under the cursor without scrolling its Settings parent');

 const dropdown=page.getByRole('combobox',{name:'General Font',exact:true});
 const previousFont=await page.evaluate(()=>audit.settings.appearance.font);
 await dropdown.click();
 const list=page.getByRole('listbox');
 await list.evaluate(node=>{node.style.maxHeight='165px';});
 const listId=await list.getAttribute('id');
 await ownerReady(listId);
 await list.locator('[role="option"]').first().hover();
 const parentBefore=await page.locator('#settings-panel').evaluate(node=>node.scrollTop);
 await wheel(80);
 await page.waitForFunction(id=>document.getElementById(id).scrollTop>0,listId);
 assert.equal(await page.locator('#settings-panel').evaluate(node=>node.scrollTop),parentBefore);
 await page.keyboard.press('End');await page.keyboard.press('Enter');
 assert(!await list.isVisible());
 assert.notEqual(await page.evaluate(()=>audit.settings.appearance.font),previousFont);

 await page.locator('#custom-accent').click();
 const dialog=page.getByRole('dialog',{name:'Custom accent color'});
 await dialog.evaluate(el=>{el.id='test-color-dialog';el.style.maxHeight='280px';});
 await ownerReady('test-color-dialog');
 for(const [selector,label] of [['.color-map','color map'],['#picker-hue','hue slider'],['#picker-hex','hex input']]){
  const target=dialog.locator(selector);
  const initial=await target.evaluate(el=>[el.value,el.getAttribute('aria-valuenow')]);
  for(const edge of ['top','bottom']){
   await placeAtEdge(target,'test-color-dialog',edge,label);
   const probe=await wheel(edge==='top'?-90:90);
   assert.equal(probe.control,label);
   assert.equal(probe.id,'test-color-dialog');
   assert(edge==='top'?probe.offset>0:probe.offset<0,`${label} / ${edge} ${JSON.stringify(probe)}`);
   assert.deepEqual(await target.evaluate(el=>[el.value,el.getAttribute('aria-valuenow')]),initial);
   assert.equal(Number(await page.locator('#settings-panel').getAttribute('data-elastic-offset')),0);
   report.controls.push({label,edge,...probe});
  }
 }
 await dialog.locator('#picker-cancel').click();
 await dialog.waitFor({state:'hidden'});
 report.checks.push('Open dropdown scrolls and selects by keyboard; scrollable color picker owns its wheel, with no background panel movement');
 assert.deepEqual(errors,[]);
 await mkdir(output,{recursive:true});
 await writeFile(`${output}/${reportName}.json`,JSON.stringify(report,null,2)+'\n');
 console.log(`${reportName}: ${report.controls.length} two-edge control probes and ${report.checks.length} browser scenarios passed`);
}finally{await browser.close();}

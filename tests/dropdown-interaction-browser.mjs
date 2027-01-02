import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {build} from 'esbuild';
import {browserPath} from './browser-path.mjs';

const [file,output]=process.argv.slice(2);
const browser=await chromium.launch({executablePath:browserPath(),chromiumSandbox:true});
let context,page;
let reducedMotion='no-preference';
const report={browser:browser.version(),matrix:[],locations:[],errors:[]};
const url=pathToFileURL(file).href;
const first=selector=>page.locator(selector).first();
const click=selector=>first(selector).click();
const combo=label=>page.getByRole('combobox',{name:label,exact:true});
async function open(trigger,keyboard=false){
 if(keyboard)await trigger.press('ArrowDown');
 else await trigger.click();
 const menu=page.locator('#'+await trigger.getAttribute('aria-controls'));
 await menu.waitFor();
 return menu;
}
async function close(menu){
 await menu.press('Escape');
 await menu.waitFor({state:'hidden'});
}
async function optionPaint(option,position){
 await option.hover(position?{position}:{});
 await option.evaluate(async row=>{
  await new Promise(resolve=>requestAnimationFrame(resolve));
  await Promise.all(row.getAnimations().map(animation=>animation.finished.catch(()=>{})));
 });
 return option.evaluate(row=>{
  const style=getComputedStyle(row);
  const sample=document.createElement('span');
  sample.style.backgroundColor='var(--raised)';
  row.append(sample);
  const hover=getComputedStyle(sample).backgroundColor;
  sample.remove();
  return {hover,background:style.backgroundColor,radius:style.borderRadius,padding:style.padding,highlighted:row.matches(':hover')};
 });
}
async function hoverOption(option,position){
 const paint=await optionPaint(option,position);
 assert(paint.highlighted,'Pointer must be on the option');
 assert.equal(paint.background,paint.hover,'Expected the shared option fill');
 return paint;
}
async function settings(appearance){
 await context?.close();
 context=await browser.newContext({offline:true,viewport:{width:1380,height:880},reducedMotion});
 await context.routeWebSocket('**/*',socket=>socket.close());
 await context.addInitScript(appearance=>{
  if(window!==top||location.protocol!=='file:'||localStorage.getItem('void-iii:settings'))return;
  localStorage.setItem('void-iii:settings',JSON.stringify({version:5,appearance,starredSettings:['appearance.pressFeedback'],scrollingWarningDismissed:true,autoUpdates:false}));
 },appearance);
 page=await context.newPage();
 page.setDefaultTimeout(8000);
 page.on('pageerror',error=>report.errors.push(error.message));
 await page.goto(url);
 await page.waitForFunction(()=>window.__VOID_APP_INITIALIZED__);
 await click('#settings-button');
 await click('[data-section=advanced]');
}
try{
 for(const theme of ['purple','midnight','light']){
  for(const [accent,pressFeedback] of [['#9b6dff','highlight'],['#9b6dff','scale'],['#ddb46a','highlight'],['#ddb46a','scale'],['#70bba0','highlight'],['#70bba0','scale']]){
   await settings({theme,accent,pressFeedback});
   const state=await page.evaluate(()=>[document.documentElement.dataset.theme,document.documentElement.style.getPropertyValue('--accent'),document.documentElement.dataset.pressFeedback]);
   assert.deepEqual(state,[theme,accent,pressFeedback]);
   for(const label of ['Server view','Transport Mode']){
    const trigger=combo(label),menu=await open(trigger);
    // Wait for the overlay to prepend its own element before exercising aliases.
    await menu.locator(':scope > .scrollbar-layer').waitFor({state:'attached'});
    const bare=menu.getByRole('option',{name:/^Bare v3/}),selected=menu.locator('[role=option][aria-selected=true]');
    const selectedPaint=await hoverOption(selected),unselectedPaint=await hoverOption(bare,{x:3,y:12});
    for(const prop of ['background','radius','padding'])assert.equal(unselectedPaint[prop],selectedPaint[prop],label+' '+prop);
    await bare.hover();
    await page.mouse.down();
    await page.waitForFunction(({id,pressFeedback})=>{
     const row=document.getElementById(id);
     if(!row?.hasAttribute('data-pressing'))return false;
     const style=getComputedStyle(row);
     if(pressFeedback==='scale')return Math.abs(Number(style.scale)-.98)<.0005;
     const probe=document.createElement('span');
     probe.style.backgroundColor='var(--press-fill)';
     row.append(probe);
     const matches=style.backgroundColor===getComputedStyle(probe).backgroundColor;
     probe.remove();return matches;
    },{id:await bare.getAttribute('id'),pressFeedback});
    if(accent==='#9b6dff'&&label==='Server view')await bare.screenshot({path:output.replace(/\.json$/,`-${theme}-${pressFeedback}.png`)});
    await page.mouse.move(2,2);
    await page.mouse.up();
    await close(menu);
    const keys=await open(trigger,true);
    await keys.press('ArrowDown');
    const active=keys.locator('[data-keyboard-active]');
    assert.equal(await active.getAttribute('id'),await keys.getAttribute('aria-activedescendant'));
    assert.equal(await active.evaluate(row=>getComputedStyle(row).outlineStyle),'solid');
    await close(keys);
    report.matrix.push({theme,accent,pressFeedback,menu:label,fill:unselectedPaint.background});
   }
  }
 }

 reducedMotion='reduce';
 await settings({theme:'midnight',pressFeedback:'scale'});
 let trigger=combo('Server view'),menu=await open(trigger);
 const target=menu.getByRole('option',{name:'Bare v3',exact:true});
 await hoverOption(target);
 await page.mouse.down();
 assert.equal(await target.evaluate(row=>getComputedStyle(row).scale),'none');
 await page.mouse.up();
 await menu.waitFor({state:'hidden'});
 assert.equal(await trigger.innerText(),'Bare v3');
 report.reducedMotion=true;
 reducedMotion='no-preference';
 await settings({theme:'purple',animationSpeed:0,pressFeedback:'scale'});
 trigger=combo('Server view');
 menu=await open(trigger);
 const zero=menu.getByRole('option',{name:'Wisp',exact:true});
 await hoverOption(zero);
 await page.mouse.down();
 assert.equal(await zero.evaluate(row=>getComputedStyle(row).scale),'none');
 await page.mouse.up();
 await menu.waitFor({state:'hidden'});
 report.zeroSpeed=true;

 async function inspectTriggers(location,scope=page){
  const triggers=scope.getByRole('combobox');
  for(const trigger of await triggers.all()){
   if(!await trigger.isVisible()||!await trigger.isEnabled())continue;
   if(!await trigger.getAttribute('aria-controls'))continue;
   const menu=await open(trigger);
   const options=menu.getByRole('option');
   for(const option of await options.all())if(await option.isEnabled())await hoverOption(option);
   report.locations.push({location,label:await trigger.getAttribute('aria-label'),options:await options.count()});
   await close(menu);
  }
 }
 for(const section of ['general','appearance','browsing','privacy','advanced']){
  await click(`[data-section="${section}"]`);
  await inspectTriggers(section,page.locator('.settings-panel'));
 }
 await inspectTriggers('Toolbar',page.locator('.toolbar'));
 await click('#quick-settings-button');
 await inspectTriggers('Quick Settings',page.locator('.quick-settings'));
 await click('#quick-settings-button');
 await click('#logs-button');
 await inspectTriggers('Logs',page.locator('#diagnostics'));
 await click('#export-log');
 await inspectTriggers('Logs export dialog',page.locator('#log-export'));
 await page.keyboard.press('Escape');
 await page.locator('#log-export').waitFor({state:'hidden'});
 await click('#close-log');
 await click('[data-section=general]');
 await click('#customize-context-menu');
 await inspectTriggers('Context menu editor',page.locator('.context-menu-editor'));
 await page.keyboard.press('Escape');
 await page.locator('.context-menu-editor').waitFor({state:'hidden'});
 await click('[data-section=appearance]');
 await click('[data-browse-fonts]');
 await inspectTriggers('Google Fonts',page.locator('.font-browser'));
 await page.keyboard.press('Escape');
 await page.locator('.font-browser').waitFor({state:'hidden'});

 const peer=await context.newPage();
 await peer.goto(url);
 await peer.waitForFunction(()=>window.__VOID_APP_INITIALIZED__);
 await page.bringToFront();
 const style=combo('Press Feedback Style');
 menu=await open(style,true);
 await menu.press('Home');
 await menu.press('Enter');
 await peer.waitForFunction(()=>document.documentElement.dataset.pressFeedback==='highlight');
 await peer.close();
 await page.reload();
 await page.waitForFunction(()=>document.documentElement.dataset.pressFeedback==='highlight');
 report.persistedAndSynced=true;
 await click('#home-button');
 await inspectTriggers('Home',page.locator('.newtab-page'));

 // Exercise disabled options and live option replacement using the same component.
 // The existing page supplies the application CSS, motion, and scrollbar manager.
 const component=await build({stdin:{contents:`import {Dropdown} from './public/components/dropdown.js';
   globalThis.dropdownTestWidget = new Dropdown(document.getElementById('dropdown-test-host'),{
    label:'Test options',value:'a',onChange:value=>{globalThis.dropdownTestChoice=value;},
    options:[{label:'Available',value:'a'},{label:'Disabled choice',value:'b',disabled:true},{label:'Next',value:'c'}]});
 `,resolveDir:new URL('..',import.meta.url).pathname},bundle:true,write:false,format:'iife'});
 await page.evaluate(()=>{
  const host=document.createElement('div');
  host.id='dropdown-test-host';
  host.style='position:fixed;top:150px;left:240px;z-index:49';
  document.body.append(host);
 });
 await page.addScriptTag({content:component.outputFiles[0].text});
 menu=await open(combo('Test options'),true);
 const disabled=menu.getByRole('option',{name:'Disabled choice'});
 const disabledPaint=await optionPaint(disabled);
 assert.equal(disabledPaint.background,'rgba(0, 0, 0, 0)');
 await page.mouse.down();
 assert.equal(await disabled.getAttribute('data-pressing'),null);
 await page.mouse.up();
 assert(await menu.isVisible());
 await menu.press('Home');
 await menu.press('ArrowDown');
 assert.equal(await menu.locator('[data-keyboard-active] .option-label').textContent(),'Next');
 const overlay=await menu.locator(':scope > .scrollbar-layer').elementHandle();
 await page.evaluate(()=>dropdownTestWidget.setOptions([{label:'New option',value:'z'},{label:'Next',value:'c'}]));
 assert(await overlay.evaluate(node=>node.isConnected));
 await hoverOption(menu.getByRole('option',{name:'New option',exact:true}));
 await menu.getByRole('option',{name:'New option',exact:true}).click();
 assert.equal(await page.evaluate(()=>dropdownTestChoice),'z');
 report.disabledAndLiveOptions=true;
 assert(report.locations.some(({label})=>label==='Quick Access Press Feedback Style'));
 assert.deepEqual(report.errors,[]);
 report.passed=true;
}finally{
 await writeFile(output,JSON.stringify(report,null,2)+'\n');
 await browser.close();
}

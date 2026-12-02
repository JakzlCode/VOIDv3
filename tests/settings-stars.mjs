import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {definitionsFor,isFavoritableSetting} from '../public/setting-definitions.js';

const browser=await chromium.launch({headless:true,executablePath:browserPath()});
const context=await browser.newContext({offline:true,viewport:{width:1440,height:960},reducedMotion:'no-preference'});
const page=await context.newPage(),results=[],errors=[];
page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push(error.message));
const file=pathToFileURL(process.cwd()+'/'+(process.env.VOID_STANDALONE_FILE||'candidates/stage5/VOID-III.html')).href;
const prefs=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('void-iii:settings')));
const section=async id=>{if(!await page.locator('.settings-nav').isVisible())await page.locator('#settings-button').click();await page.locator(`[data-section="${id}"]`).click();};
const star=id=>page.locator(`#settings-panel .configurable-setting [data-star-setting="${id}"]`);
const settle=button=>button.evaluate(async node=>{getComputedStyle(node).opacity;await Promise.all(node.getAnimations().map(animation=>animation.finished.catch(()=>{})));});
const opacity=button=>button.evaluate(node=>Number(getComputedStyle(node).opacity));
const idle=async()=>{await page.mouse.move(1400,900);await page.locator('#settings-heading').focus();};
const nearName=async button=>{
 const geometry=await button.evaluate(node=>{
  const name=node.previousElementSibling,anchor=name?.getBoundingClientRect(),bounds=node.getBoundingClientRect();
  return {name:!!name,gap:anchor?bounds.left-anchor.right:null,center:anchor?(bounds.top+bounds.bottom-anchor.top-anchor.bottom)/2:null};
 });
 assert(geometry.name);assert(geometry.gap>=6&&geometry.gap<=8,JSON.stringify(geometry));assert(Math.abs(geometry.center)<1,JSON.stringify(geometry));
};
const step=async(name,fn)=>{await fn();results.push({name,passed:true});console.log('PASS',name);};
await mkdir('test-results',{recursive:true});
try{
 await page.goto(file);await page.locator('#start-input').waitFor();
 const retained=['appearance.theme','appearance.showBookmarks','privacy.panic'];
 await page.evaluate(favorites=>{
  const saved=JSON.parse(localStorage.getItem('void-iii:settings'));
  saved.starredSettings=['about.credits','about.components','advanced.proxy','advanced.diagnostics','appearance.tabCloaking','browsing.searchEngines','browsing.bookmarks',...favorites];
  saved.appearance.theme='midnight';localStorage.setItem('void-iii:settings',JSON.stringify(saved));
 },retained);
 await page.reload();await section('general');
 await step('saved informational favorites are removed while useful favorites and preferences remain',async()=>{
  assert.deepEqual((await prefs()).starredSettings,retained);assert.equal((await prefs()).appearance.theme,'midnight');
  assert.deepEqual(await page.locator('[data-quick-row]').evaluateAll(nodes=>nodes.map(node=>node.dataset.quickRow)),retained);
 });
 await step('every category uses central eligibility and places each control star beside its name',async()=>{
  const definitions=definitionsFor(await prefs());
  for(const category of ['general','appearance','browsing','shortcuts','privacy','advanced','about']){
   await section(category);
   for(const definition of definitions.filter(item=>item.section===category)){
    assert.equal(await star(definition.id).count(),Number(isFavoritableSetting(definition)),definition.id);
    if(isFavoritableSetting(definition)&&await star(definition.id).isVisible())await nearName(star(definition.id));
   }
   if(['advanced','about'].includes(category))assert.equal(await page.locator('#settings-panel [data-star-setting]').count(),0);
  }
 });
 await step('unstarred controls fade on row hover and leave without changing control positions',async()=>{
  await section('general');await idle();const button=star('general.newTab'),row=page.locator('[data-setting-id="general.newTab"]');await settle(button);
  assert.equal(await opacity(button),0);
  const before=await row.locator('.setting-control').boundingBox(),nameBefore=await button.boundingBox();
  const sample=async action=>{
   await button.evaluate(node=>{
    window.starFrames=new Promise(resolve=>{const samples=[],start=performance.now();const tick=now=>{samples.push(Number(getComputedStyle(node).opacity));if(now-start<300)requestAnimationFrame(tick);else resolve(samples);};requestAnimationFrame(tick);});
   });
   await action();return page.evaluate(()=>window.starFrames);
  };
  const opening=await sample(()=>row.hover());assert(opening.some(value=>value>0&&value<1));assert.equal(opening.at(-1),1);
  const closing=await sample(()=>page.mouse.move(1400,900));assert(closing.some(value=>value>0&&value<1));assert.equal(closing.at(-1),0);
  assert.deepEqual(await row.locator('.setting-control').boundingBox(),before);assert.deepEqual(await button.boundingBox(),nameBefore);
 });
 await step('keyboard focus reveals unselected stars and saved favorites remain visible away from the row',async()=>{
  const button=star('general.newTab');await page.keyboard.press('Tab');await button.focus();await settle(button);assert.equal(await opacity(button),1);
  await button.press('Space');await idle();await settle(button);assert.equal(await button.getAttribute('aria-pressed'),'true');assert.equal(await opacity(button),1);
  assert((await prefs()).starredSettings.includes('general.newTab'));
  await page.keyboard.press('Tab');await button.focus();await button.press('Space');await idle();await settle(button);assert.equal(await opacity(button),0);
 });
 await step('search results keep configurable stars beside labels and omit informational stars',async()=>{
  await page.locator('#toggle-settings-search').click();await page.locator('#settings-search').fill('font size');
  const row=page.locator('#settings-search-results [data-setting-id="appearance.fontSize"]'),button=row.locator('[data-star-setting]');
  await page.mouse.move(1400,900);await settle(button);assert.equal(await opacity(button),0);
  await row.hover();await settle(button);assert.equal(await opacity(button),1);
  const positions=await row.evaluate(node=>{const label=node.querySelector('[data-search-open]').getBoundingClientRect(),star=node.querySelector('[data-star-setting]').getBoundingClientRect();return {gap:star.x-label.right,center:star.y+star.height/2-label.y-label.height/2};});
  assert(positions.gap>=6&&positions.gap<=8);assert(Math.abs(positions.center)<1);
  await button.click();await page.mouse.move(1400,900);await settle(button);assert.equal(await opacity(button),1);assert((await prefs()).starredSettings.includes('appearance.fontSize'));
  for(const query of ['About','Proxy information','Diagnostics','Tab Cloaking','Search Engines']){
   await page.locator('#settings-search').fill(query);
   const rows=await page.locator('#settings-search-results [data-result]').evaluateAll(nodes=>nodes.map(node=>({id:node.dataset.settingId,count:node.querySelectorAll('[data-star-setting]').length})));
   assert(rows.length>0);for(const result of rows)assert.equal(result.count,Number(isFavoritableSetting(definitionsFor(await prefs()).find(item=>item.id===result.id))),result.id);
  }
  await page.locator('#settings-search').fill('About & Credits');await page.locator('#settings-search-results [data-search-open]').first().click();
  assert.equal(await page.locator('[data-section=about]').getAttribute('aria-current'),'page');
 });
 await step('Quick Access stars stay beside names and shared controls and favorites synchronize',async()=>{
  await section('general');await idle();
  for(const button of await page.locator('#quick-access [data-star-setting]').all()){await settle(button);assert.equal(await opacity(button),1);await button.locator('xpath=ancestor::*[contains(@class,"quick-access-row")][1]').hover();await settle(button);assert.equal(await opacity(button),1);await nearName(button);await idle();}
  await page.locator('[data-quick-setting="appearance.showBookmarks"]').uncheck();assert.equal((await prefs()).showBookmarks,false);
  await section('appearance');assert.equal(await page.locator('[data-toggle=showBookmarks]').isChecked(),false);
  await section('general');await page.locator('#quick-access [data-star-setting="appearance.theme"]').click();
  await section('appearance');assert.equal(await star('appearance.theme').getAttribute('aria-pressed'),'false');
  await idle();await settle(star('appearance.theme'));assert.equal(await opacity(star('appearance.theme')),0);
  const before=await prefs();await page.reload();await section('general');assert.deepEqual((await prefs()).starredSettings,before.starredSettings);assert.equal((await prefs()).showBookmarks,false);
  await page.screenshot({path:'test-results/settings-stars-general.png'});
 });
 await step('touch users can see and toggle stars without hover and narrow layouts remain usable',async()=>{
  const touch=await browser.newContext({offline:true,hasTouch:true,isMobile:true,viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await touch.newPage();
  try{
   await p.goto(file);await p.locator('#quick-settings-button').tap();await p.locator('#full-settings').tap();await p.locator('[data-section=general]').tap();
   const button=p.locator('#settings-panel .configurable-setting [data-star-setting="general.newTab"]');assert.equal(await opacity(button),1);await nearName(button);await button.tap();assert.equal(await button.getAttribute('aria-pressed'),'true');
   for(const category of ['appearance','browsing','shortcuts','privacy']){
    await p.locator(`[data-section="${category}"]`).tap();
    const overflow=await p.locator('#settings-panel').evaluate(panel=>panel.scrollWidth>panel.clientWidth+1);assert.equal(overflow,false,category);
    const stars=p.locator('#settings-panel [data-star-setting]');for(const item of await stars.all())if(await item.isVisible()){assert.equal(await opacity(item),1);await nearName(item);}
   }
   await p.screenshot({path:'test-results/settings-stars-touch.png'});
  }finally{await touch.close();}
 });
 await step('reduced motion is respected and the standalone interface has no runtime errors',async()=>{
  await page.emulateMedia({reducedMotion:'reduce'});await section('general');await idle();
  const button=star('general.newTab');assert.equal(await button.evaluate(node=>getComputedStyle(node).transitionDuration),'0s');
  await page.keyboard.press('Tab');await button.focus();assert.equal(await opacity(button),1);assert.deepEqual(errors,[]);
 });
}catch(error){console.error(error.stack);results.push({name:'Harness',passed:false,error:error.stack});process.exitCode=1;await page.screenshot({path:'test-results/settings-stars-failure.png'});}
finally{await writeFile('test-results/settings-stars.json',JSON.stringify({executedAt:new Date().toISOString(),results,errors},null,2));await browser.close();}

import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const browser=await chromium.launch({headless:true,executablePath:browserPath()});
const context=await browser.newContext({offline:true,viewport:{width:1440,height:960},reducedMotion:'no-preference'});
const page=await context.newPage(),results=[],errors=[];
page.setDefaultTimeout(10000);
page.on('pageerror',error=>errors.push(error.message));
const file=pathToFileURL(process.cwd()+'/VOID-III.html').href;
const host=page.locator('.settings-search'),input=page.locator('#settings-search');
const settle=()=>host.evaluate(async node=>{
 getComputedStyle(node).width;
 await Promise.all(node.getAnimations({subtree:true}).map(animation=>animation.finished.catch(()=>{})));
});
const idle=async()=>{
 await page.mouse.move(1400,900);
 await page.locator('#settings-heading').focus();
 await page.waitForFunction(()=>document.querySelector('.settings-search').dataset.expanded==='false').catch(async error=>{
  console.error(await host.evaluate(node=>({expanded:node.dataset.expanded,hover:node.matches(':hover'),active:document.activeElement?.outerHTML.slice(0,250),query:node.querySelector('input').value})));
  throw error;
 });
 await settle();
};
const sample=async action=>{
 await host.evaluate(node=>{
  const input=node.querySelector('input'),field=node.querySelector('.settings-search-field');
  const duration=parseFloat(getComputedStyle(node).transitionDuration)*1000;
  window.searchMotionFrames=new Promise(resolve=>{
   const frames=[],start=performance.now();
   const tick=now=>{
    const css=getComputedStyle(input),bounds=node.getBoundingClientRect();
    frames.push({time:now-start,width:bounds.width,opacity:Number(css.opacity),padding:parseFloat(css.paddingInlineStart),visibility:css.visibility,fieldWidth:field.getBoundingClientRect().width});
    if(now-start<duration+180)requestAnimationFrame(tick);else resolve(frames);
   };
   requestAnimationFrame(tick);
  });
 });
 await action();
 return page.evaluate(()=>window.searchMotionFrames);
};
const step=async(name,fn)=>{
 await fn();results.push({name,passed:true});console.log('PASS',name);
};
await mkdir('test-results',{recursive:true});
try{
 await page.goto(file);
 await page.locator('#start-input').waitFor();
 await page.locator('#settings-button').click();
 await page.locator('[data-section=general]').click();
 await idle();
 await step('search width, text opacity and spacing animate in both directions from file://',async()=>{
  const closed=await host.evaluate(node=>node.getBoundingClientRect().width);
  const heading=await page.locator('.settings-title-row>h1').boundingBox();
  const icon=await page.locator('#toggle-settings-search').boundingBox();
  const opening=await sample(()=>page.mouse.move(icon.x+icon.width/2,icon.y+icon.height/2));
  const expanded=opening.at(-1).width;
  assert(expanded>closed+200);
  const closing=await sample(()=>page.mouse.move(1400,900));
  for(const [direction,frames] of [['opening',opening],['closing',closing]]){
   assert(frames.some(frame=>frame.width>closed+2&&frame.width<expanded-2),`${direction}: intermediate widths`);
   assert(frames.some(frame=>frame.opacity>0.05&&frame.opacity<0.95&&frame.visibility==='visible'),`${direction}: visible fade`);
   assert(frames.some(frame=>frame.padding>0.1&&frame.padding<2.9),`${direction}: interpolated spacing`);
   assert(frames.every(frame=>Math.abs(frame.fieldWidth-frame.width)<1),`${direction}: field follows container`);
  }
  assert(Math.abs(closing.at(-1).width-closed)<1);
  assert.equal(closing.at(-1).opacity,0);
  assert.equal(closing.at(-1).visibility,'hidden');
  assert.deepEqual(await page.locator('.settings-title-row>h1').boundingBox(),heading);
  const timing=await host.evaluate(node=>{
   const outer=getComputedStyle(node),inner=getComputedStyle(node.querySelector('input'));
   return {outerDuration:outer.transitionDuration,innerDuration:inner.transitionDuration.split(',')[0].trim(),outerEase:outer.transitionTimingFunction,innerEase:inner.transitionTimingFunction};
  });
  assert.equal(timing.outerDuration,timing.innerDuration);
  assert(timing.innerEase.startsWith(timing.outerEase));
  await writeFile('test-results/settings-search-motion-frames.json',JSON.stringify({opening,closing},null,2));
 });
 await step('hover, focus and a query hold search open; empty unfocused search closes',async()=>{
  await page.locator('#toggle-settings-search').hover();await settle();
  assert.equal(await host.getAttribute('data-expanded'),'true');
  await input.focus();await page.mouse.move(1400,900);await settle();
  assert.equal(await host.getAttribute('data-expanded'),'true');
  await input.fill('theme');await page.locator('#settings-heading').focus();await settle();
  assert.equal(await host.getAttribute('data-expanded'),'true');
  await page.locator('#clear-settings-search').click();
  await idle();assert.equal(await host.getAttribute('data-expanded'),'false');
  await page.locator('#toggle-settings-search').focus();await page.keyboard.press('Tab');
  assert(await input.evaluate(node=>node===document.activeElement));
  await idle();
 });
 await step('an interrupted closing transition reverses without hiding text or jumping width',async()=>{
  await page.locator('#toggle-settings-search').hover();await settle();
  const icon=await page.locator('#toggle-settings-search').boundingBox();
  const frames=await sample(async()=>{
   await page.mouse.move(1400,900);
   await page.waitForFunction(()=>{
    const node=document.querySelector('.settings-search');
    return node.dataset.expanded==='false'&&parseFloat(getComputedStyle(node).width)<430;
   });
   await page.mouse.move(icon.x+icon.width/2,icon.y+icon.height/2);
  });
  assert.equal(await host.getAttribute('data-expanded'),'true');
  assert.equal(frames.at(-1).opacity,1);
  assert(frames.every(frame=>frame.visibility==='visible'));
  assert(frames.some(frame=>frame.width<frames[0].width-10));
  await idle();
 });
 await step('Quick Access follows every regular General setting with shared section spacing',async()=>{
  const layout=await page.locator('#settings-panel').evaluate(panel=>{
   const quick=panel.querySelector('#quick-access');
   const regular=[...panel.children].filter(node=>node!==quick&&node.tagName!=='H1');
   const previous=quick.previousElementSibling;
   return {last:panel.lastElementChild===quick,afterAll:regular.every(node=>Boolean(node.compareDocumentPosition(quick)&Node.DOCUMENT_POSITION_FOLLOWING)),gap:quick.querySelector('h2').getBoundingClientRect().top-previous.getBoundingClientRect().bottom,expected:parseFloat(getComputedStyle(quick).paddingTop),heading:quick.querySelector('h2').textContent};
  });
  assert(layout.last&&layout.afterAll);
  assert.equal(layout.heading,'Quick Access');assert(layout.expected>=16);
  assert(Math.abs(layout.gap-layout.expected)<1);
 });
 await step('moved Quick Access controls, stars and saved preferences stay synchronized',async()=>{
  await page.locator('[data-section=appearance]').click();
  await page.locator('#settings-panel [data-star-setting="appearance.theme"]').focus();await page.locator('#settings-panel [data-star-setting="appearance.theme"]').click();
  await page.locator('[data-section=general]').click();
  await page.getByRole('combobox',{name:'Quick Access Theme',exact:true}).click();
  await page.getByRole('option',{name:'Midnight',exact:true}).click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'midnight');
  await page.reload();await page.locator('#settings-button').click();
  await page.locator('[data-section=general]').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'midnight');
  assert(await page.locator('#quick-access [data-quick-row="appearance.theme"]').isVisible());
  assert.equal(await page.locator('#settings-panel').evaluate(panel=>panel.lastElementChild.id),'quick-access');
  await page.locator('#quick-access [data-star-setting="appearance.theme"]').click();
  await page.locator('[data-section=appearance]').click();
  assert.equal(await page.locator('#settings-panel [data-star-setting="appearance.theme"]').getAttribute('aria-pressed'),'false');
 });
 await step('system and application reduced-motion preferences disable search transitions',async()=>{
  await page.emulateMedia({reducedMotion:'reduce'});await idle();
  const durations=()=>host.evaluate(node=>[node,node.querySelector('input'),node.querySelector('.settings-search-field')].map(element=>getComputedStyle(element).transitionDuration));
  assert((await durations()).every(value=>value==='0s'));
  await page.locator('#toggle-settings-search').hover();await idle();
  await page.locator('#toggle-settings-search').focus();await page.keyboard.press('Tab');
  assert(await input.evaluate(node=>node===document.activeElement));await idle();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('[data-toggle=reduceMotion]').check();
  assert((await durations()).every(value=>value==='0s'));
  await page.locator('#toggle-settings-search').hover();await idle();
  assert.deepEqual(errors,[]);
 });
}catch(error){
 results.push({name:'Harness',passed:false,error:error.stack});console.error(error.stack);process.exitCode=1;
 await page.screenshot({path:'test-results/settings-search-motion-failure.png'});
}finally{
 await writeFile('test-results/settings-search-motion.json',JSON.stringify({executedAt:new Date().toISOString(),results,errors},null,2));
 await browser.close();
}

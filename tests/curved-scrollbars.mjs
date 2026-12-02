// Reference geometry: cbolson, MIT; see licenses/standalone/cbolson-scrollbar-LICENSE.txt.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const label=process.env.VOID_SCROLL_BROWSER||'chromium',results=[],errors=[];
const browser=await chromium.launch({headless:true,executablePath:browserPath()});
const context=await browser.newContext({offline:true,viewport:{width:1440,height:1000},reducedMotion:'no-preference',hasTouch:true});
const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',error=>errors.push(error.message));
await mkdir('test-results',{recursive:true});
const step=async(name,fn)=>{await fn();results.push({name,passed:true});console.log('PASS',label,name);};
const file=pathToFileURL(process.cwd()+'/VOID-III.html').href;
const section=async id=>{if(!await page.locator('.settings-nav').isVisible())await page.locator('#settings-button').click();await page.locator(`[data-section=${id}]`).click();};
const fixture=id=>page.locator(`#curve-${id}`);
const layer=id=>page.locator(`[data-scroll-owner="curve-${id}"]`);
const resting=(w,h,r)=>`M ${w-7} ${Math.max(7,r)} L ${w-7} ${h-Math.max(7,r)}`;
const point=async(id,offset)=>fixture(id).evaluate((node,offset)=>{const svg=node.ownerDocument.querySelector(`[data-scroll-owner="${node.id}"] svg`),rect=svg.getBoundingClientRect(),path=svg.querySelector('.scrollbar-rail'),point=path.getPointAtLength(offset==='end'?path.getTotalLength():offset);return {x:rect.left+point.x*rect.width/svg.viewBox.baseVal.width,y:rect.top+point.y*rect.height/svg.viewBox.baseVal.height};},offset);
try{
 await page.goto(file);await page.locator('#start-input').waitFor();
 await step('application panels use one SVG overlay without native duplication',async()=>{
  await section('appearance');await page.waitForFunction(()=>document.querySelector('[data-scroll-owner="settings-panel"]')?.hidden===false);
  assert.equal(await page.locator('#settings-panel').evaluate(node=>getComputedStyle(node).scrollbarWidth),'none');assert.equal(await page.locator('[data-scroll-owner="settings-panel"]').count(),1);
  await page.getByRole('combobox',{name:'General Font',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.dropdown-menu')?.dataset.scrollY==='true');
  assert.doesNotMatch(await page.locator('.dropdown-menu .scrollbar-track').first().getAttribute('d'),/A/);
  assert(await page.locator('.dropdown-menu .scrollbar-thumb').first().evaluate(node=>node.getAttribute('d')===node.parentElement.querySelector('.scrollbar-track').getAttribute('d')&&parseFloat(node.getAttribute('stroke-dasharray'))>0));
  await page.keyboard.press('Escape');await page.locator('.dropdown-menu').waitFor({state:'detached'});await page.locator('#home-button').click();await page.waitForTimeout(350);
 });
 await page.evaluate(()=>{
  const stage=document.createElement('div');stage.id='curved-stage';stage.style.cssText='position:fixed;left:260px;top:130px;display:flex;gap:30px;z-index:75';
  for(const radius of [50,20]){const node=document.createElement('section');node.id=`curve-${radius}`;node.dataset.scrollArea='';node.setAttribute('aria-label',`Radius ${radius}`);node.style.cssText=`width:300px;height:500px;border:1px solid var(--border);border-radius:${radius}px;overflow:auto;padding:25px;background:var(--surface);color:var(--text)`;node.innerHTML=`<h2>Radius ${radius}px</h2>`+Array.from({length:24},(_,i)=>`<p style="height:70px;margin:0">Scrollable content ${i+1}</p>`).join('');stage.append(node);}
  document.body.append(stage);
 });
 await page.waitForFunction(()=>document.querySelector('#curve-50')?.dataset.scrollY==='true');
 await step('rounded containers retain their shapes while normal tracks stay on the side',async()=>{
  for(const radius of [50,20]){const info=await fixture(radius).evaluate(node=>({w:node.clientWidth,h:node.clientHeight,r:getComputedStyle(node).borderTopRightRadius,d:node.ownerDocument.querySelector(`[data-scroll-owner="${node.id}"] .scrollbar-track`).getAttribute('d')}));assert.equal(info.r,`${radius}px`);assert.equal(info.d,resting(info.w,info.h,radius));assert.doesNotMatch(info.d,/A|Q/);}
  await page.screenshot({path:`test-results/curved-${label}-top.png`});
 });
 await step('the continuous SVG thumb follows the exact track at top, middle and bottom positions',async()=>{
  for(const radius of [50,20])for(const ratio of [0,.5,1]){
   await fixture(radius).evaluate((node,ratio)=>node.scrollTop=(node.scrollHeight-node.clientHeight)*ratio,ratio);await page.waitForTimeout(55);
   const info=await fixture(radius).evaluate(node=>{const rail=node.ownerDocument.querySelector(`[data-scroll-owner="${node.id}"] .scrollbar-track`),thumb=node.ownerDocument.querySelector(`[data-scroll-owner="${node.id}"] .scrollbar-thumb`),start=Number(thumb.dataset.start),length=Number(thumb.dataset.length),a=rail.getPointAtLength(start),b=rail.getPointAtLength(start+length),first=thumb.getPointAtLength(start),last=thumb.getPointAtLength(start+length),box=thumb.getBBox();return {same:thumb.getAttribute('d')===rail.getAttribute('d'),dash:parseFloat(thumb.getAttribute('stroke-dasharray')),offset:Number(thumb.getAttribute('stroke-dashoffset')),error:Math.max(Math.hypot(a.x-first.x,a.y-first.y),Math.hypot(b.x-last.x,b.y-last.y)),width:box.width,start,length,trackLength:rail.getTotalLength()};});
   assert(info.same);assert.equal(info.dash,info.length);assert.equal(info.offset,-info.start);assert(info.error<.003);assert(info.width<.02);
   if(ratio===1)assert(Math.abs(info.start+info.length-info.trackLength)<.01);
  }
  await page.screenshot({path:`test-results/curved-${label}-bottom.png`});
 });
 await step('horizontal pointer movement does not move a normal vertical thumb',async()=>{
  for(const radius of [50,20]){
   await fixture(radius).evaluate(node=>node.scrollTop=node.scrollHeight);await page.waitForTimeout(60);const end=await point(radius,'end'),before=await fixture(radius).evaluate(node=>node.scrollTop);
   await page.mouse.move(end.x,end.y);await page.mouse.down();await page.mouse.move(end.x+7,end.y,{steps:8});await page.mouse.up();
   const after=await fixture(radius).evaluate(node=>node.scrollTop);assert(Math.abs(before-after)<1,`radius ${radius}: ${before} -> ${after}`);
  }
 });
 await step('thumb dragging and keyboard Home/End preserve accurate navigation',async()=>{
  const hit=layer(50).locator('.scrollbar-hit[aria-orientation=vertical]');await hit.focus();await hit.press('Home');assert.equal(await fixture(50).evaluate(node=>node.scrollTop),0);await hit.press('End');assert(await fixture(50).evaluate(node=>Math.abs(node.scrollTop-node.scrollHeight+node.clientHeight)<1));
  const end=await point(50,'end'),top=await point(50,0);await page.mouse.move(end.x,end.y);await page.mouse.down();await page.mouse.move(top.x,top.y,{steps:16});await page.mouse.up();assert.equal(await fixture(50).evaluate(node=>Math.round(node.scrollTop)),0);
 });
 await step('unequal elliptical radii and transformed containers keep correct path geometry',async()=>{
  await fixture(20).evaluate(node=>{node.style.borderRadius='20px 60px 25px 10px / 20px 45px 50px 10px';node.style.transform='scale(.9)';});await page.waitForFunction(()=>{const node=document.querySelector('#curve-20');return document.querySelector('[data-scroll-owner="curve-20"] .scrollbar-track').getAttribute('d')===`M ${node.clientWidth-7} 45 L ${node.clientWidth-7} ${node.clientHeight-50}`;});
  await fixture(20).evaluate(node=>node.scrollTop=node.scrollHeight);await page.waitForTimeout(60);const end=await point(20,'end');await page.mouse.move(end.x,end.y);await page.mouse.down();await page.mouse.move(end.x,end.y-50,{steps:6});await page.mouse.up();assert(await fixture(20).evaluate(node=>node.scrollTop<node.scrollHeight-node.clientHeight-10));
 });
 await step('ResizeObserver updates track and thumb without rebuilding SVG nodes',async()=>{
  const previous=await layer(50).locator('.scrollbar-thumb').first().evaluate(node=>Number(node.dataset.base));
  await fixture(50).evaluate(node=>{window.curveSvg=node.ownerDocument.querySelector(`[data-scroll-owner="${node.id}"] svg`);window.curveTrack=node.ownerDocument.querySelector(`[data-scroll-owner="${node.id}"] .scrollbar-track`);node.style.width='360px';node.style.height='450px';node.style.borderRadius='70px';node.insertAdjacentHTML('beforeend','<div style="height:2000px">Extra content</div>');});
  await page.waitForFunction(()=>{const node=document.querySelector('#curve-50');return document.querySelector('[data-scroll-owner="curve-50"] .scrollbar-track').getAttribute('d')===`M ${node.clientWidth-7} 70 L ${node.clientWidth-7} ${node.clientHeight-70}`;});
  const info=await fixture(50).evaluate(node=>({same:window.curveSvg===node.ownerDocument.querySelector(`[data-scroll-owner="${node.id}"] svg`)&&window.curveTrack===node.ownerDocument.querySelector(`[data-scroll-owner="${node.id}"] .scrollbar-track`),layers:node.ownerDocument.querySelectorAll(`[data-scroll-owner="${node.id}"]`).length,base:Number(node.ownerDocument.querySelector(`[data-scroll-owner="${node.id}"] .scrollbar-thumb`).dataset.base)}));assert(info.same);assert.equal(info.layers,1);assert(info.base<previous*.65);
 });
 await step('browser wheel input visibly bends both edges, reverses immediately, and springs back',async()=>{
  for(const direction of [-1,1]){
   await fixture(50).evaluate((node,direction)=>node.scrollTo({top:direction<0?0:node.scrollHeight,behavior:'instant'}),direction);
   const rect=await fixture(50).boundingBox();await page.mouse.move(rect.x+120,rect.y+120);
   const before=await fixture(50).locator('h2').evaluate(node=>node.getBoundingClientRect().top);
   await page.mouse.wheel(0,direction*120);
   await page.waitForFunction(direction=>Number(document.querySelector('#curve-50').dataset.elasticOffset)*direction< -1,direction);
   const pull=await fixture(50).evaluate(node=>({offset:Number(node.dataset.elasticOffset),translate:node.querySelector('h2').style.translate,top:node.querySelector('h2').getBoundingClientRect().top,driver:node.dataset.elasticDriver,rail:node.ownerDocument.querySelector(`[data-scroll-owner="${node.id}"] .scrollbar-track`).getAttribute('d')}));
   assert.equal(pull.driver,'wheel');assert(pull.offset*direction<0);assert(pull.translate);assert((pull.top-before)*direction<0);assert.match(pull.rail,/A/);
   // An inward wheel crosses the finite visible stretch and moves real content
   // during that same event, without waiting for the return animation.
   await page.mouse.wheel(0,-direction*180);
   await page.waitForFunction(direction=>{const node=document.querySelector('#curve-50');return Number(node.dataset.elasticOffset)===0&&(direction<0?node.scrollTop>60:node.scrollTop<node.scrollHeight-node.clientHeight-60);},direction);
   assert.equal(await fixture(50).locator('h2').evaluate(node=>node.style.translate),'');
   await fixture(50).evaluate((node,direction)=>node.scrollTo({top:direction<0?0:node.scrollHeight,behavior:'instant'}),direction);
   await page.mouse.wheel(0,direction*120);
   await page.waitForFunction(direction=>Number(document.querySelector('#curve-50').dataset.elasticOffset)*direction< -1,direction);
   await page.waitForFunction(()=>Number(document.querySelector('#curve-50').dataset.elasticOffset)===0,null,{timeout:2500});
   assert.equal(await fixture(50).locator('h2').evaluate(node=>node.style.translate),'');assert.doesNotMatch(await layer(50).locator('.scrollbar-track').first().getAttribute('d'),/A/);
  }
 });
 await step('synthetic touch holds the same curved geometry until an explicit release',async()=>{
  await fixture(50).evaluate(node=>{node.scrollTop=0;for(const [type,y] of [['touchstart',100],['touchmove',160]]){const event=new Event(type,{bubbles:true,cancelable:true});Object.defineProperty(event,'touches',{value:[{identifier:1,clientX:20,clientY:y}]});if(!node.dispatchEvent(event))throw new Error('Content touch input must remain passive');}});
  await page.waitForFunction(()=>Number(document.querySelector('#curve-50').dataset.elasticOffset)>0);
  const state=await fixture(50).evaluate(node=>({offset:Number(node.dataset.elasticOffset),translate:node.querySelector('h2').style.translate,driver:node.dataset.elasticDriver}));assert.equal(state.driver,'touch');assert(state.offset>0);assert(state.translate);assert.match(await layer(50).locator('.scrollbar-track').first().getAttribute('d'),/A/);
  await fixture(50).evaluate(node=>{const event=new Event('touchend',{bubbles:true});Object.defineProperty(event,'touches',{value:[]});node.dispatchEvent(event);});
  await page.waitForFunction(()=>Number(document.querySelector('#curve-50').dataset.elasticOffset)===0,null,{timeout:2500});assert.equal(await fixture(50).locator('h2').evaluate(node=>node.style.translate),'');
  await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(50);await fixture(50).dispatchEvent('wheel',{deltaY:-120,cancelable:true,bubbles:true});await page.waitForTimeout(20);assert.equal(await fixture(50).evaluate(node=>Number(node.dataset.elasticOffset)),0);await page.emulateMedia({reducedMotion:'no-preference'});
 });
 await step('horizontal scrolling keeps its own straight, usable thumb',async()=>{
  await fixture(20).evaluate(node=>{node.style.transform='none';node.style.width='340px';node.style.height='180px';node.style.borderRadius='30px';node.style.overflowY='hidden';node.style.overflowX='auto';node.innerHTML='<div style="width:2000px;height:65px">Horizontal content</div>';});
  await page.waitForFunction(()=>document.querySelector('#curve-20')?.dataset.scrollX==='true');const hit=layer(20).locator('.scrollbar-hit[aria-orientation=horizontal]');await hit.focus();await hit.press('End');assert(await fixture(20).evaluate(node=>Math.abs(node.scrollLeft-node.scrollWidth+node.clientWidth)<1));
  const tracks=await layer(20).locator('.scrollbar-track').all();assert.doesNotMatch(await tracks[1].getAttribute('d'),/A/);
 });
 await step('theme colors adapt and closed panels release overlays with no idle polling',async()=>{
  await page.screenshot({path:`test-results/curved-${label}-variants.png`});await page.locator('#curved-stage').evaluate(node=>node.remove());await page.waitForTimeout(100);
  await section('appearance');for(const theme of ['light','midnight','purple']){await page.locator(`[data-theme-choice=${theme}]`).click();assert.equal(await page.locator('[data-scroll-owner="settings-panel"]').count(),1);}
  await page.waitForTimeout(600);await page.evaluate(()=>{const request=requestAnimationFrame;window.scrollFrames=0;window.requestAnimationFrame=callback=>{window.scrollFrames++;return request(callback);};});await page.waitForTimeout(650);assert(await page.evaluate(()=>window.scrollFrames)<5);assert.deepEqual(errors,[]);
  assert.equal(await page.locator(`meta[name="${String.fromCharCode(110,102,109,115)}"]`).count(),1);assert.equal(await page.title(),'VOID III');
 });
}catch(error){console.error(error.stack);results.push({name:'Harness',passed:false,error:error.stack});process.exitCode=1;await page.screenshot({path:`test-results/curved-${label}-failure.png`});}
finally{await writeFile(`test-results/curved-${label}.json`,JSON.stringify({browser:label,executable:browserPath(),version:browser.version(),userAgent:await page.evaluate(()=>navigator.userAgent).catch(()=>null),mode:'direct file://; isolated offline profile; browser wheel input and explicitly synthetic touch events',results,errors},null,2));await browser.close();}

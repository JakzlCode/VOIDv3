import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {relative,dirname,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {stage6Sources,referencePath,referenceHash} from './stage6-scrolling-reference.mjs';
const {PNG}=createRequire(import.meta.url)('playwright-core/lib/utilsBundle');
const reference=await stage6Sources(),entry="export {initializeScrolling,ScrollArea} from './public/scrolling.js';export {createPageScrolling} from './public/page-scrolling.js';";
async function bundle(original){return(await build({stdin:{contents:entry,resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'VoidScroll',write:false,metafile:true,plugins:original?[{name:'actual-stage6-2-source',setup(api){api.onLoad({filter:/\/public\/.*\.js$/},args=>{const name=relative(process.cwd(),args.path),contents=reference.get(name);assert.notEqual(contents,undefined,'Untraced scrolling dependency '+name);return{contents,loader:'js',resolveDir:dirname(args.path)};});}}]:[]}));}
const before=await bundle(true),after=await bundle(false),versions={reference:{js:before.outputFiles[0].text,css:reference.get('public/scrolling.css'),siteCSS:reference.get('public/page-scrolling.css')},restored:{js:after.outputFiles[0].text,css:await readFile('public/scrolling.css','utf8'),siteCSS:await readFile('public/page-scrolling.css','utf8')}};
const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()}),errors=[];
const report={browser:browser.version(),referencePath,referenceHash,controlledFixtures:true,controlledClocks:true,physicalTrackpadTested:false,passed:[],comparisons:[],sourceGraph:Object.keys(after.metafile.inputs)};
const output=process.env.VOID_STAGE6_RESTORE_OUTPUT;if(output)await mkdir(output,{recursive:true});
const look={customScrollbars:true,elasticScrolling:true,elasticity:100,bouncebackStrength:120,motion:true,animationSpeed:90,radius:12};
const html='<!doctype html><style>*{box-sizing:border-box}html,body{margin:0;background:#100d18;color:white}body{padding:120px 80px}#panel{width:320px;height:240px;overflow:auto;border-radius:24px;background:#211b32}.spacer{height:1800px}:root{--faint:#ea9333;--muted:#ea9333;--border:#393047;--accent-ink:#ea9333;--hover-time:140ms;--ease:ease}</style><section id="panel" class="settings-panel" tabindex="0"><div class="spacer">Scrollable page</div></section>';
async function fixture(version,mode,frozen=false){
 const context=await browser.newContext({offline:true,viewport:{width:800,height:700},hasTouch:true}),page=await context.newPage();page.setDefaultTimeout(7000);page.on('pageerror',e=>errors.push(e.message));
 if(frozen){const time=new Date('2026-11-17T12:00:00Z');await page.clock.install({time:new Date(time.getTime()-1000)});await page.clock.pauseAt(time);}
 await page.setContent(html);await page.evaluate(()=>{document.documentElement.style.setProperty('overscroll-behavior','none','important');document.body.style.setProperty('overscroll-behavior','none','important');});if(mode==='ui')await page.addStyleTag({content:versions[version].css});await page.addScriptTag({content:versions[version].js});
 await page.evaluate(({mode,look,css})=>{window.look=look;
  if(mode==='ui'){window.manager=VoidScroll.initializeScrolling(()=>look);window.ownerManager=manager;}
  else window.manager=VoidScroll.createPageScrolling({enabled:true,...look},{css,createArea:(node,owner)=>{window.ownerManager=owner;return new VoidScroll.ScrollArea(node,owner);}});
  window.setLook=next=>{Object.assign(look,next);if(mode==='ui')manager.update();else manager.update({enabled:true,...look});};
 },{mode,look:{...look},css:versions[version].siteCSS});
 if(frozen)await page.clock.runFor(80);await page.waitForFunction(()=>document.querySelector('#panel').dataset.scrollReady==='true');return page;
}
async function snapshot(page){return page.evaluate(()=>{
 const node=document.querySelector('#panel'),area=ownerManager.areas.get(node),item=area.axes.y,rect=area.layer.getBoundingClientRect();
 return{position:node.scrollTop,offset:area.offset,appliedOffset:area.appliedOffset,rubber:{offset:area.rubber.offset,velocity:area.rubber.velocity,state:area.rubber.state,held:area.rubber.held,releaseAt:area.rubber.releaseAt},rail:item.rail.getAttribute('d'),thumb:item.thumb.getAttribute('d'),dash:item.thumb.getAttribute('stroke-dasharray'),dashOffset:item.thumb.getAttribute('stroke-dashoffset'),hit:item.hit.getAttribute('d'),layerTranslate:area.layer.style.translate,layerRect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},clip:area.layer.style.clipPath,metrics:{...item.metrics},contentTranslate:node.querySelector('.spacer').style.translate,cap:getComputedStyle(item.thumb).strokeLinecap,stroke:getComputedStyle(item.thumb).stroke,strokeWidth:getComputedStyle(item.thumb).strokeWidth,driver:node.dataset.elasticDriver,nativeCapable:CSS.supports('-webkit-overflow-scrolling','touch')};
 });}
const record=name=>{report.passed.push(name);console.log('PASS',name);};
async function visual(mode){
 const pages={reference:await fixture('reference',mode,true),restored:await fixture('restored',mode,true)},states=[];
 try{
  async function compare(label,images=false){const a=await snapshot(pages.reference),b=await snapshot(pages.restored);assert.deepEqual(b,a,label+' state must match Stage 6-2');assert.equal(b.cap,'round');let pixelsIdentical;
   if(images){const pngs={};for(const [version,page]of Object.entries(pages)){pngs[version]=await page.screenshot({animations:'disabled'});if(output)await writeFile(resolve(output,mode+'-'+label+'-'+version+'.png'),pngs[version]);}pixelsIdentical=PNG.sync.read(pngs.reference).data.equals(PNG.sync.read(pngs.restored).data);assert(pixelsIdentical,label+' must match Stage 6-2 pixels');}
   states.push({label,state:b,pixelsIdentical});return b;}
  await compare('normal-top',true);
  for(const [label,position]of [['normal-middle',700],['normal-bottom',1560]]){for(const page of Object.values(pages)){await page.locator('#panel').evaluate((node,position)=>{node.scrollTop=position;ownerManager.schedule();},position);await page.clock.runFor(32);}await compare(label,true);}
  for(const boundary of ['top','bottom']){
   for(const page of Object.values(pages)){await page.locator('#panel').evaluate((node,boundary)=>{node.scrollTop=boundary==='top'?0:node.scrollHeight-node.clientHeight;ownerManager.schedule();},boundary);await page.clock.runFor(32);await page.mouse.move(180,210);await page.mouse.wheel(0,boundary==='top'?-50:50);await page.waitForFunction(()=>ownerManager.areas.get(document.querySelector('#panel')).rubber.offset!==0);await page.clock.runFor(16);}
   await compare(boundary+'-small',true);
   for(const page of Object.values(pages)){await page.mouse.wheel(0,boundary==='top'?-1200:1200);await page.clock.runFor(16);}const max=await compare(boundary+'-large',true);let returning=false;
   for(const step of [16,32,64,128,256,1024]){for(const page of Object.values(pages))await page.clock.runFor(step);const value=await snapshot(pages.restored),save=!returning&&Math.abs(value.offset)>0&&Math.abs(value.offset)<Math.abs(max.offset);await compare(boundary+'-return-'+step,save);if(save)returning=true;}
   assert(returning);assert.equal((await snapshot(pages.restored)).offset,0);await compare(boundary+'-settled',true);
  }
  report.comparisons.push({mode,states});record(mode+' pixel-identical normal/top/bottom/large/return states and exact timing, geometry and displacement');
 }finally{for(const page of Object.values(pages))await page.context().close();}
}
async function interaction(page){
 const hit=page.locator('[data-scroll-owner="panel"] [aria-orientation="vertical"]');
 await hit.focus();await page.keyboard.press('End');await page.waitForFunction(()=>document.querySelector('#panel').scrollTop===1560);await page.keyboard.press('Home');await page.waitForFunction(()=>document.querySelector('#panel').scrollTop===0&&ownerManager.areas.get(document.querySelector('#panel')).axes.y.metrics.start===0);
 const middle=await hit.evaluate(path=>{const area=ownerManager.areas.get(document.querySelector('#panel')),point=path.getPointAtLength(area.axes.y.metrics.start+area.axes.y.metrics.size/2).matrixTransform(path.getScreenCTM());return{x:point.x,y:point.y};});
 await page.mouse.move(middle.x,middle.y);await page.mouse.down();await page.waitForFunction(()=>!!ownerManager.areas.get(document.querySelector('#panel')).drag);await page.mouse.move(middle.x,280,{steps:8});await page.mouse.up();await page.waitForFunction(()=>document.querySelector('#panel').scrollTop>700);
 const afterDrag=await page.locator('#panel').evaluate(n=>n.scrollTop);
 const track=await hit.evaluate(path=>{const p=path.getPointAtLength(path.getTotalLength()*.15).matrixTransform(path.getScreenCTM());return{x:p.x,y:p.y};});await page.mouse.click(track.x,track.y);await page.waitForTimeout(30);const afterTrackClick=await page.locator('#panel').evaluate(n=>n.scrollTop);
 await hit.focus();await page.keyboard.press('Home');await page.mouse.move(180,210);await page.mouse.wheel(0,100);await page.waitForFunction(()=>document.querySelector('#panel').scrollTop===100);await page.mouse.wheel(0,-100);await page.waitForFunction(()=>document.querySelector('#panel').scrollTop===0);
 return{afterDrag,afterTrackClick};
}
async function live(mode){
 const pages={reference:await fixture('reference',mode),restored:await fixture('restored',mode)};
 try{
  const outcomes={};for(const [version,page]of Object.entries(pages))outcomes[version]=await interaction(page);assert.deepEqual(outcomes.restored,outcomes.reference);report[mode+'Interactions']=outcomes;record(mode+' identical live keyboard, thumb capture/drag, rail-click outcome and native wheel reversal');
  for(const page of Object.values(pages)){
   await page.locator('#panel').evaluate(node=>{node.scrollTop=500;node.insertAdjacentHTML('beforeend','<section id="nested" class="settings-panel" style="height:100px;overflow:auto"><div style="height:900px"></div></section>');});await page.locator('#nested').scrollIntoViewIfNeeded();await page.waitForFunction(()=>document.querySelector('#nested').dataset.scrollReady==='true');
   await page.locator('#nested').evaluate(node=>{node.scrollTop=100;});await page.locator('#nested').hover();await page.mouse.wheel(0,80);await page.waitForFunction(()=>document.querySelector('#nested').scrollTop===180);
   await page.evaluate(()=>setLook({elasticScrolling:false}));await page.waitForFunction(()=>!ownerManager.areas.get(document.querySelector('#panel')).nativeBounceEnabled());
   await page.evaluate(()=>setLook({elasticScrolling:true,motion:false}));await page.waitForFunction(()=>!ownerManager.areas.get(document.querySelector('#panel')).nativeBounceEnabled());
   await page.evaluate(()=>manager.destroy());assert.equal(await page.locator('.scrollbar-layer').count(),0);
  }
  record(mode+' nested scrolling, original Off/Reduced Motion behavior and complete overlay cleanup');
 }finally{for(const page of Object.values(pages))await page.context().close();}
}
try{
 for(const mode of ['ui','site']){await visual(mode);await live(mode);}assert.deepEqual(errors,[]);
 if(process.env.VOID_STAGE6_RESTORE_REPORT)await writeFile(process.env.VOID_STAGE6_RESTORE_REPORT,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({browser:report.browser,passed:report.passed.length}));
}finally{await browser.close();}

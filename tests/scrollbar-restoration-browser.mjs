import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,relative,dirname} from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {referenceSources,referencePath,referenceHash} from './scrollbar-reference.mjs';
const {PNG}=createRequire(import.meta.url)('playwright-core/lib/utilsBundle');
const reference=await referenceSources(),entry="export {initializeScrolling,ScrollArea} from './public/scrolling.js';export {createPageScrolling} from './public/page-scrolling.js';";
async function bundle(original){return (await build({stdin:{contents:entry,resolveDir:process.cwd()},bundle:true,format:'iife',globalName:'VoidScroll',write:false,plugins:original?[{name:'original-embedded-source',setup(api){api.onLoad({filter:/\/public\/.*\.js$/},args=>{const text=reference.get(relative(process.cwd(),args.path));return text===undefined?undefined:{contents:text,loader:'js',resolveDir:dirname(args.path)};});}}]:[]})).outputFiles[0].text;}
const versions={reference:{js:await bundle(true),css:reference.get('public/scrolling.css'),siteCSS:reference.get('public/page-scrolling.css')},restored:{js:await bundle(false),css:await readFile('public/scrolling.css','utf8'),siteCSS:await readFile('public/page-scrolling.css','utf8')}};
const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
const errors=[];
const output=process.env.VOID_RESTORATION_OUTPUT;if(output)await mkdir(output,{recursive:true});
const report={browser:browser.version(),referencePath,referenceHash,controlledFixtures:true,controlledClockVisualComparison:true,physicalTrackpadTested:false,passed:[],comparisons:[]};
const look={customScrollbars:true,elasticScrolling:true,elasticMode:'mouse',elasticity:130,bouncebackStrength:45,motion:true,animationSpeed:90,radius:12};
const html='<!doctype html><style>*{box-sizing:border-box}html,body{margin:0;background:#100d18;color:white}body{padding:120px 80px}#panel{width:320px;height:240px;overflow:auto;position:relative;border-radius:24px;background:#211b32;overscroll-behavior:contain}.spacer{height:1800px}:root{--faint:#ea9333;--muted:#ea9333;--border:#393047;--accent-ink:#ea9333;--hover-time:140ms;--ease:ease}</style><section id="panel" class="settings-panel" tabindex="0"><div class="spacer">Scrollable page</div></section>';
async function fixture(version,mode,frozen=false){
 const ctx=await browser.newContext({offline:true,viewport:{width:800,height:700}});const page=await ctx.newPage();page.setDefaultTimeout(7000);page.on('pageerror',e=>errors.push(e.message));
 if(frozen){const time=new Date('2026-11-15T12:00:00Z');await page.clock.install({time});await page.clock.pauseAt(time);}
 await page.setContent(html);if(mode==='ui')await page.addStyleTag({content:versions[version].css});await page.addScriptTag({content:versions[version].js});
 await page.evaluate(({mode,look,css})=>{
  window.look=look;
  if(mode==='ui')window.manager=VoidScroll.initializeScrolling(()=>look);
  else window.manager=VoidScroll.createPageScrolling({enabled:true,...look},{css,createArea:(node,owner)=>{window.ownerManager=owner;return new VoidScroll.ScrollArea(node,owner);}});
  if(mode==='ui')window.ownerManager=manager;
  window.setLook=next=>{Object.assign(look,next);if(mode==='ui')manager.update();else manager.update({enabled:true,...look});};
 },{mode,look:{...look},css:versions[version].siteCSS});
 if(frozen)await page.clock.runFor(80);await page.waitForFunction(()=>document.querySelector('#panel').dataset.scrollReady==='true');return page;
}
async function sample(page){return page.evaluate(()=>{
 const node=document.querySelector('#panel'),area=ownerManager.areas.get(node),item=area.axes.y,rect=area.layer.getBoundingClientRect(),start=-Number(item.thumb.getAttribute('stroke-dashoffset')),size=Number(item.thumb.getAttribute('stroke-dasharray').split(' ')[0]);
 const first=item.thumb.getPointAtLength(start),last=item.thumb.getPointAtLength(start+size);
 return {offset:area.mouse?.offset||0,position:node.scrollTop,rail:item.rail.getAttribute('d'),thumb:item.thumb.getAttribute('d'),stroke:item.thumb.getAttribute('stroke-dasharray'),dash:item.thumb.getAttribute('stroke-dashoffset'),layerTranslate:area.layer.style.translate,layerRect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},clip:area.layer.style.clipPath,contentTranslate:node.querySelector('.spacer').style.translate,cap:getComputedStyle(item.thumb).strokeLinecap,join:getComputedStyle(item.thumb).strokeLinejoin,first:{x:first.x,y:first.y},last:{x:last.x,y:last.y}};
 });}
const record=name=>{report.passed.push(name);console.log('PASS',name);};
async function visualComparison(mode){
 const pages={reference:await fixture('reference',mode,true),restored:await fixture('restored',mode,true)};
 const captures=[];
 try{
  async function compare(label,images=false){
   const a=await sample(pages.reference),b=await sample(pages.restored);assert.deepEqual(b,a,label+' geometry must exactly match the original candidate');assert.equal(b.cap,'round');assert.equal(b.join,'round');
   let identicalPixels;
   if(images){const pngs={};for(const [name,page] of Object.entries(pages)){pngs[name]=await page.screenshot({animations:'disabled'});if(output)await writeFile(resolve(output,mode+'-'+label+'-'+name+'.png'),pngs[name]);}
    const aPNG=PNG.sync.read(pngs.reference),bPNG=PNG.sync.read(pngs.restored);identicalPixels=aPNG.data.equals(bPNG.data);assert(identicalPixels,label+' screenshots must match pixel for pixel');}
   captures.push({label,geometry:b,identicalPixels});
  }
  await compare('normal',true);
  for(const boundary of ['top','bottom']){
   for(const page of Object.values(pages)){await page.locator('#panel').evaluate((node,boundary)=>{node.scrollTop=boundary==='top'?0:node.scrollHeight-node.clientHeight;},boundary);await page.clock.runFor(32);await page.mouse.move(180,210);await page.mouse.wheel(0,boundary==='top'?-600:600);await page.waitForFunction(()=>ownerManager.areas.get(document.querySelector('#panel')).mouse.offset!==0);await page.clock.runFor(16);}
   await compare(boundary,true);const state=await sample(pages.restored);assert(state.rail.includes(' A '));assert.equal(parseFloat(state.layerTranslate.split(' ')[0]),0);assert(Math.abs(parseFloat(state.layerTranslate.split(' ')[1])-state.offset)<.001);assert.equal(state.rail,state.thumb);
   for(const step of [16,32,64,128,256,1024]){for(const page of Object.values(pages))await page.clock.runFor(step);await compare(boundary+'-return-'+step);}
   assert.equal((await sample(pages.restored)).offset,0);assert(!(await sample(pages.restored)).rail.includes(' A '));await compare(boundary+'-settled',true);
  }
  report.comparisons.push({mode,captures});record(mode+' exact search-selector visual parity: normal, top/bottom, return frames, clipping and pixel-identical screenshots');
 }finally{for(const page of Object.values(pages))await page.context().close();}
}
async function interactions(mode){
 const page=await fixture('restored',mode);
 try{
  await page.mouse.move(180,210);await page.mouse.wheel(0,-600);await page.waitForFunction(()=>ownerManager.areas.get(document.querySelector('#panel')).mouse.offset>0);
  await page.evaluate(()=>setLook({elasticMode:'touchpad'}));await page.waitForFunction(()=>!ownerManager.areas.get(document.querySelector('#panel')).mouse&&document.querySelector('.scrollbar-layer').style.translate==='');
  const hit=page.locator('[data-scroll-owner="panel"] [aria-orientation="vertical"]');await hit.focus();await page.keyboard.press('Home');
  const point=await hit.evaluate(path=>{const point=path.getPointAtLength(path.getTotalLength()*.75).matrixTransform(path.getScreenCTM());return{x:point.x,y:point.y};});await page.mouse.click(point.x,point.y);await page.waitForFunction(()=>document.querySelector('#panel').scrollTop>900);
  const start=await hit.evaluate(path=>{const area=ownerManager.areas.get(document.querySelector('#panel')),point=path.getPointAtLength(area.axes.y.metrics.start+area.axes.y.metrics.size/2).matrixTransform(path.getScreenCTM());return{x:point.x,y:point.y};});await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(start.x,155,{steps:6});await page.mouse.up();await page.waitForFunction(()=>document.querySelector('#panel').scrollTop<400);
  await page.mouse.move(180,210);const before=await page.locator('#panel').evaluate(n=>n.scrollTop);await page.mouse.wheel(0,100);await page.waitForFunction(before=>document.querySelector('#panel').scrollTop===before+100,before);
  await page.evaluate(()=>setLook({elasticMode:'mouse'}));await page.waitForFunction(()=>!!ownerManager.areas.get(document.querySelector('#panel')).mouse);await page.locator('#panel').evaluate(n=>{n.scrollTop=n.scrollHeight-n.clientHeight;});await page.mouse.wheel(0,600);await page.waitForFunction(()=>ownerManager.areas.get(document.querySelector('#panel')).mouse.offset<0);
  await page.evaluate(()=>setLook({elasticScrolling:false}));await page.waitForFunction(()=>!ownerManager.areas.get(document.querySelector('#panel')).mouse&&document.querySelector('.scrollbar-layer').style.translate==='');
  record(mode+' unfrozen wheel input, native scrolling, track click, captured drag, keyboard and active-bounce mode cleanup');
  await page.evaluate(()=>{const node=document.querySelector('#panel');window.raw=-35;Object.defineProperty(node,'scrollTop',{configurable:true,get:()=>raw});setLook({elasticMode:'touchpad',elasticScrolling:true});});
  await page.waitForFunction(()=>ownerManager.areas.get(document.querySelector('#panel')).layer.style.translate==='0px 35px');
  const top=await sample(page);assert.equal(top.offset,0);assert(!top.rail.includes(' A '));assert.equal(top.rail,top.thumb);
  await page.evaluate(()=>{const node=document.querySelector('#panel');raw=node.scrollHeight-node.clientHeight+35;ownerManager.areas.get(node).updatePosition();});assert.equal((await sample(page)).layerTranslate,'0px -35px');
  await page.evaluate(()=>{raw=100;ownerManager.areas.get(document.querySelector('#panel')).updatePosition();});assert.equal((await sample(page)).layerTranslate,'');
  await page.evaluate(()=>{raw=-35;setLook({elasticScrolling:false});});await page.waitForFunction(()=>ownerManager.areas.get(document.querySelector('#panel')).layer.style.translate==='');
  await page.evaluate(()=>{delete document.querySelector('#panel').scrollTop;manager.destroy();});assert.equal(await page.locator('.scrollbar-layer').count(),0);
  record(mode+' exposed native top/bottom projection follows only actual offsets and clears at rest/Off; teardown removes overlays');
 }finally{await page.context().close();}
}
async function nativeLayerProbe(){
 const page=await fixture('restored','ui');
 try{
  await page.evaluate(()=>setLook({elasticMode:'touchpad'}));await page.waitForFunction(()=>!ownerManager.areas.get(document.querySelector('#panel')).mouse);
  await page.evaluate(()=>{
   const node=document.querySelector('#panel'),box=node.getBoundingClientRect();
   const styles={absolute:'position:absolute;top:0;right:20px',fixed:`position:fixed;top:${box.top}px;left:${box.right-24}px`,sticky:'position:sticky;top:0;margin-bottom:-240px'};
   for(const [name,style] of Object.entries(styles)){const marker=document.createElement('div');marker.id='probe-'+name;marker.style.cssText=style+';width:4px;height:240px;pointer-events:none';node.prepend(marker);}
   addEventListener('wheel',event=>{window.lastCancelled=event.defaultPrevented;},{passive:true});
  });
  async function reading(){return page.evaluate(()=>{
   const node=document.querySelector('#panel'),area=ownerManager.areas.get(node);
   return{scrollTop:node.scrollTop,extent:node.scrollHeight,viewport:node.clientHeight,mouseController:!!area.mouse,layerY:area.layer.getBoundingClientRect().y,markers:Object.fromEntries(['absolute','fixed','sticky'].map(name=>[name,document.querySelector('#probe-'+name).getBoundingClientRect().y])),visualViewport:{top:visualViewport.offsetTop,left:visualViewport.offsetLeft},nativeY:area.nativeY,layerTranslate:area.layer.style.translate};
  });}
  const positions=[];for(const position of [200,500]){await page.locator('#panel').evaluate((node,position)=>{node.scrollTop=position;},position);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));positions.push(await reading());}
  assert.equal(positions[1].layerY,positions[0].layerY);assert.equal(positions[1].markers.absolute-positions[0].markers.absolute,-300);assert.equal(positions[1].markers.fixed,positions[0].markers.fixed);assert.equal(positions[1].markers.sticky,positions[0].markers.sticky);assert.equal(positions[1].extent,positions[0].extent);
  const boundaries=[];for(const boundary of ['top','bottom']){await page.locator('#panel').evaluate((node,boundary)=>{node.scrollTop=boundary==='top'?0:node.scrollHeight-node.clientHeight;},boundary);await page.mouse.move(180,210);await page.mouse.wheel(0,boundary==='top'?-600:600);await page.waitForTimeout(80);const state=await reading();assert.equal(state.mouseController,false);assert.equal(await page.evaluate(()=>lastCancelled),false);boundaries.push({boundary,...state});}
  report.nativeLayerProbe={positions,boundaries,physicalTrackpadTested:false,interpretation:'Normal-position prototypes only. Sticky placement in a simple block is not proof of compositor-native bounceback; absolute placement loses normal alignment. No structural prototype was deployed.'};
  record('Native structural probe: fixed/absolute/sticky ancestry, normal alignment and real wheel boundary API readings without Mouse interception');
 }finally{await page.context().close();}
}
try{
 for(const mode of ['ui','site']){await visualComparison(mode);await interactions(mode);}
 await nativeLayerProbe();
 assert.deepEqual(errors,[]);if(process.env.VOID_RESTORATION_REPORT)await writeFile(process.env.VOID_RESTORATION_REPORT,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({browser:report.browser,passed:report.passed.length}));
}finally{await browser.close();}

// Isolated UI integration: two real tabs, an ephemeral profile, no relay, website or file:// access.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
import {build} from 'esbuild';
import {browserPath} from './browser-path.mjs';
import {verifyAppWindows} from './sync-app-windows.mjs';
const {PNG}=createRequire(import.meta.url)('playwright-core/lib/utilsBundle');
async function assertStationary(page){
 const snapshots=await page.locator('.loading-orbit').evaluate(async el=>{
  const capture=()=>({spin:getComputedStyle(el).animationName,transform:getComputedStyle(el).transform});
  const start=capture();await new Promise(r=>setTimeout(r,100));return [start,capture()];
 });assert.deepEqual(snapshots,[{spin:'none',transform:'none'},{spin:'none',transform:'none'}]);
}
const output='test-results/stage6/ui-followup',origin='https://void-ui.test';
const script=(await build({stdin:{resolveDir:process.cwd(),contents:`
 import {settings,updateSettings,subscribeSettings} from './public/settings.js';
 import {SettingsSync} from './public/appearance-sync.js';
 import {SettingsView} from './public/settings-view.js';
 import {LoadingOverlay} from './public/components/loading-overlay.js';
 import {applyAppearance} from './public/appearance.js';
 const sync=new SettingsSync({read:()=>settings,apply:(patch,source)=>updateSettings(patch,{source}),subscribe:subscribeSettings});
 const view=new SettingsView(document.querySelector('main'),{section:s=>view.setSection(s),dataAction:async action=>{if(action==='sync-appearance')window.ack=await sync.sync();}});
 const loader=new LoadingOverlay(document.querySelector('#pane'));
 view.setSection('general');subscribeSettings(()=>{applyAppearance();view.sync();});applyAppearance();
 Object.assign(window,{pref:settings,change:updateSettings,display:()=>loader.update({id:'web',url:'https://a-long-hostname.example.org',loading:true,loadStarted:1})});
 addEventListener('pagehide',()=>{sync.close();loader.destroy();view.destroy();},{once:true});
 `},bundle:true,format:'iife',write:false})).outputFiles[0].text;
const index=await readFile('public/index.html','utf8'),css=(await Promise.all([...index.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m=>readFile('public'+m[1],'utf8')))).join('\n');
const logos=new Map(await Promise.all(['white','black','light-purple','dark-purple'].map(async name=>{const path='/assets/void-logo-'+name+'.png';return [path,await readFile('public'+path)];})));
const html='<!doctype html><meta charset="utf-8"><title>VOID III UI test</title><style>'+css+'\nbody{display:block}main{height:100vh}#pane{display:none}body.visual main{display:none}body.visual #pane{display:block;position:relative;width:100vw;height:100vh}</style><main></main><section id="pane"></section><script src="/ui.js"></script>';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:browserPath(),chromiumSandbox:true});
try{
 const ctx=await browser.newContext({viewport:{width:900,height:660},deviceScaleFactor:1,serviceWorkers:'block'});
 await ctx.route('**/*',async r=>{const url=new URL(r.request().url());if(url.origin!==origin)return r.abort();
  if(url.pathname==='/')return r.fulfill({contentType:'text/html',body:html});
  if(url.pathname==='/ui.js')return r.fulfill({contentType:'application/javascript',body:script});
  if(logos.has(url.pathname))return r.fulfill({contentType:'image/png',body:logos.get(url.pathname)});
  return r.abort();
 });
 const errors=[],newTab=async()=>{const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);await page.waitForFunction(()=>!!window.pref);return page;};
 const a=await newTab(),b=await newTab(),toggle=p=>p.locator('label:has(input[data-toggle="autoSyncSettings"])');
 assert(await toggle(a).locator('input').isChecked());await a.evaluate(()=>change({appearance:{theme:'light'},searchEngine:'brave'}));
 await b.waitForFunction(()=>pref.appearance.theme==='light'&&pref.searchEngine==='brave');
 await toggle(a).click();await a.evaluate(()=>change({appearance:{theme:'purple',font:'inter'},searchEngine:'bing'}));await b.evaluate(()=>change({appearance:{theme:'midnight',font:'geist'},searchEngine:'duckduckgo'}));
 const publicState=()=>JSON.parse(localStorage.getItem('void-iii:settings'));
 assert.equal((await a.evaluate(publicState)).appearance.theme,'midnight');
 await a.reload();await a.waitForFunction(()=>!!window.pref);assert(!(await toggle(a).locator('input').isChecked()));
 assert.equal(await a.evaluate(()=>pref.searchEngine),'bing');assert.equal(await a.evaluate(()=>pref.appearance.font),'inter');
 assert.equal(await b.evaluate(()=>pref.appearance.font),'geist');assert(await toggle(b).locator('input').isChecked());
 await a.locator('[data-section="appearance"]').click();await a.getByRole('button',{name:'Sync Appearance to All Tabs',exact:true}).click();
 await a.waitForFunction(()=>window.ack?.received===1);await b.waitForFunction(()=>pref.appearance.theme==='purple'&&pref.appearance.font==='inter');
 assert.equal(await b.evaluate(()=>pref.searchEngine),'duckduckgo');await b.evaluate(()=>change({appearance:{theme:'light'}}));
 await a.locator('[data-section="general"]').click();assert.equal(await a.evaluate(()=>pref.appearance.theme),'purple');await toggle(a).click();
 await a.waitForFunction(()=>pref.appearance.theme==='light'&&pref.searchEngine==='duckduckgo');await a.reload();await a.waitForFunction(()=>!!window.pref);assert(await toggle(a).locator('input').isChecked());
 await a.evaluate(()=>change({appearance:{accent:'#abcdef'}}));await b.waitForFunction(()=>pref.appearance.accent==='#abcdef');
 // Measure the center of the actual painted mark, independent of its CSS layout box.
 await a.setViewportSize({width:480,height:320});await a.evaluate(()=>{document.body.classList.add('visual');display();});
 const observations=[];let maxError=0;
 const center=await a.locator('.loading-readout').evaluate(card=>{const box=card.getBoundingClientRect();return [box.x+box.width/2,box.y+box.height/2];});assert(Math.hypot(center[0]-240,center[1]-160)<0.05,"readout moved off center");
 for(const theme of ['purple','light']){
  await a.evaluate(t=>change({appearance:{theme:t,logo:'auto',animationSpeed:100}}),theme);
  const img=a.locator('.loading-orbit img');await img.evaluate(im=>im.decode());assert((await img.getAttribute('src')).includes(theme==='light'?'black':'white'));
  await a.locator('#loading-overlay').evaluate(async el=>{await Promise.all(el.getAnimations().map(anim=>anim.finished));});
  for(const angle of [0,45,90,135,180,225,270,315]){
   await a.evaluate(async deg=>{const mark=document.querySelector('.loading-orbit'),spin=mark.getAnimations()[0];spin.pause();await spin.ready;spin.currentTime=spin.effect.getTiming().duration*deg/360;await new Promise(requestAnimationFrame);},angle);
   const png=await a.screenshot();if(angle===0||angle===90)await writeFile(output+'/'+theme+'-'+angle+'.png',png);
   const {width,height,data}=PNG.sync.read(png),cx=width/2,cy=height/2;
   const lum=(x,y)=>{const i=4*(y*width+x);return(data[i]+data[i+1]+data[i+2])/3;},bg=lum(cx-23,cy);
   let mass=0,mx=0,my=0;
   for(let y=cy-22;y<cy+22;y++)for(let x=cx-22;x<cx+22;x++){let w=Math.max(0,(lum(x,y)-bg)*(theme==='light'?-1:1));mass+=w;mx+=w*(x+.5);my+=w*(y+.5);}
   assert(mass>5000,'logo did not paint');const dx=mx/mass-cx,dy=my/mass-cy,err=Math.hypot(dx,dy);maxError=Math.max(err,maxError);
   assert(err<1.1,JSON.stringify({theme,angle,dx,dy}));observations.push({theme,angle,dx,dy});
  }
 }
 // Start a fresh, naturally playing CSS animation after the paused-angle measurements.
 await a.reload();await a.waitForFunction(()=>!!window.pref);await a.evaluate(()=>{document.body.classList.add('visual');display();});
 const duration=()=>getComputedStyle(document.querySelector('.loading-orbit')).animationDuration;
 await a.evaluate(()=>change({appearance:{animationSpeed:50}}));assert.equal(await a.evaluate(duration),'2s');
 await a.emulateMedia({reducedMotion:'reduce'});await a.waitForFunction(()=>matchMedia('(prefers-reduced-motion:reduce)').matches&&getComputedStyle(document.querySelector('.loading-orbit')).animationName==='none');await assertStationary(a);
 await a.emulateMedia({reducedMotion:'no-preference'});await a.evaluate(()=>change({appearance:{animationSpeed:0}}));await assertStationary(a);
 assert.deepEqual(errors,[]);await ctx.close();await verifyAppWindows(browser,{index,css,logos});const report={fullAppWindows:true,browser:browser.version(),twoTabSync:true,reload:true,manual:true,reenabled:true,motionChecks:true,maxError,observations};
 await writeFile(output+'/browser.json',JSON.stringify(report,null,2));console.log('Two-tab sync, isolation, manual share, rejoin, reload and motion passed. Maximum visual drift:',maxError,'CSS px.');
}finally{await browser.close();}

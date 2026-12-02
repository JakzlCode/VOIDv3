import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
const origin='https://void-hybrid.test';
const css=(await Promise.all(['styles','controls','settings','browser-ui','motion','scrolling'].map(name=>readFile('public/'+name+'.css','utf8')))).join('\n');
const script=(await build({stdin:{resolveDir:process.cwd(),contents:`
 import {SettingsView} from './public/settings-view.js';
 import {settings,updateSettings,subscribeSettings} from './public/settings.js';
 import {SettingsSync} from './public/appearance-sync.js';
 import {applyAppearance} from './public/appearance.js';
 import {initializeScrolling} from './public/scrolling.js';
 import * as library from './public/font-library.js';
 const view=new SettingsView(document.querySelector('#internal-page'),{section:s=>view.setSection(s)});
 const sync=new SettingsSync({read:()=>settings,apply:(patch,source)=>updateSettings(patch,{source}),subscribe:subscribeSettings});
 const stopFonts=library.initializeFontSharing(()=>settings.autoSyncSettings);
 applyAppearance();view.setSection('appearance');
 const scroll=initializeScrolling(()=>settings.appearance);
 subscribeSettings(()=>{applyAppearance();view.sync();scroll.update();});
 Object.assign(window,{pref:settings,change:updateSettings,view,scroll,library});
 addEventListener('pagehide',()=>{stopFonts();sync.close();scroll.destroy();view.destroy();library.releaseFonts();},{once:true});
 `},bundle:true,format:'iife',write:false})).outputFiles[0].text;
const html='<!doctype html><html data-theme="purple"><head><meta charset="utf-8"><style>'+css+'</style></head><body><div class="identity"><span>VOID III</span></div><div id="internal-page" class="internal-page" style="position:absolute;inset:45px 0 0"></div></body></html>';
const results=[];const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
const ctx=await browser.newContext({viewport:{width:1200,height:900},serviceWorkers:'block'});const errors=[];
await ctx.route('**/*',route=>{
 const url=new URL(route.request().url());
 if(url.origin!==origin)return route.abort();
 if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
 if(url.pathname==='/fixture.js')return route.fulfill({contentType:'text/javascript',body:script});
 return route.abort();
});
async function page(){const p=await ctx.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>errors.push(e.message));await p.goto(origin);await p.addScriptTag({url:origin+'/fixture.js'});await p.waitForFunction(()=>window.scroll.areas.size>0);return p;}
async function choose(p,name,value){await p.getByRole('combobox',{name,exact:true}).click();await p.getByRole('option',{name:value,exact:true}).click();}
const record=label=>{results.push(label);console.log('PASS',label);};
async function ack(p){await p.getByRole('dialog').filter({has:p.getByRole('heading',{name:'Custom Mouse Elastic Scrolling',exact:true})}).getByRole('button',{name:'I understand',exact:true}).click();}
try{
 const a=await page();
 assert.equal(await a.locator('dialog').count(),0);assert.equal(await a.locator('[data-mouse-sliders]').isVisible(),false);
 assert.equal(await a.evaluate(()=>[...scroll.areas.values()].some(area=>!!area.mouse)),false);
 await choose(a,'Elastic Scrolling Type','Mouse — Custom Elastic Scrolling');await ack(a);
 await a.waitForFunction(()=>[...scroll.areas.values()].some(area=>area.mouse));assert(await a.locator('[data-mouse-sliders]').isVisible());
 const panel=a.locator('#settings-panel');await panel.evaluate(el=>{el.scrollTop=0;});await panel.hover({position:{x:200,y:100}});await a.mouse.wheel(0,-180);
 await a.waitForFunction(()=>scroll.areas.get(document.querySelector('#settings-panel')).mouse?.offset>0);
 let state=await a.evaluate(()=>{const area=scroll.areas.get(document.querySelector('#settings-panel'));return{offset:area.mouse.offset,layer:area.layer.style.translate,thumb:area.axes.y.thumb.getAttribute('d'),start:area.axes.y.startPoint.y,child:area.node.querySelector('.settings-group').style.translate};});
 assert.equal(state.layer,'');assert(Math.abs(Number(state.thumb.split(' ')[2])-(state.start-state.offset))<.001);assert(Math.abs(parseFloat(state.child.split(/\s+/)[1])-state.offset)<.001);
 await a.waitForFunction(()=>scroll.areas.get(document.querySelector('#settings-panel')).mouse.offset===0);
 await panel.evaluate(el=>{el.scrollTop=el.scrollHeight-el.clientHeight;});await panel.hover({position:{x:200,y:100}});await a.mouse.wheel(0,160);
 await a.waitForFunction(()=>scroll.areas.get(document.querySelector('#settings-panel')).mouse.offset<0);
 await a.mouse.wheel(0,-200);await a.waitForFunction(()=>document.querySelector('#settings-panel').scrollTop<document.querySelector('#settings-panel').scrollHeight-document.querySelector('#settings-panel').clientHeight-20);
 await a.waitForFunction(()=>scroll.areas.get(document.querySelector('#settings-panel')).mouse.offset===0);

 await a.locator('[data-slider=elasticity]').evaluate(el=>{el.value=185;el.dispatchEvent(new Event('input',{bubbles:true}));});
 await a.locator('[data-slider=bouncebackStrength]').evaluate(el=>{el.value=65;el.dispatchEvent(new Event('input',{bubbles:true}));});
 await choose(a,'Elastic Scrolling Type','Touchpad — Native Chromium');await a.waitForFunction(()=>[...scroll.areas.values()].every(area=>!area.mouse));
 assert.equal(await a.evaluate(()=>pref.appearance.elasticity),185);assert.equal(await a.locator('[data-mouse-sliders]').isVisible(),false);
 assert.equal(await a.evaluate(()=>[...scroll.areas.values()].some(area=>area.layer.style.translate)),false);
 record('Default native mode has no spring; explicit Mouse selection warns and synchronizes content and thumb; switching cleans up');
 await a.getByRole('checkbox',{name:'Elastic Scrolling',exact:true}).uncheck();assert.equal(await a.locator('[data-elastic-type]').isVisible(),false);
 await a.getByRole('checkbox',{name:'Elastic Scrolling',exact:true}).check();await choose(a,'Elastic Scrolling Type','Mouse — Custom Elastic Scrolling');await ack(a);
 assert.equal(await a.locator('[data-slider=elasticity]').inputValue(),'185');
 await a.reload();await a.addScriptTag({url:origin+'/fixture.js'});await a.waitForFunction(()=>window.pref?.appearance.elasticMode==='mouse');assert.equal(await a.locator('dialog').count(),0);
 await choose(a,'Elastic Scrolling Type','Touchpad — Native Chromium');
 record('Toggle, slider values and modes persist; restoration does not show a Mouse warning');
 // Switch while displaced, including when native scrollbar appearance is selected.
 await a.evaluate(()=>change({appearance:{elasticMode:'mouse',customScrollbars:false}}));
 await a.waitForFunction(()=>scroll.areas.get(document.querySelector('#settings-panel'))?.mouse);
 await panel.evaluate(el=>{el.scrollTop=0;});await panel.hover({position:{x:200,y:100}});await a.mouse.wheel(0,-160);
 await a.waitForFunction(()=>scroll.areas.get(document.querySelector('#settings-panel')).mouse.offset>0);
 await a.evaluate(()=>{window.retiredMouse=scroll.areas.get(document.querySelector('#settings-panel')).mouse;change({appearance:{elasticMode:'touchpad',customScrollbars:true}});});
 await a.waitForFunction(()=>retiredMouse.abort.signal.aborted&&retiredMouse.offset===0&&[...scroll.areas.values()].every(area=>!area.mouse));
 assert.equal(await a.evaluate(()=>document.querySelector('.settings-group').style.translate),'');
 record('Disabling Mouse mode mid-stretch aborts its listeners, restores transforms and preserves independent scrollbar preferences');

 const fontBytes=await readFile('public/assets/fonts/inter/inter-latin-400-normal.woff2');
 await a.locator('[data-font-file]').setInputFiles({name:'Fixture Font.woff2',mimeType:'font/woff2',buffer:fontBytes});
 await a.getByText('Fixture Font',{exact:true}).waitFor();
 const row=a.locator('[data-font-id]').filter({has:a.getByText('Fixture Font',{exact:true})});
 const id=await row.getAttribute('data-font-id');
 await row.getByRole('button',{name:'Preview',exact:true}).click();await row.getByRole('button',{name:'Use Font',exact:true}).click();await a.waitForFunction(id=>pref.appearance.font===id,id);
 const family=await a.locator('.identity span').evaluate(el=>getComputedStyle(el).fontFamily);assert(family.includes('SF Pro'));assert(!family.includes('VOID-custom-font'));
 assert((await a.evaluate(()=>getComputedStyle(document.body).fontFamily)).includes(id));
 await a.locator('[data-font-file]').setInputFiles({name:'duplicate.woff2',mimeType:'font/woff2',buffer:fontBytes});await a.waitForFunction(()=>document.querySelector('[data-import-font]').disabled===false);assert.equal(await a.locator('[data-font-id^="custom-font-"]').count(),1);
 await a.locator('[data-font-file]').setInputFiles({name:'invalid.woff2',mimeType:'font/woff2',buffer:Buffer.from('broken font')});await a.locator('[data-font-error]').filter({hasText:'supported font'}).waitFor();
 record('Validated font import, deduplication, preview and selection; branding keeps SF Pro; corrupt files rejected');
 const b=await page();await b.waitForFunction(id=>pref.appearance.font===id&&document.fonts.check('13px "VOID-'+id+'"'),id);
 await b.evaluate(()=>change({autoSyncSettings:false}));await a.evaluate(()=>change({appearance:{font:'sf'}}));await b.waitForTimeout(150);assert.equal(await b.evaluate(()=>pref.appearance.font),id);
 await b.evaluate(()=>change({autoSyncSettings:true}));await b.waitForFunction(()=>pref.appearance.font==='sf');
 await row.getByRole('button',{name:'Use Font',exact:true}).click();await b.waitForFunction(id=>pref.appearance.font===id,id);
 await a.reload();await a.addScriptTag({url:origin+'/fixture.js'});await a.waitForFunction(id=>pref?.appearance.font===id&&library.importedFonts.has(id),id);
 record('IndexedDB font data survives reload; two instances share selection through the existing sync toggle');
 await a.locator('[data-font-id="sf"] [data-font-action="delete"]').count().then(n=>assert.equal(n,0));
 await a.locator('[data-font-id="'+id+'"] [data-font-action="delete"]').click();await a.getByRole('dialog').getByRole('button',{name:'Delete',exact:true}).click();
 await a.waitForFunction(()=>pref.appearance.font==='sf'&&document.querySelectorAll('[data-font-id^="custom-font-"]').length===0);
 await b.waitForFunction(()=>pref.appearance.font==='sf');assert.equal(await a.evaluate(async id=>!!await library.findImportedFont(id),id),false);
 assert.equal(await a.evaluate(id=>document.fonts.check('13px "VOID-'+id+'"')&&[...document.fonts].some(f=>f.family==='VOID-'+id),id),false);
 record('Deleting an active imported font clears its binary and registered face, restores default and updates peers; built-ins protected');
 await b.close();await a.close();assert.deepEqual(errors,[]);
 const result={browser:browser.version(),controlledFixtures:true,physicalTouchpadTested:false,passed:results};
 if(process.env.VOID_HYBRID_REPORT)await writeFile(process.env.VOID_HYBRID_REPORT,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{await browser.close();}

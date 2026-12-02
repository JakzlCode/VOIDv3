import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
await mkdir('test-results',{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:browserPath()});
const context=await browser.newContext({offline:true,viewport:{width:1440,height:960},reducedMotion:'no-preference'}),page=await context.newPage(),results=[],errors=[];
page.setDefaultTimeout(12000);page.on('pageerror',error=>errors.push(error.message));
const file=pathToFileURL(process.cwd()+'/VOID-III.html').href;
const prefs=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('void-iii:settings')));
const section=async id=>{await page.locator('#settings-button').click();await page.locator(`[data-section=${id}]`).click();};
const settle=async selector=>page.locator(selector).evaluate(async element=>{getComputedStyle(element).opacity;await Promise.all(element.getAnimations({subtree:true}).map(animation=>animation.finished.catch(()=>{})));});
async function sample(selector,action,{pseudo=null,duration=440}={}){
 await page.evaluate(({selector,pseudo,duration})=>{const element=document.querySelector(selector);window.motionFrames=new Promise(resolve=>{const start=performance.now(),frames=[];function tick(now){const style=getComputedStyle(element,pseudo),rect=element.getBoundingClientRect();frames.push({time:now-start,opacity:Number(style.opacity),transform:style.transform,background:style.backgroundColor,fill:style.fill,scale:style.scale,x:rect.x,y:rect.y,width:rect.width,height:rect.height});if(now-start<duration)requestAnimationFrame(tick);else resolve(frames);}requestAnimationFrame(tick);});},{selector,pseudo,duration});
 await action();return page.evaluate(()=>window.motionFrames);
}
const step=async(name,fn)=>{await fn();results.push({name,passed:true});console.log('PASS',name);};
const choose=async(label,value)=>{await page.getByRole('combobox',{name:label,exact:true}).click();await page.getByRole('option',{name:value,exact:true}).click();};
try{
 await page.goto(file);await page.locator('#start-input').waitFor();await section('appearance');await settle('#settings-panel');
 await step('switches interpolate both ways while settings and layout update immediately',async()=>{
  const selector='[data-toggle=showBookmarks]',thumb='.setting-row:has([data-toggle=showBookmarks]) .switch span';
  await page.locator(selector).check();await settle(thumb);
  const frames=[];
  for(const checked of [false,true]){
   frames.push(await sample(thumb,async()=>{await page.locator(selector).evaluate(input=>input.click());assert.equal((await prefs()).showBookmarks,checked);assert.equal(await page.locator(selector).isChecked(),checked);},{pseudo:'::after'}));
  }
  for(const direction of frames){assert(direction.some(frame=>{const x=Number(frame.transform.match(/matrix\([^,]+,[^,]+,[^,]+,[^,]+,\s*([^,]+)/)?.[1]);return x>.1&&x<14.9;}),'intermediate thumb positions');assert(direction.every(frame=>frame.width===direction[0].width&&frame.height===direction[0].height),'switch layout is stable');}
  assert.notEqual(frames[0][0].background,frames[0].at(-1).background);
  await writeFile('test-results/switch-motion-frames.json',JSON.stringify(frames,null,2));
 });
 await step('buttons hover and press consistently; slider values have no transition lag',async()=>{
  const button=page.locator('#reset-appearance');await button.scrollIntoViewIfNeeded();await page.mouse.move(1400,900);await settle('#reset-appearance');
  const frames=await sample('#reset-appearance',()=>button.hover());assert(new Set(frames.map(frame=>frame.background)).size>2);
  await page.mouse.down();await settle('#reset-appearance');assert.equal(await button.evaluate(node=>getComputedStyle(node).scale),'0.98');await page.mouse.up();await settle('#reset-appearance');
  await page.locator('#appearance-density').evaluate(input=>{input.value='110';input.dispatchEvent(new Event('input',{bubbles:true}));});assert.equal((await prefs()).appearance.density,110);assert.equal(await page.locator('#appearance-density').evaluate(node=>getComputedStyle(node).transitionDuration),'0s');
  await page.locator('[data-reset-slider=density]').click();
 });
 await step('dropdowns fade in/out, chevrons rotate, rapid reopen preserves keyboard navigation and IDs',async()=>{
  const combo=page.getByRole('combobox',{name:'General Font',exact:true});await combo.click();const id=await combo.getAttribute('aria-controls');await settle('#'+id);
  assert.equal(await combo.locator(':scope>svg').evaluate(node=>getComputedStyle(node).rotate),'180deg');
  const frames=await sample('#'+id,()=>page.keyboard.press('Escape'));assert(frames.some(frame=>frame.opacity>.05&&frame.opacity<.95));assert.equal(await page.getByRole('listbox').count(),0);await page.locator('#'+id).waitFor({state:'detached'});
  for(let i=0;i<5;i++){await combo.evaluate(button=>button.click());await page.keyboard.press('Escape');}
  await combo.evaluate(button=>button.click());assert.equal(await page.getByRole('listbox').count(),1);await page.getByRole('listbox').press('Home');await page.getByRole('listbox').press('ArrowDown');await page.getByRole('listbox').press('Enter');assert.equal((await prefs()).appearance.font,'inter');
  assert.equal(await page.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(node=>node.id);return ids.length-new Set(ids).size;}),0);
 });
 await step('modal exits retain visuals but commit settings immediately and animate the backdrop',async()=>{
  await page.locator('#custom-accent').click();await settle('dialog[open]');await page.locator('#picker-hex').fill('invalid');assert(await page.locator('#picker-apply').isDisabled());await page.locator('#picker-hex').fill('#1265ab');assert(!await page.locator('#picker-apply').isDisabled());
  await page.locator('#picker-apply').evaluate(button=>button.click());assert.equal((await prefs()).appearance.accent,'#1265ab');assert.equal(await page.locator('dialog[open]').evaluate(node=>node.inert),true);assert.equal(await page.locator('dialog[open]').getAttribute('data-motion-closing'),'true');await page.locator('.color-picker-dialog').waitFor({state:'detached'});
  await page.locator('#custom-accent').click();await settle('dialog[open]');const frames=await sample('dialog[open]',()=>page.keyboard.press('Escape'));assert(frames.some(frame=>frame.opacity>.05&&frame.opacity<.95));assert.equal((await prefs()).appearance.accent,'#1265ab');
 });
 await step('stars animate their fill and Quick Access retains unchanged controls when updated',async()=>{
  const selector='#settings-panel [data-star-setting="appearance.showBookmarks"]';
  const star=page.locator(selector);assert.equal(await star.count(),1);
  const frames=await sample(selector+' svg',()=>star.evaluate(button=>button.click()));assert(new Set(frames.map(frame=>frame.fill)).size>2);
  await page.locator('#settings-panel [data-star-setting="appearance.theme"]').click();await section('general');await settle('#settings-panel');
  const quick=page.locator('[data-quick-setting="appearance.showBookmarks"]');await quick.evaluate(node=>window.savedQuickToggle=node);
  await page.locator('#quick-access [data-star-setting="appearance.theme"]').click();assert.equal(await quick.evaluate(node=>node===window.savedQuickToggle),true);await quick.uncheck();assert.equal((await prefs()).showBookmarks,false);await quick.check();
 });
 await step('bookmarks add/edit/reorder/remove with preserved focus and immediate actions',async()=>{
  await section('browsing');
  for(const [name,url] of [['First','https://example.com/first'],['Second','https://example.com/second']]){await page.locator('#add-bookmark').click();await page.locator('#bookmark-name').fill(name);await page.locator('#bookmark-url').fill(url);await page.getByRole('button',{name:'Save',exact:true}).click();await page.locator('.bookmark-editor').waitFor({state:'detached'});}
  assert.equal(await page.locator('#bookmarks-bar .bookmark').count(),2);await page.locator('#bookmarks-bar .bookmark').first().evaluate(node=>window.savedBookmark=node);
  await page.getByRole('button',{name:'Move Second earlier',exact:true}).click();assert.equal(await page.locator('#bookmarks-bar .bookmark').first().innerText(),'Second');assert.equal(await page.locator('#bookmarks-bar .bookmark').last().evaluate(node=>node===window.savedBookmark),true);
  await page.getByRole('button',{name:'Edit First',exact:true}).click();await page.locator('#bookmark-name').fill('Renamed');await page.getByRole('button',{name:'Save',exact:true}).click();await page.locator('.bookmark-editor').waitFor({state:'detached'});assert.equal(await page.locator('#bookmarks-bar .bookmark').last().innerText(),'Renamed');
  await page.getByRole('button',{name:'Remove Renamed',exact:true}).click();await page.getByRole('button',{name:'Remove',exact:true}).evaluate(button=>button.click());assert.equal(await page.locator('#bookmarks-bar .bookmark').count(),1);await page.locator('dialog').waitFor({state:'detached'});
 });
 await step('search-engine switches retain their thumbs and animate in both directions',async()=>{
  await section('browsing');await settle('#settings-panel');const selector='[data-engine-enabled=brave]',track='[data-managed-engine=brave] .switch span';
  await page.locator(selector).evaluate(input=>window.savedEngineToggle=input);
  for(const checked of [false,true]){const frames=await sample(track,()=>page.locator(selector).evaluate(input=>input.click()),{pseudo:'::after'});assert.equal(await page.locator(selector).evaluate(input=>input===window.savedEngineToggle),true);assert.equal(await page.locator(selector).isChecked(),checked);assert(frames.some(frame=>{const x=Number(frame.transform.match(/matrix\([^,]+,[^,]+,[^,]+,[^,]+,\s*([^,]+)/)?.[1]);return x>.1&&x<14.9;}));}
 });
 await step('tabs animate selection/reorder/close and rapid actions keep a valid active tab',async()=>{
  await page.locator('#new-tab').click();await page.locator('#new-tab').click();const before=await page.locator('#tabs>.tab-row').count();const rows=page.locator('#tabs>.tab-row');
  const source=await rows.last().boundingBox(),target=await rows.first().boundingBox();await page.mouse.move(source.x+20,source.y+source.height/2);await page.mouse.down();await page.mouse.move(target.x+20,target.y+target.height/2,{steps:12});await page.mouse.up();assert.equal(await rows.first().getAttribute('class'),'tab-row active');assert.equal(await page.locator('.tab-drag-preview,.tab-drop-slot').count(),0);
  await rows.last().locator('.tab-select').click();await settle('#tabs');const indicator=await page.locator('#tabs').evaluate(node=>{const active=node.querySelector('.tab-row.active'),css=getComputedStyle(node,':before');return {transform:css.transform,y:active.offsetTop,width:parseFloat(css.width),expectedWidth:active.offsetWidth};});assert.equal(indicator.width,indicator.expectedWidth);assert(indicator.transform.endsWith(`, ${indicator.y})`));
  await rows.last().locator('.tab-close').evaluate(button=>button.click());assert.equal(await rows.count(),before-1);
  for(let i=0;i<5;i++){await page.locator('#new-tab').evaluate(button=>button.click());await page.locator('#tabs>.tab-row.active .tab-close').evaluate(button=>button.click());}
  assert.equal(await rows.count(),before-1);assert.equal(await page.locator('#tabs>.tab-row.active').count(),1);assert.equal(await page.getByRole('tab',{selected:true}).count(),1);
 });
 await step('Quick Settings, tooltips, context menus and notifications have reversible motion',async()=>{
  await page.locator('#quick-settings-button').click();await settle('.quick-settings');const frames=await sample('.quick-settings',()=>page.locator('[data-quick-close]').click());assert(frames.some(frame=>frame.opacity>.05&&frame.opacity<.95));await page.locator('.quick-settings').waitFor({state:'detached'});
  await page.locator('#home-button').hover();await page.getByRole('tooltip').waitFor();await settle('.tooltip');await page.mouse.move(1400,900);await page.getByRole('tooltip').waitFor({state:'detached'});
  await page.locator('#bookmarks-bar .bookmark').first().click({button:'right'});await settle('.context-menu');await page.getByRole('menuitem',{name:'Copy address',exact:true}).click();await page.locator('.context-menu').waitFor({state:'detached'});assert(await page.locator('#toast').isVisible());
  const toast=await page.locator('#toast').boundingBox();assert(Math.abs(toast.x+toast.width/2-720)<1,'toast stays horizontally centered');
  const fade=await sample('#toast',async()=>{},{duration:4800});assert(fade.find(frame=>frame.time>3800)?.opacity>.95,'readable for at least 3.8 seconds');assert(fade.some(frame=>frame.time>4000&&frame.opacity>.05&&frame.opacity<.95),'notification exit fades');assert(await page.locator('#toast').isHidden());
 });
 await step('mobile sidebar expansion and collapse animate without moving the toolbar',async()=>{
  await page.setViewportSize({width:600,height:850});const toolbar=await page.locator('.toolbar').boundingBox();
  const opened=await sample('.sidebar',()=>page.locator('#sidebar-toggle').click());const closed=await sample('.sidebar',()=>page.locator('#sidebar-toggle').click());
  for(const frames of [opened,closed])assert(new Set(frames.map(frame=>frame.transform)).size>2);assert.deepEqual(await page.locator('.toolbar').boundingBox(),toolbar);await page.setViewportSize({width:1440,height:960});
 });
 await step('conditional Settings sections expand/collapse and reverse without stale visibility',async()=>{
  await section('privacy');await settle('#settings-panel');
  await page.getByRole('combobox',{name:'Panic action',exact:true}).click();
  const collapsed=await sample('#panic-form',()=>page.getByRole('option',{name:'Return Home',exact:true}).click());assert(collapsed.some(frame=>frame.height>1&&frame.height<collapsed[0].height-1));await page.locator('#panic-form').waitFor({state:'hidden'});
  await page.getByRole('combobox',{name:'Panic action',exact:true}).click();const opened=await sample('#panic-form',()=>page.getByRole('option',{name:'Navigate to URL',exact:true}).click());assert(opened.some(frame=>frame.height>1&&frame.height<opened.at(-1).height-1));await settle('#panic-form');assert.equal(await page.locator('#panic-form').evaluate(node=>node.inert),false);
  await choose('Panic action','Switch to internal page');await choose('Panic action','Navigate to URL');await settle('#panic-form');assert(await page.locator('#panic-form').isVisible());assert.equal(await page.locator('#panic-form').evaluate(node=>node.inert),false);
 });
 await step('official favicon is an exact, centered, padded square with 16/32/48 PNG fallbacks offline',async()=>{
  await section('appearance');await page.locator('[data-theme-choice=purple]').click();
  const svgSource=await readFile('public/assets/void-favicon-white.svg','utf8'),original='data:image/png;base64,'+(await readFile('public/assets/void-logo-white.png')).toString('base64');
  const primary=page.locator('link[rel~=icon][sizes=any]');assert.equal(await primary.getAttribute('type'),'image/svg+xml');assert.equal(await primary.getAttribute('href'),'data:image/svg+xml;base64,'+Buffer.from(svgSource).toString('base64'));
  const svg=await page.evaluate(source=>{const doc=new DOMParser().parseFromString(source,'image/svg+xml'),image=doc.querySelector('image');return {box:doc.documentElement.getAttribute('viewBox'),ratio:Number(image.getAttribute('width'))/Number(image.getAttribute('height')),source:image.getAttribute('href')};},svgSource);assert.equal(svg.box,'0 0 64 64');assert(Math.abs(svg.ratio-1433/1098)<.000001);assert.equal(svg.source,original);
  assert.equal(await page.locator('link[rel~=icon]').count(),4);
  for(const size of [16,32,48]){
   const info=await page.locator(`link[rel~=icon][sizes="${size}x${size}"]`).evaluate(async link=>{const image=new Image();image.src=link.href;await image.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=image.naturalWidth;const context=canvas.getContext('2d');context.drawImage(image,0,0);const p=context.getImageData(0,0,canvas.width,canvas.height).data;let edge=0,visible=0;for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){const a=p[(y*canvas.width+x)*4+3];if(x===0||y===0||x===canvas.width-1||y===canvas.height-1)edge+=a;if(a)visible++;}return {width:image.naturalWidth,height:image.naturalHeight,edge,visible};});assert.deepEqual([info.width,info.height],[size,size]);assert.equal(info.edge,0);assert(info.visible>10);
  }
 });
 await step('all cloak presets, custom upload, theme changes, reset and reload retain the intended actual favicon',async()=>{
  const favicon=()=>page.locator('link[rel~=icon][sizes=any]').getAttribute('href');
  const presets=['Google','Google Docs','Google Classroom','Google Drive','Google Slides','Google Sheets','Gmail','Microsoft Word','Microsoft PowerPoint','Microsoft Excel','Microsoft OneDrive','Microsoft Teams','Blank'];
  for(const label of presets){await choose('Tab appearance preset',label);const chosen=await favicon();assert.equal(await page.locator('link[rel~=icon]').count(),1);await page.locator('[data-theme-choice=light]').click();assert.equal(await favicon(),chosen);await page.locator('[data-theme-choice=purple]').click();assert.equal(await favicon(),chosen);}
  const custom=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=80;canvas.height=40;const context=canvas.getContext('2d');context.fillStyle='#c05aff';context.fillRect(0,0,80,40);return canvas.toDataURL('image/png').split(',')[1];});await page.locator('#tab-icon-file').setInputFiles({name:'wide.png',mimeType:'image/png',buffer:Buffer.from(custom,'base64')});await page.waitForFunction(()=>JSON.parse(localStorage.getItem('void-iii:settings')).tabAppearance.icon==='upload');const chosen=await favicon();await page.reload();await page.locator('#settings-button').click();await page.locator('[data-section=appearance]').click();assert.equal(await favicon(),chosen);await page.locator('[data-theme-choice=midnight]').click();assert.equal(await favicon(),chosen);
  await page.locator('#reset-tab-appearance').click();assert.equal(await page.title(),'VOID III');assert.equal(await page.locator('link[rel~=icon]').count(),4);assert.match(await favicon(),/^data:image\/svg\+xml;base64,/);await page.reload();await page.locator('#start-input').waitFor();assert.equal(await page.locator('link[rel~=icon]').count(),4);
 });
 await step('reduced motion cancels in-flight JS animations and disables every CSS transition',async()=>{
  await page.locator('#quick-settings-button').evaluate(button=>button.click());await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>!document.querySelector('.quick-settings').getAnimations({subtree:true}).some(a=>a.playState==='running'));assert.equal(await page.locator('#new-tab').evaluate(node=>getComputedStyle(node).transitionDuration),'0s');await page.locator('[data-quick-close]').click();assert.equal(await page.locator('.quick-settings').count(),0);
  await page.emulateMedia({reducedMotion:'no-preference'});await section('appearance');await page.locator('[data-toggle=reduceMotion]').check();assert.equal(await page.locator('#new-tab').evaluate(node=>getComputedStyle(node).transitionDuration),'0s');await page.locator('#quick-settings-button').click();assert.equal(await page.locator('.quick-settings').evaluate(node=>node.getAnimations().length),0);await page.locator('[data-quick-close]').click();assert.equal(await page.locator('.quick-settings').count(),0);
 });
 assert.deepEqual(errors,[]);await page.screenshot({path:'test-results/motion-favicon-final.png'});
}catch(error){results.push({passed:false,error:error.stack});console.error(error.stack);await page.screenshot({path:'test-results/motion-favicon-failure.png'});process.exitCode=1;}
finally{await writeFile('test-results/motion-favicon.json',JSON.stringify({executedAt:new Date().toISOString(),results,errors},null,2));await browser.close();}

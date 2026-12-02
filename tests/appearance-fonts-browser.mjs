import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {fixtureOrigin,site,standaloneFixture,website} from './standalone-ui-fixture.mjs';
import {getGoogleFonts} from '../public/google-fonts-catalog.js';
const googleFonts=await getGoogleFonts();

const browser=await chromium.launch({executablePath:browserPath(),headless:true,chromiumSandbox:true});
const output='test-results/appearance-fonts/'+(process.env.VOID_BROWSER_REPORT||'chromium');
const context=await browser.newContext({viewport:{width:1240,height:850}});
const checks=[];
const errors=[];
const spaceMono=googleFonts.find(font=>font.id==='spacemono');
const fraunces=googleFonts.find(font=>font.id==='fraunces');
let downloads=0,offline=false;
try{
 await mkdir(output,{recursive:true});
 await standaloneFixture(context,{pageScrolling:true});
 await context.route('https://raw.githubusercontent.com/google/fonts/**',route=>{
  if(![spaceMono.source,fraunces.source].includes(route.request().url()))return route.abort();
  downloads++;
  return offline?route.abort():route.continue();
 });
 await context.addInitScript(()=>{
  try{
   if(!localStorage.getItem('void-iii:settings'))localStorage.setItem('void-iii:settings',JSON.stringify({scrollingWarningDismissed:true}));
  }catch{}
 });
 const page=await context.newPage();
 page.setDefaultTimeout(9000);
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(fixtureOrigin);
 await page.locator('#settings-button').waitFor();
 const go=async (section,target=page)=>{
  const panel=target.locator('.settings-panel');
  if(!await panel.isVisible())await target.locator('#settings-button').click();
  const tab=target.locator(`.settings-nav [data-section="${section}"]`);
  await tab.click();
  await target.waitForFunction(section=>document.querySelector('.settings-nav [aria-current=page]')?.dataset.section===section,section);
  assert.equal(await tab.getAttribute('aria-current'),'page');
  await panel.waitFor();
 };
 const snap=(name,target=page)=>target.screenshot({path:output+'/'+name+'.png',animations:'disabled'});
 const pass=label=>{checks.push(label);console.log('PASS',label);};
 const fontBody=(target=page)=>target.locator('body').evaluate(node=>getComputedStyle(node).fontFamily);
 const appFont=await fontBody();
 const appearance=page.locator('.settings-panel');
 const preview=page.locator('.theme-preview');
 await go('appearance');
 assert.deepEqual(await page.locator('[data-logo-choice]').evaluateAll(nodes=>nodes.map(node=>node.dataset.logoChoice)),['auto','white','black']);
 const miniature=()=>preview.evaluateAll(nodes=>nodes.map(node=>{
  const bar=getComputedStyle(node,'::before'),sample=getComputedStyle(node.querySelector('.theme-preview-search b'));
  return {color:sample.backgroundColor,surface:getComputedStyle(node).backgroundColor,layout:bar.borderBottomWidth};
 }));
 const purple=await miniature();
 await page.getByRole('button',{name:'Blue accent',exact:true}).click();
 const blue=await miniature();
 for(let i=0;i<blue.length;i++){
  assert.notEqual(blue[i].color,purple[i].color);
  if(i<2)assert.equal(blue[i].surface,purple[i].surface);
 }
 assert(blue.every(tile=>tile.color.includes('108, 168, 232')&&tile.layout==='0px'));
 await snap('01-blue-accent-vertical-previews');
 await page.locator('#custom-accent').click();
 await page.locator('#picker-hex').fill('#dc7a65');
 await page.locator('#picker-apply').click();
 await page.locator('[data-dropdown=tabsOrientation] button').first().click();
 await page.getByRole('option',{name:'Horizontal',exact:true}).click();
 const horizontal=await miniature();
 assert(horizontal.every(tile=>tile.color.includes('220, 122, 101')&&tile.layout==='1px'));
 await appearance.evaluate(node=>node.scrollTop=0);
 await snap('02-custom-accent-horizontal-previews');
 const peer=await context.newPage();
 await peer.goto(fixtureOrigin);
 await go('appearance',peer);
 await peer.waitForFunction(()=>document.documentElement.dataset.tabs==='horizontal'&&document.documentElement.style.getPropertyValue('--accent')==='#dc7a65');
 pass('Logo choice migration surface, theme surfaces, preset/custom accent, vertical/horizontal geometry, and settings peer');
 const sampleTab=page.getByRole('tab',{name:'Settings',exact:true});
 async function ring(locator){
  await page.keyboard.press('Tab');await locator.focus();
  const style=await locator.evaluate(async node=>{const row=node.matches('.tab-select')?node.closest('.tab-row'):null;const css=getComputedStyle(row||node);void css.boxShadow;await Promise.all((row||node).getAnimations().map(animation=>animation.finished.catch(()=>{})));return {focused:node.matches(':focus-visible'),outline:css.outlineStyle,offset:css.outlineOffset,width:css.outlineWidth,radius:css.borderRadius,tabRow:!!row,shadow:css.boxShadow};});
  assert.equal(style.focused,true,JSON.stringify(style));if(style.tabRow)assert.match(style.shadow,/1px inset/);else{assert.equal(style.outline,'solid');assert.equal(style.offset,'-2px');assert.equal(style.width,'1px');}assert.notEqual(style.radius,'0px');
  return style;
 }
 const focus={horizontal:await ring(sampleTab)};
 await snap('03-focused-horizontal-tab');
 focus.quickSettings=await ring(page.locator('#quick-settings-button'));
 await snap('04-focused-quick-settings');
 for(const selector of ['#metrics-button','.status-pill','#bookmark-current','.dropdown-trigger'])if(await page.locator(selector).first().isVisible()&&await page.locator(selector).first().isEnabled())await ring(page.locator(selector).first());
 await page.bringToFront();
 await sampleTab.click();
 assert.equal(await sampleTab.evaluate(node=>getComputedStyle(node).outlineStyle),'none');
 await page.locator('[data-dropdown=tabsOrientation] button').first().click();
 await page.getByRole('option',{name:'Vertical',exact:true}).click();
 focus.vertical=await ring(sampleTab);
 await page.setViewportSize({width:940,height:720});
 await ring(page.locator('#quick-settings-button'));
 await page.setViewportSize({width:1240,height:850});
 pass('Keyboard focus measures as a rounded 1px inset ring at -2px, pointer activation suppresses it');

 const list=page.locator('.font-manager-list');
 await list.scrollIntoViewIfNeeded();
 await list.evaluate(node=>node.scrollTop=0);
 const railFor=owner=>owner.evaluate(node=>document.querySelector(`.scrollbar-layer[data-scroll-owner="${node.id}"] .scrollbar-rail`)?.getAttribute('d'));
 await page.waitForFunction(()=>document.querySelector('.font-manager-list')?.dataset.scrollReady==='true');
 const managerRail=await railFor(list);
 assert.doesNotMatch(managerRail,/ A /,'The resting rail must stay straight until elastic overscroll');
 const scrollbarPoint=(owner,fraction)=>owner.evaluate((node,fraction)=>{
  const track=document.querySelector(`.scrollbar-layer[data-scroll-owner="${node.id}"] .scrollbar-rail`);
  const point=track.getPointAtLength(track.getTotalLength()*fraction);
  return new DOMPoint(point.x,point.y).matrixTransform(track.getScreenCTM()).toJSON();
 },fraction);
 const thumb=await list.evaluate(node=>{
  const hit=document.querySelector(`.scrollbar-layer[data-scroll-owner="${node.id}"] .scrollbar-hit`);
  const point=hit.getPointAtLength(Number(hit.dataset.start)+Number(hit.dataset.length)*.5);
  return new DOMPoint(point.x,point.y).matrixTransform(hit.getScreenCTM()).toJSON();
 });
 await snap('05-curved-font-manager');
 const targetAt=point=>page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.outerHTML.slice(0,200),point);
 const beforeDrag=await list.evaluate(node=>node.scrollTop);
 await page.mouse.move(thumb.x,thumb.y);await page.mouse.down();
 assert.equal(await list.evaluate(node=>document.querySelector(`.scrollbar-layer[data-scroll-owner="${node.id}"]`).dataset.dragging),'y',await targetAt(thumb));
 await page.mouse.move(thumb.x,thumb.y+110,{steps:7});await page.mouse.up();
 assert(await list.evaluate(node=>node.scrollTop)>beforeDrag);
 const track=await scrollbarPoint(list,.11);
 assert.match(await targetAt(track),/scrollbar-rail-hit/);
 await page.mouse.click(track.x,track.y);
 await page.waitForFunction(()=>document.querySelector('.font-manager-list').scrollTop<10);
 await snap('05-curved-font-manager');
 const browse=page.getByRole('button',{name:'Browse Fonts'});
 await browse.click();
 const dialog=page.getByRole('dialog',{name:'Browse Google Fonts'});
 await dialog.waitFor();
 assert.equal(downloads,0);
 assert.equal(await dialog.evaluate(node=>node.scrollWidth<=node.clientWidth+1),true);
 await snap('06-google-font-browser');
 await dialog.getByRole('combobox',{name:'Font category'}).click();await dialog.getByRole('option',{name:'Monospace',exact:true}).click();
 const search=dialog.getByRole('searchbox');await search.fill('Space Mono');
 const row=dialog.locator('[data-google-font=spacemono]');await row.waitFor();
 assert.equal(await dialog.locator('[data-google-font]').count(),1);
 await row.getByRole('button',{name:'Preview Space Mono'}).click();
 await dialog.getByRole('status').filter({hasText:'Previewing Space Mono.'}).waitFor({timeout:25000});
 assert.equal(downloads,1);
 assert.match(await fontBody(),/VOID-Google-Preview/);
 assert.match(await page.locator('.identity span').evaluate(node=>getComputedStyle(node).fontFamily),/SF Pro/);
 await snap('07-live-font-preview');
 await dialog.getByRole('button',{name:'Revert Preview'}).click();
 assert.equal(await fontBody(),appFont);
 await row.getByRole('button',{name:'Preview Space Mono'}).click();
 await dialog.getByRole('status').filter({hasText:'Previewing Space Mono.'}).waitFor({timeout:25000});
 await row.getByRole('button',{name:'Install Space Mono'}).click();
 await row.getByRole('button',{name:'Apply Space Mono'}).waitFor();
 assert.equal(downloads,2,'Install must reuse the preview binary');
 await peer.waitForFunction(()=>document.querySelector('.font-manager-row small')?.textContent.includes('Google Fonts'));
 await row.getByRole('button',{name:'Apply Space Mono'}).click();
 await row.getByRole('button',{name:'Selected Space Mono'}).waitFor();
 await peer.waitForFunction(()=>getComputedStyle(document.body).fontFamily.includes('VOID-custom-font-'));
 assert.match(await fontBody(),/VOID-custom-font-/);
 await snap('08-installed-font-selection');
 await dialog.getByRole('button',{name:'Close',exact:true}).click();
 await dialog.waitFor({state:'detached'});
 offline=true;
 await page.reload();await go('appearance');
 await page.waitForFunction(()=>[...document.fonts].some(face=>face.family.includes('VOID-custom-font-')&&face.status==='loaded'));
 assert.match(await fontBody(),/VOID-custom-font-/);
 await page.getByRole('button',{name:'Browse Fonts'}).click();
 await dialog.getByRole('searchbox').fill('Fraunces');
 await dialog.getByRole('button',{name:'Preview Fraunces'}).click();
 await dialog.getByRole('status').filter({hasText:'Cannot reach Google Fonts'}).waitFor();
 assert.match(await fontBody(),/VOID-custom-font-/);
 await dialog.getByRole('button',{name:'Close',exact:true}).click();
 await go('general',peer);
 const sync=peer.getByRole('checkbox',{name:'Automatically Sync Settings',exact:true});
 await sync.uncheck();
 await go('appearance',peer);
 const installed=page.locator('.font-manager-row').filter({hasText:'Space Mono'});
 await installed.getByRole('button',{name:'Delete',exact:true}).click();
 await page.getByRole('button',{name:'Delete',exact:true}).last().click();
 await installed.waitFor({state:'detached'});
 assert.match(await fontBody(peer),/VOID-custom-font-/, 'The paused peer must retain its own selected font');
 await go('general',peer);
 await sync.check();
 await peer.waitForFunction(()=>!getComputedStyle(document.body).fontFamily.includes('VOID-custom-font-'));
 assert.equal(await fontBody(),appFont);
 pass('Live public font download, cancellation, reuse on install, actual offline font persistence, shared binary selection and deletion, sync pause and rejoin, and offline error');
 offline=false;
 await page.evaluate(async()=>{
  const db=await new Promise((resolve,reject)=>{
   const request=indexedDB.open('void-iii:fonts:v1');
   request.onsuccess=()=>resolve(request.result);request.onerror=reject;
  });
  await new Promise((resolve,reject)=>{
   const tx=db.transaction('fonts','readwrite'),store=tx.objectStore('fonts');
   for(let n=0;n<20;n++)store.add({id:'custom-font-'+n.toString(16).padStart(64,'0'),name:'Quota fixture '+n,bytes:new ArrayBuffer(44),size:44,format:'ttf',created:0});
   tx.oncomplete=resolve;tx.onerror=reject;
  });
  db.close();
 });
 await page.getByRole('button',{name:'Browse Fonts'}).click();
 await dialog.getByRole('searchbox').fill('Space Mono');
 await dialog.getByRole('button',{name:'Install Space Mono'}).click();
 await dialog.getByRole('status').filter({hasText:'Font storage limit reached'}).waitFor({timeout:25000});
 await dialog.getByRole('button',{name:'Close',exact:true}).click();
 await dialog.waitFor({state:'detached'});
 pass('IndexedDB quota errors are shown without changing the selected font');
 await list.scrollIntoViewIfNeeded();
 const owner=await list.getAttribute('id');
 const oldLayer=await page.locator('.scrollbar-layer[data-scroll-owner="'+owner+'"]').elementHandle();
 await go('about');
 await page.waitForFunction(layer=>!layer.isConnected,oldLayer);

 const link=page.getByRole('link',{name:'GUST',exact:true});
 function spacing(){return link.evaluate(node=>{
  const marker=getComputedStyle(node,'::after');
  const following=node.nextSibling,range=document.createRange();
  range.setStart(following,0);range.setEnd(following,3);
  return {size:parseFloat(marker.inlineSize),gap:parseFloat(marker.marginInlineStart),next:range.getBoundingClientRect().left,duration:marker.transitionDuration};
 });}
 await page.mouse.move(0,0);
 const idle=await spacing();
 assert.equal(idle.size,0);assert.equal(idle.gap,0);
 await snap('09-credits-link-idle');
 await link.hover();
 await page.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector('#credits-inspiration a'),'::after').inlineSize)>8);
 const hover=await spacing();
 assert(hover.next-idle.next>10);
 await snap('10-credits-link-hover');
 await page.mouse.move(0,0);await page.keyboard.press('Tab');await link.focus();
 await page.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector('#credits-inspiration a'),'::after').inlineSize)>8);
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal((await spacing()).duration,'0s');
 await go('privacy');
 await page.locator('#panic-action button').first().click();
 await page.getByRole('option',{name:'Close VOID III Tab',exact:true}).click();
 assert(await page.locator('#panic-close-help').isVisible());
 await page.locator('#panic-close-disclosure').click();
 assert.match(await page.locator('#panic-close-help p').textContent(),/no supported setting.*Command \+ W.*Ctrl \+ W/);
 const websiteToggle=target=>target.locator('[data-toggle=pageScrollbars]');
 const openTestSite=async target=>{
  const address=target.locator('#address');
  await address.fill(site+'/scrolling');await address.press('Enter');
  await website(target).locator('#eligible').waitFor();
 };
 await go('appearance');
 assert.equal(await websiteToggle(page).isChecked(),false);
 await openTestSite(page);
 let sitePanel=website(page).locator('#eligible');
 assert.equal(await sitePanel.evaluate(node=>node.classList.contains('scroll-managed')),false);
 await go('appearance');await websiteToggle(page).check();await openTestSite(page);
 sitePanel=website(page).locator('#eligible');
 await website(page).locator('#eligible[data-scroll-ready=true]').waitFor();
 const websiteRail=await sitePanel.evaluate(node=>node.querySelector('.scrollbar-rail').getAttribute('d'));
 assert.doesNotMatch(websiteRail,/ A /,'An idle website rail must stay straight');
 assert.equal(await website(page).locator('#optout').evaluate(node=>node.classList.contains('scroll-managed')),false);
 await go('appearance');await websiteToggle(page).uncheck();
 pass('Proxied frame uses the curved renderer when enabled and respects a website hiding its own scrollbar');

 if(process.env.VOID_APPEARANCE_PACKAGE){
  const packagedOrigin='https://void-appearance-package.test';
  const packaged=await browser.newContext({reducedMotion:'reduce',viewport:{width:1240,height:850}});
  await packaged.routeWebSocket('**/*',ws=>ws.close());
  const paths={
   '/previous':'candidates/exit-confirmation/VOID-III.html',
   '/candidate':process.env.VOID_APPEARANCE_PACKAGE,
  };
  await packaged.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==packagedOrigin)return route.abort();
   if(paths[url.pathname])return route.fulfill({body:await readFile(paths[url.pathname]),contentType:'text/html'});
   if(url.pathname.startsWith('/close-check/'))return route.fulfill({body:'<!doctype html><button onclick="window.open(\'/close-check/popup\')">Open popup</button>',contentType:'text/html'});
   return route.abort();
  });
  for(const variant of ['previous','candidate']){
   const packed=await packaged.newPage();
   await packed.goto(packagedOrigin+'/'+variant);
   await packed.getByRole('button',{name:'I understand',exact:true}).click();
   await go('appearance',packed);
   await packed.locator('[data-dropdown=tabsOrientation] button').first().click();
   await packed.getByRole('option',{name:'Horizontal',exact:true}).click();
   await packed.keyboard.press('Tab');
   await packed.getByRole('tab',{name:'Settings',exact:true}).focus();await snap('11-'+variant+'-horizontal-focus',packed);
   await packed.locator('#quick-settings-button').focus();await snap('12-'+variant+'-quick-settings-focus',packed);
   if(variant==='candidate'){
    await packed.getByRole('button',{name:'Browse Fonts'}).click();
    await packed.getByRole('dialog',{name:'Browse Google Fonts'}).waitFor();
   }
   await packed.close();
  }
  const manual=await packaged.newPage();
  await manual.goto(packagedOrigin+'/close-check/first');
  await manual.goto(packagedOrigin+'/close-check/second');
  await manual.evaluate(()=>window.close());
  assert.equal(manual.isClosed(),false);
  const opened=manual.waitForEvent('popup');
  await manual.getByRole('button',{name:'Open popup'}).click();
  const popup=await opened;
  await Promise.all([popup.waitForEvent('close'),popup.evaluate(()=>setTimeout(()=>window.close(),0))]);
  await packaged.close();
  pass('Exact standalone package initialized on an isolated test origin. Browser refused script close for a manually opened tab with history and allowed it for a script-opened popup');
 }
 assert.deepEqual(errors,[]);
 pass('Settings cleanup, measured inline spacing, hover and keyboard link reveal, Reduce Motion, and Panic guidance');
 const report={browser:browser.version(),checks,focus,spacing:{idle,hover},fontManagerRail:managerRail,downloads};
 await writeFile(output+'/results.json',JSON.stringify(report,null,2)+'\n');
}catch(error){console.error('Application errors',errors);throw error;}finally{await browser.close();}

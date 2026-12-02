import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { startServers } from '../server/index.mjs';
import { resolvePublicHost } from '../server/security.mjs';
import { startFixture } from './fixture.mjs';
import { browserPath } from './browser-path.mjs';
await mkdir('test-results',{recursive:true});
const fixture=await startFixture();
const servers=await startServers({port:3600,enginePort:3601,fixtureMode:true,resolver:host=>host==='fixture.void.test'?'127.0.0.1':resolvePublicHost(host)});
const browser=await chromium.launch({headless:true,executablePath:browserPath()});
const context=await browser.newContext({viewport:{width:1440,height:960},permissions:['clipboard-read','clipboard-write']});
const page=await context.newPage(),results=[],errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message);});
page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log('CONSOLE',m.text());}});
page.on('dialog',d=>d.dismiss());
const pref=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('void-iii:settings')));
const choose=async(label,value)=>{await page.getByRole('combobox',{name:label,exact:true}).click();await page.getByRole('option',{name:value,exact:true}).click();};
const section=async id=>{if(!await page.locator('.settings-nav').isVisible()){if(!await page.locator('#settings-button').isVisible())await page.locator('#sidebar-toggle').click();await page.locator('#settings-button').click();}await page.locator(`[data-section="${id}"]`).click();};
const open=async url=>{await page.locator('#address').fill(url);await page.locator('#address').press('Enter');};
const waitTitle=title=>page.waitForFunction(title=>document.querySelector('.tab-row.active .tab-text')?.textContent===title,title,{timeout:20000});
const web=async()=>{for(let attempt=0;attempt<80;attempt++){const owner=page.frames().find(f=>f.url()==='http://localhost:3601/');for(const frame of owner?.childFrames()||[])if(await frame.frameElement().then(el=>el.isVisible()).catch(()=>false))return frame;await page.waitForTimeout(25);}throw new Error('No visible proxy frame after the asynchronous selection completed');};
const step=async(name,fn)=>{try{await fn();results.push({name,passed:true});console.log('PASS',name);}catch(e){results.push({name,passed:false,error:e.message});await page.screenshot({path:'test-results/overhaul-failure.png',animations:'disabled'});throw e;}};
const menu=async()=>{await page.locator('.statusbar').click({button:'right'});};
try {
 await page.goto('http://localhost:3600');
 await step('Home, new branding, and the single trailing New Tab control',async()=>{
  await page.locator('#start-input').waitFor();assert.equal(await page.locator('#tab-actions,#toolbar-new-tab').count(),0);assert.equal(await page.locator('#new-tab').count(),1);
  assert.ok(await page.locator('#tab-strip').evaluate(el=>el.lastElementChild.id==='new-tab'));assert.equal((await pref()).newTab,'home');
  await page.locator('#new-tab').click();assert.equal(await page.locator('.tab-row').count(),2);assert.equal(await page.locator('.tab-row.active .tab-text').innerText(),'Home');
 });
 await step('address input retains slashes, selection, pasted text, and edits during background state updates',async()=>{
  await open('http://fixture.void.test:3909/');await waitTitle('Proxy fixture');await page.locator('#address').fill('');
  for(const character of 'https://example.com/a//b?q=x%2Fy#fragment') {await page.locator('#address').pressSequentially(character);}
  assert.equal(await page.locator('#address').inputValue(),'https://example.com/a//b?q=x%2Fy#fragment');
  await (await web()).locator('#counter').click();assert.equal(await page.locator('#address').inputValue(),'https://example.com/a//b?q=x%2Fy#fragment');
  await page.locator('#address').focus();await page.locator('#address').press('Home');await page.locator('#address').press('ArrowRight');const selection=await page.locator('#address').evaluate(el=>[el.selectionStart,el.selectionEnd]);
  await (await web()).locator('#push').click();await waitTitle('Client route');assert.equal(await page.locator('#address').inputValue(),'https://example.com/a//b?q=x%2Fy#fragment');assert.deepEqual(await page.locator('#address').evaluate(el=>[el.selectionStart,el.selectionEnd]),selection);
  await page.locator('#address').press('Escape');assert.match(await page.locator('#address').inputValue(),/client-route/);
 });
 await step('Home hides and restores the existing live page',async()=>{
  await page.locator('#home-button').click();assert.ok(await page.locator('#start-input').isVisible());const before=page.frames().length;await page.locator('#forward').click();await waitTitle('Client route');assert.equal(await (await web()).locator('#counter').innerText(),'Count 1');assert.equal(page.frames().length,before);
 });
 await step('top Settings navigation preserves section and fixed size',async()=>{
  await section('appearance');const shape=await page.locator('.settings-layout').boundingBox(),nav=await page.locator('.settings-nav').boundingBox(),panel=await page.locator('.settings-panel').boundingBox();assert.ok(nav.y<panel.y&&nav.width>800);
  for(const id of ['general','browsing','shortcuts','privacy','advanced','about']){await section(id);assert.equal((await page.locator('.settings-layout').boundingBox()).height,shape.height);}
  await page.locator('#home-button').click();await page.locator('#settings-button').click();assert.equal(await page.locator('[data-section=about]').getAttribute('aria-current'),'page');
 });
 await step('all appearance sliders apply, reset individually, and retain defaults',async()=>{
  await section('appearance');assert.equal(await page.locator('[data-slider]').count(),10);
  for(const input of await page.locator('[data-slider]').all()){const key=await input.getAttribute('data-slider');await input.press('ArrowRight');assert.notEqual(await page.locator(`[data-slider-value=${key}]`).innerText(),'Default');await page.locator(`[data-reset-slider=${key}]`).click();assert.equal(await page.locator(`[data-slider-value=${key}]`).innerText(),'Default');}
  await page.locator('#appearance-fontSize').press('End');assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).fontSize),'17px');
  await page.locator('#appearance-radius').press('End');assert.equal(await page.locator('#address-form').evaluate(el=>getComputedStyle(el).borderRadius),'20px');
  await page.locator('#reset-appearance').click();assert.equal((await pref()).appearance.fontSize,13);assert.equal((await pref()).appearance.radius,8);
 });
 await step('Quick Settings shares theme, density, bookmarks, and layout state',async()=>{
  await page.locator('#quick-settings-button').click();await choose('Quick theme','Midnight');assert.equal((await pref()).appearance.theme,'midnight');
  await choose('Quick density','Compact');assert.equal((await pref()).appearance.density,85);assert.equal(await page.locator('[data-slider-value=density]').innerText(),'85%');
  await choose('Quick tab orientation','Horizontal');assert.equal(await page.locator('#tab-strip').evaluate(el=>el.parentElement.id),'horizontal-tabs');
  await page.locator('.quick-settings').getByLabel('Show bookmarks bar').uncheck();assert.equal(await page.locator('#bookmarks-bar').isVisible(),false);
  await page.locator('.quick-settings').getByLabel('Show bookmarks bar').check();await page.getByRole('button',{name:'Close Quick Settings',exact:true}).click();
  assert.equal((await pref()).tabsOrientation,'horizontal');await choose('Tab orientation','Vertical');assert.equal(await page.locator('#tab-strip').evaluate(el=>el.parentElement.className),'sidebar');
 });
 await step('bookmark add, open, reorder, copy, remove, and orientations',async()=>{
  await open('http://fixture.void.test:3909/');await waitTitle('Proxy fixture');await page.locator('#bookmark-current').click();
  await open('http://fixture.void.test:3909/next');await waitTitle('Next page');await page.locator('#bookmark-current').click();assert.equal(await page.locator('#bookmarks-bar .bookmark').count(),2);
  await page.locator('#bookmarks-bar .bookmark').last().click({button:'right'});await page.getByRole('menuitem',{name:'Move earlier',exact:true}).click();assert.equal(await page.locator('#bookmarks-bar .bookmark').first().innerText(),'Next page');
  await page.locator('#bookmarks-bar .bookmark').first().press('Alt+ArrowRight');assert.equal(await page.locator('#bookmarks-bar .bookmark').first().innerText(),'Proxy fixture');
  await page.locator('#bookmarks-bar .bookmark').last().dragTo(page.locator('#bookmarks-bar .bookmark').first());assert.equal(await page.locator('#bookmarks-bar .bookmark').first().innerText(),'Next page');
  await page.locator('#bookmarks-bar .bookmark').first().click({button:'right'});await page.getByRole('menuitem',{name:'Copy address',exact:true}).click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'http://fixture.void.test:3909/next');
  await section('appearance');await choose('Bookmarks orientation','Vertical');assert.ok((await page.locator('#bookmarks-bar').boundingBox()).height>300);
  await page.locator('#bookmarks-bar .bookmark').first().click();await waitTitle('Next page');
  await page.locator('#bookmarks-bar .bookmark').first().click({button:'right'});await page.getByRole('menuitem',{name:'Remove bookmark',exact:true}).click();await page.getByRole('button',{name:'Remove',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});assert.equal(await page.locator('#bookmarks-bar .bookmark').count(),1);
 });
 await step('layout changes preserve live tabs and persisted bookmark order',async()=>{
  await page.locator('#bookmarks-bar .bookmark').click();await waitTitle('Proxy fixture');await (await web()).locator('#counter').click();await section('appearance');await choose('Tab orientation','Horizontal');await choose('Bookmarks orientation','Horizontal');await page.locator('.tab-select').filter({hasText:'Proxy fixture'}).last().click();assert.equal(await (await web()).locator('#counter').innerText(),'Count 1');
  await section('general');await choose('Startup behavior','Restore previous tabs');const count=await page.locator('.tab-row').count();await page.getByRole('checkbox',{name:'Confirm before closing multiple tabs',exact:true}).uncheck();await page.reload();assert.equal(await page.locator('.tab-row').count(),count);assert.equal((await pref()).tabsOrientation,'horizontal');assert.equal(await page.locator('#bookmarks-bar .bookmark').count(),1);
 });
 await step('context menu keyboard actions and native editing are preserved',async()=>{
  await menu();assert.ok(await page.getByRole('menuitem',{name:'Open Home',exact:true}).isVisible());await page.getByRole('menu').press('Escape');assert.equal(await page.getByRole('menu').count(),0);
  await page.locator('#address').click({button:'right'});assert.equal(await page.getByRole('menu').count(),0);await page.keyboard.press('Escape');
  const count=await page.locator('.tab-row').count();await menu();await page.getByRole('menuitem',{name:'New tab',exact:true}).click();assert.equal(await page.locator('.tab-row').count(),count+1);
  await menu();await page.getByRole('menuitem',{name:'Close tab',exact:true}).click();assert.equal(await page.locator('.tab-row').count(),count);await menu();await page.getByRole('menuitem',{name:'Reopen closed tab',exact:true}).click();assert.equal(await page.locator('.tab-row').count(),count+1);
 });
 await step('four search engines remain synchronized and Google still asks first',async()=>{
  await page.getByRole('combobox',{name:'Search engine',exact:true}).click();assert.equal(await page.getByRole('option').count(),5);assert.equal(await page.getByRole('option',{name:'Add Custom Search Engine…',exact:true}).count(),1);assert.equal(await page.getByRole('option',{name:'Startpage'}).count(),0);await page.getByRole('option',{name:'Google',exact:true}).click();await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});assert.equal((await pref()).searchEngine,'bing');
 });
 await step('new defaults, recording conflicts, reset, and text input coexist',async()=>{
  assert.equal((await pref()).shortcuts.newTab,null);await section('shortcuts');await page.locator('[data-record=newTab]').click();await page.keyboard.press('Alt+T');await page.locator('.shortcut-recorder').waitFor({state:'detached'});const count=await page.locator('.tab-row').count();await page.locator('.statusbar').click();await page.keyboard.press('Alt+T');assert.equal(await page.locator('.tab-row').count(),count+1);
  await section('shortcuts');await page.locator('[data-record=closeTab]').click();await page.keyboard.press('Alt+W');await page.locator('.shortcut-recorder').waitFor({state:'detached'});await page.locator('[data-record=newTab]').click();await page.keyboard.press('Alt+W');assert.match(await page.locator('.shortcut-recorder .field-error').innerText(),/Already used/);await page.keyboard.press('Control+Shift+Y');await page.locator('.shortcut-recorder').waitFor({state:'detached'});assert.equal((await pref()).shortcuts.newTab,'Control+Shift+KeyY');await page.locator('[data-reset-shortcut=newTab]').click();assert.equal((await pref()).shortcuts.newTab,null);
  await page.locator('#address').fill('https://');await page.locator('#address').pressSequentially('example.com');assert.equal(await page.locator('#address').inputValue(),'https://example.com');await page.locator('#address').press('Escape');
 });
 await step('metrics use real requests, storage, tab counts, and scoped page timings',async()=>{
  await open('http://fixture.void.test:3909/');await waitTitle('Proxy fixture');await page.locator('#metrics-button').click();await page.locator('#metrics-refresh:not([disabled])').waitFor();
  const text=await page.locator('.metrics-content').innerText();assert.match(text,/localhost:3601\/wisp/);assert.match(text,/Browser page cache\s+Unavailable/);assert.match(text,/fixture.void.test/);assert.match(text,/Active handlers/);assert.ok(!text.includes('undefined'));await page.locator('#metrics-refresh').click();await page.locator('#metrics-refresh:not([disabled])').waitFor();await page.locator('#metrics-close').click();await page.locator('dialog').waitFor({state:'detached'});
  await open('http://fixture.void.test:3909/slow');await page.waitForFunction(()=>document.querySelector('#browser-status').dataset.state==='loading');await page.locator('#metrics-button').click();await page.locator('#metrics-refresh:not([disabled])').waitFor();const active=await page.locator('.metrics-group').filter({hasText:'Active handlers'}).locator('dd').first().innerText();assert.ok(Number(active)>0);await page.locator('#metrics-close').click();await page.locator('dialog').waitFor({state:'detached'});await page.locator('#reload').click();await context.setOffline(true);await page.waitForFunction(()=>document.querySelector('#browser-status').dataset.state==='disconnected');await context.setOffline(false);
 });
 await step('Widgets are completely absent and bottom bar is unified',async()=>{assert.equal(await page.locator('#utility,#utility-handle,#utility-panel,.browser-status-area').count(),0);assert.equal(await page.locator('.statusbar #metrics-button').count(),1);assert.equal(await page.locator('.statusbar #browser-status').count(),1);});
 await step('reduced motion, appearance extremes, overflow, and mobile controls',async()=>{
  await section('appearance');await page.getByRole('checkbox',{name:'Reduce motion',exact:true}).check();assert.equal(await page.locator('.settings-indicator').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');await page.getByRole('checkbox',{name:'Reduce motion',exact:true}).uncheck();
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.settings-indicator').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('#appearance-fontSize').press('End');await page.locator('#appearance-controlHeight').press('End');await page.locator('#appearance-panelSpacing').press('End');await page.locator('#appearance-sidebarWidth').press('End');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.locator('#reset-appearance').click();
  await page.screenshot({path:'test-results/overhaul-desktop.png',animations:'disabled'});await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.ok((await page.locator('.viewport').boundingBox()).width>300);assert.ok(await page.locator('#quick-settings-button').isVisible());await page.locator('#quick-settings-button').click();assert.ok(await page.locator('.quick-settings').isVisible());await page.getByRole('button',{name:'Close Quick Settings'}).click();await page.screenshot({path:'test-results/overhaul-mobile.png',animations:'disabled'});await choose('Bookmarks orientation','Vertical');assert.equal(await page.locator('.settings-panel').evaluate(el=>el.scrollWidth>el.clientWidth),false);await choose('Tab orientation','Vertical');await page.locator('#sidebar-toggle').click();assert.ok(await page.locator('#new-tab').isVisible());await page.locator('#home-button').click();assert.ok(await page.locator('#start-input').isVisible());
 });
 await step('no major application console errors',()=>assert.deepEqual(errors,[]));
}catch(error){console.error(error.stack);process.exitCode=1;}finally{
 await writeFile('test-results/overhaul-results.json',JSON.stringify({executedAt:new Date().toISOString(),results,errors},null,2));await browser.close();fixture.closeAllConnections();fixture.close();servers.shell.closeAllConnections();servers.engine.closeAllConnections();await servers.close();
}

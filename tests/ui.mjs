import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { startServers } from '../server/index.mjs';
import { resolvePublicHost } from '../server/security.mjs';
import { startFixture } from './fixture.mjs';
import { browserPath } from './browser-path.mjs';
await mkdir('test-results',{recursive:true});
const fixture=await startFixture();
const servers=await startServers({port:3500,enginePort:3501,fixtureMode:true,resolver:host=>host==='fixture.void.test'?'127.0.0.1':resolvePublicHost(host)});
const browser=await chromium.launch({headless:true,executablePath:browserPath()});
const context=await browser.newContext({viewport:{width:1440,height:960},hasTouch:true});
await context.addInitScript(()=>{
  if(location.port!=='3500'||sessionStorage.getItem('ui-test-seeded'))return;
  sessionStorage.setItem('ui-test-seeded','yes');
  localStorage.setItem('void-iii:settings',JSON.stringify({restoreTabs:true,newWindowTabs:false}));
  localStorage.setItem('void-iii:appearance',JSON.stringify({theme:'midnight',accent:'#70bba0',font:'mono',motion:false}));
  localStorage.setItem('void-iii:tabs',JSON.stringify({tabs:[{url:'void://appearance'},{url:'void://credits'},{url:'http://fixture.void.test:3909/'}],activeIndex:0}));
});
const page=await context.newPage();
const errors=[],results=[];
page.on('pageerror',error=>{errors.push(error.message);console.log('PAGEERROR',error.message);});
page.on('console',message=>{if(message.type()==='error'){errors.push(message.text());console.log('CONSOLE',message.text().slice(0,300));}});
let nativeDialogs=0;page.on('dialog',async dialog=>{nativeDialogs++;await dialog.dismiss();});
const pref=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('void-iii:settings')));
const choose=async(label,option)=>{await page.getByRole('combobox',{name:label,exact:true}).click();await page.getByRole('option',{name:option,exact:true}).click();};
const section=async id=>{if(!await page.locator('.settings-nav').isVisible())await page.locator('#settings-button').click();await page.locator(`[data-section="${id}"]`).click();};
const step=async(name,action)=>{try{await action();results.push({name,passed:true});console.log('PASS',name);}catch(error){results.push({name,passed:false,error:error.message});console.log('FAIL',name,error.message);await page.screenshot({path:'test-results/ui-failure.png',animations:'disabled'});throw error;}};
const activeWeb=async()=>{const start=Date.now();while(Date.now()-start<15000){const owner=page.frames().find(frame=>frame.url()==='http://localhost:3501/');for(const frame of owner?.childFrames()||[])if(await frame.frameElement().then(el=>el.isVisible()).catch(()=>false))return frame;await page.waitForTimeout(50);}throw new Error('No visible proxy frame');};
try{
 await page.goto('http://localhost:3500');
 await step('legacy appearance, tabs, and restoration migrate to unified settings',async()=>{
  assert.equal((await pref()).appearance.font,'jetbrains');assert.equal((await pref()).appearance.accent,'#70bba0');
  assert.equal((await pref()).appearance.motion,false);assert.equal((await pref()).startup,'restore');
  assert.equal(await page.locator('.tab-row').count(),3);assert.equal(await page.locator('#address').inputValue(),'void://settings/appearance');
  assert.equal(await page.locator('.sidebar-footer').getByRole('button',{name:'Appearance',exact:true}).count(),0);
  assert.equal(await page.locator('html').getAttribute('data-theme'),'midnight');
 });
 await step('seven sections keep fixed panel dimensions and independent scrolling',async()=>{
  const start=await page.locator('.settings-layout').boundingBox();
  for(const id of ['general','appearance','browsing','shortcuts','privacy','advanced','about']){await section(id);const box=await page.locator('.settings-layout').boundingBox();assert.equal(box.height,start.height);assert.equal(box.width,start.width);assert.equal(await page.locator(`[data-section="${id}"]`).getAttribute('aria-current'),'page');}
  await section('shortcuts');await page.locator('.settings-panel').evaluate(el=>el.scrollTop=300);const nav=await page.locator('.settings-nav').boundingBox();assert.ok(nav.y<(await page.locator('.settings-panel').boundingBox()).y);
  await section('appearance');assert.equal(await page.locator('.settings-panel').evaluate(el=>el.scrollTop),0);
  await page.screenshot({path:'test-results/settings-overhaul.png',animations:'disabled'});
 });
 await step('theme cards and perfectly centered accent controls update immediately',async()=>{
  await page.locator('[data-theme-choice="purple"]').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'purple');
  await page.getByRole('button',{name:'Rose accent',exact:true}).click();
  const centered=await page.locator('[data-accent="#d483b5"]').evaluate(el=>{const a=el.getBoundingClientRect(),b=el.querySelector('svg').getBoundingClientRect();return Math.abs((a.x+a.width/2)-(b.x+b.width/2))<.2&&Math.abs((a.y+a.height/2)-(b.y+b.height/2))<.2;});assert.ok(centered);
  assert.equal(await page.locator('input[type=color]').count(),0);
 });
 await step('custom picker validates hex, previews, cancels, and applies persistent color',async()=>{
  const original=(await pref()).appearance.accent;
  await page.locator('#custom-accent').click();await page.locator('#picker-hex').fill('#1234ab');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--accent')),'#1234ab');assert.equal((await pref()).appearance.accent,original);
  await page.locator('#picker-hex').fill('invalid');assert.equal(await page.locator('#picker-apply').isDisabled(),true);
  await page.locator('#picker-cancel').click();await page.waitForFunction(color=>getComputedStyle(document.documentElement).getPropertyValue('--accent')===color,original);
  await page.locator('#custom-accent').click();await page.locator('#picker-hex').fill('#1234ab');await page.locator('#picker-apply').click();
  assert.equal((await pref()).appearance.accent,'#1234ab');assert.equal(await page.locator('#saved-custom-accent').getAttribute('aria-pressed'),'true');
  assert.ok(await page.locator('#custom-accent svg').isVisible());
  await page.reload();assert.equal((await pref()).appearance.accent,'#1234ab');
 });
 await step('color-map pointer, touch, keyboard, hue and outside dismissal work',async()=>{
  await page.locator('#custom-accent').click();const map=await page.locator('.color-map').boundingBox();
  await page.mouse.move(map.x+map.width*.2,map.y+map.height*.2);await page.mouse.down();await page.mouse.move(map.x+map.width*.8,map.y+map.height*.6);await page.mouse.up();
  const before=await page.locator('#picker-hex').inputValue();await page.locator('.color-map').press('ArrowLeft');assert.notEqual(await page.locator('#picker-hex').inputValue(),before);
  await page.touchscreen.tap(map.x+map.width*.1,map.y+map.height*.1);assert.ok(Number(await page.locator('.color-map').getAttribute('aria-valuenow'))<15);
  const hue=await page.locator('#picker-hue').inputValue();await page.locator('#picker-hue').press('ArrowRight');assert.notEqual(await page.locator('#picker-hue').inputValue(),hue);
  await page.mouse.click(5,5);assert.equal(await page.locator('dialog[open]').count(),0);assert.equal((await pref()).appearance.accent,'#1234ab');
 });
 await step('font menu previews ten choices, loads local fonts and persists density/motion',async()=>{
  await choose('Interface font','Inter');await page.evaluate(()=>document.fonts.load('12px Inter'));assert.ok(await page.evaluate(()=>document.fonts.check('12px Inter')));
  assert.equal((await pref()).appearance.font,'inter');await page.getByRole('combobox',{name:'Interface font',exact:true}).click();assert.equal(await page.getByRole('option').count(),10);
  await page.getByRole('listbox').press('Escape');await page.locator('#appearance-density').fill('85');await page.locator('#appearance-density').dispatchEvent('input');assert.equal((await pref()).appearance.density,85);
  await page.getByRole('checkbox',{name:'Reduce motion',exact:true}).uncheck();assert.equal((await pref()).appearance.motion,true);await page.reload();assert.equal((await pref()).appearance.font,'inter');
 });
 await step('dropdowns support keyboard navigation and outside dismissal',async()=>{
  await section('general');const trigger=page.getByRole('combobox',{name:'Startup behavior',exact:true});await trigger.press('ArrowDown');await page.getByRole('listbox').press('Home');await page.getByRole('listbox').press('Enter');assert.equal((await pref()).startup,'homepage');
  await trigger.click();await page.locator('#settings-heading').click();assert.equal(await page.getByRole('listbox').count(),0);
  await choose('New tab behavior','Blank page');await page.locator('#new-tab').click();assert.ok(await page.locator('.blank-newtab').isVisible());await page.locator('.tab-row.active .tab-close').click();
  await page.locator('#settings-button').click();await section('general');await choose('New tab behavior','Home');
 });
 await step('search selector synchronization and Google confirmation are shared',async()=>{
  await section('browsing');await choose('Search Engine','DuckDuckGo');assert.match(await page.getByRole('combobox',{name:'Search engine',exact:true}).innerText(),/DuckDuckGo/);
  await choose('Search engine','Google');assert.ok(await page.getByRole('heading',{name:'Google Search Compatibility',exact:true}).isVisible());await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal((await pref()).searchEngine,'duckduckgo');
  await choose('Search Engine','Google');await page.getByRole('button',{name:'Agree',exact:true}).click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('void-iii:settings')).searchEngine==='google');assert.match(await page.getByRole('combobox',{name:'Search engine',exact:true}).innerText(),/Google/);
  await page.reload();assert.equal((await pref()).searchEngine,'google');await choose('Search engine','Bing');
 });
 await step('shortcut recording, conflicts, reset and persistence work',async()=>{
  await section('shortcuts');await page.locator('[data-record="newTab"]').click();await page.keyboard.press('Control+Shift+Y');assert.equal((await pref()).shortcuts.newTab,'Control+Shift+KeyY');
  await page.locator('[data-record="closeTab"]').click();await page.keyboard.press('Control+Shift+Y');assert.match(await page.locator('.shortcut-recorder .field-error').innerText(),/Already used by New tab/);await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.locator('.shortcut-recorder').waitFor({state:'detached'});
  const count=await page.locator('.tab-row').count();await page.keyboard.press('Control+Shift+Y');await page.waitForFunction(count=>document.querySelectorAll('.tab-row').length===count+1,count);await page.locator('.tab-row.active .tab-close').click();
  await page.locator('#settings-button').click();await section('shortcuts');await page.reload();assert.equal((await pref()).shortcuts.newTab,'Control+Shift+KeyY');await section('shortcuts');
  await page.locator('[data-reset-shortcut="newTab"]').click();assert.notEqual((await pref()).shortcuts.newTab,'Control+Shift+KeyY');
  await page.locator('[data-record="panic"]').click();await page.keyboard.press('F8');assert.equal((await pref()).shortcuts.panic,'F8');await page.locator('#clear-panic-key').click();assert.equal((await pref()).shortcuts.panic,null);
  await page.locator('#reset-shortcuts').click();await page.getByRole('button',{name:'Reset shortcuts',exact:true}).click();
 });
 await step('proxy pages preserve live state across settings and remote shortcuts',async()=>{await section('shortcuts');await page.locator('[data-record=newTab]').click();await page.keyboard.press('Alt+T');await page.locator('.shortcut-recorder').waitFor({state:'detached'});
  await page.locator('#new-tab').click();await page.locator('#address').fill('http://fixture.void.test:3909/');await page.locator('#address').press('Enter');let frame;await page.waitForFunction(()=>document.querySelector('.tab-row.active .tab-text').textContent==='Proxy fixture');frame=await activeWeb();await frame.locator('#module').waitFor();await frame.locator('#counter').click();
  await page.locator('#settings-button').click();await section('appearance');await page.locator('[data-theme-choice="light"]').click();await page.locator('.tab-select').filter({hasText:'Proxy fixture'}).click();frame=await activeWeb();assert.equal(await frame.locator('#counter').innerText(),'Count 1');
  await frame.locator('#page-input').focus();const mod='Alt';const before=await page.locator('.tab-row').count();await page.keyboard.press(`${mod}+KeyT`);await page.waitForFunction(count=>document.querySelectorAll('.tab-row').length===count+1,before);await page.locator('.tab-row.active .tab-close').click();
 });
 await step('multiple-tab close confirmation and reopening work',async()=>{
  await page.locator('.statusbar').click({button:'right'});await page.getByRole('menuitem',{name:'Close all tabs',exact:true}).click();assert.ok(await page.locator('dialog[open]').isVisible());await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.locator('.statusbar').click({button:'right'});await page.getByRole('menuitem',{name:'Close all tabs',exact:true}).click();await page.getByRole('button',{name:'Close tabs',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.tab-row').length===1);
  await page.locator('.statusbar').click({button:'right'});await page.getByRole('menuitem',{name:'Reopen closed tab',exact:true}).click();assert.equal(await page.locator('.tab-row').count(),2);
 });
 await step('advanced information and connection test use the actual proxy',async()=>{
  await page.locator('#settings-button').click();await section('advanced');await page.locator('#test-connection:not([disabled])').waitFor({timeout:20000});await page.locator('#test-connection').click();await page.waitForFunction(()=>document.querySelector('#connection-result').textContent.includes('Connected'),null,{timeout:20000});assert.match(await page.locator('#proxy-info').innerText(),/2\.0\.67/);
 });
 await step('privacy actions require confirmation and reset preferences without reloading pages',async()=>{
  await section('privacy');await page.locator('#clear-history').click();await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.locator('#reset-settings').click();await page.locator('dialog').getByRole('button',{name:'Reset settings',exact:true}).click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('void-iii:settings')).appearance.font==='sf');assert.equal((await pref()).searchEngine,'bing');
  await page.locator('#clear-history').click();await page.locator('dialog').getByRole('button',{name:'Clear history',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#toast').textContent==='VOID III history cleared.');
 });
 await step('startup URL and address-search preferences control real navigation',async()=>{
  await section('general');await choose('Startup behavior','Startup URL');await page.locator('#home-url').fill('http://fixture.void.test:3909/');await page.locator('#home-form .quiet-button').click();await page.reload();await page.waitForFunction(()=>document.querySelector('.tab-row.active .tab-text').textContent==='Proxy fixture');
  await section('general');await choose('Startup behavior','New tab behavior');await section('browsing');await page.getByRole('checkbox',{name:'Search from the address bar',exact:true}).uncheck();
  await page.locator('#address').fill('sample search');await page.locator('#address').press('Enter');assert.match(await page.locator('#toast').innerText(),/enable address bar search/);
  await page.locator('#address').fill('http://fixture.void.test:3909/');await page.locator('#address').press('Enter');await page.waitForFunction(()=>document.querySelector('.tab-row.active .tab-text').textContent==='Proxy fixture');
  await section('browsing');await page.getByRole('checkbox',{name:'Search from the address bar',exact:true}).check();await choose('Open searches in','New tab');await page.locator('.tab-select').filter({hasText:'Proxy fixture'}).first().click();const count=await page.locator('.tab-row').count();
  await page.locator('#address').fill('javascript');await page.locator('#address').press('Enter');await page.waitForFunction(count=>document.querySelectorAll('.tab-row').length===count+1&&document.querySelector('#address').value==='https://www.bing.com/search?q=javascript',count);
  await section('privacy');await page.locator('#clear-history').click();await page.locator('dialog').getByRole('button',{name:'Clear history',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.tab-row').length===1);
 });
 await step('responsive Settings, branding, and own-page dropdowns remain usable',async()=>{
  await section('appearance');await page.screenshot({path:'test-results/settings-overhaul.png',animations:'disabled'});await section('about');await page.screenshot({path:'test-results/credits-overhaul.png',animations:'disabled'});
  assert.equal(await page.locator('select').count(),0);assert.ok(await page.locator('link[rel=icon][sizes=any]').getAttribute('href'));
  await page.setViewportSize({width:390,height:844});await section('appearance');assert.ok((await page.locator('.workspace').boundingBox()).width>=389);assert.ok((await page.locator('.settings-panel').boundingBox()).height>500);await page.screenshot({path:'test-results/settings-mobile.png',animations:'disabled'});await page.setViewportSize({width:1440,height:960});
 });
 await step('panic validates its destination and navigates immediately without a dialog',async()=>{
  await section('privacy');await page.locator('#panic-url').fill('javascript:alert(1)');await page.locator('#panic-form .quiet-button').click();assert.match(await page.locator('#panic-form .field-error').innerText(),/HTTP or HTTPS/);
  await page.locator('#panic-url').fill('https://example.com/');await page.locator('#panic-form .quiet-button').click();await page.getByLabel('Close other VOID III tabs when panic key is used').check();await page.locator('#privacy-panic-key').click();await page.keyboard.press('F8');await page.locator('#panic-enabled').check();
  await page.locator('.shortcut-recorder').waitFor({state:'detached'});await page.locator('.statusbar').click();await page.keyboard.press('F8');await page.waitForURL('https://example.com/',{timeout:20000});assert.equal(nativeDialogs,0);
 });
 await step('no major application console errors',async()=>assert.deepEqual(errors,[]));
}catch(error){console.error(error.message);process.exitCode=1;}finally{
 await writeFile('test-results/ui-results.json',JSON.stringify({executedAt:new Date().toISOString(),results,consoleErrors:errors},null,2));
 await browser.close();fixture.closeAllConnections();fixture.close();servers.shell.closeAllConnections();servers.engine.closeAllConnections();await servers.close();
}

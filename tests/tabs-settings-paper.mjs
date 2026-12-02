import assert from 'node:assert/strict';
import {validFavoriteId} from '../public/setting-definitions.js';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {contrastRatio} from '../public/color.js';

const browser=await chromium.launch({headless:true,executablePath:browserPath()});
const context=await browser.newContext({viewport:{width:1360,height:960},reducedMotion:'reduce'});
await context.setOffline(true);
const page=await context.newPage(),results=[],errors=[],requests=[];
page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));page.setDefaultTimeout(12000);
const section=async id=>{if(!await page.locator('.settings-nav').isVisible())await page.locator('#settings-button').click();await page.locator(`[data-section=${id}]`).click();};
const choose=async(label,value)=>{await page.getByRole('combobox',{name:label,exact:true}).click();await page.getByRole('option',{name:value,exact:true}).click();};
const search=page.locator('#settings-search');
const matches=()=>page.locator('#settings-search-results [role=row]');
const step=async(name,fn)=>{try{await fn();results.push({name,passed:true});console.log('PASS',name);}catch(e){results.push({name,passed:false,error:e.stack});throw e;}};
const order=()=>page.locator('#tabs .tab-row').evaluateAll(rows=>rows.map(row=>row.dataset.tabId));
const selected=()=>page.locator('#tabs .active').getAttribute('data-tab-id');
const colors=()=>page.evaluate(()=>{const css=getComputedStyle(document.documentElement),canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d');const get=value=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return '#'+[...ctx.getImageData(0,0,1,1).data].slice(0,3).map(n=>n.toString(16).padStart(2,'0')).join('');};const result={};for(const key of ['bg','sidebar','surface','raised','border','text','muted','faint','accent-ink','on-accent'])result[key]=get(css.getPropertyValue('--'+key));return result;});
try{
 await page.goto(pathToFileURL(process.cwd()+'/VOID-III.html').href);await section('appearance');
 await step('horizontal tabs precede the toolbar and bookmarks without duplicating the tab strip',async()=>{
  const before=await order(),active=await selected();await choose('Tab orientation','Horizontal');assert.deepEqual(await order(),before);assert.equal(await selected(),active);
  const tabs=await page.locator('#horizontal-tabs').boundingBox(),toolbar=await page.locator('.toolbar').boundingBox(),bookmarks=await page.locator('#bookmarks-bar').boundingBox(),content=await page.locator('.viewport').boundingBox();
  assert(tabs.y+tabs.height<=toolbar.y+.5);assert(toolbar.y+toolbar.height<=bookmarks.y+.5);assert(bookmarks.y+bookmarks.height<=content.y+.5);
  assert.equal(await page.locator('#tab-strip,#new-tab').count(),2);assert.equal(await page.locator('#tab-strip').evaluate(el=>el.lastElementChild.id),'new-tab');
  await choose('Tab orientation','Vertical');assert.deepEqual(await order(),before);assert.equal(await selected(),active);await choose('Tab orientation','Horizontal');
 });
 await step('tab switching, closing, reopening and scrolling keep the trailing plus accessible',async()=>{
  for(let i=0;i<20;i++)await page.locator('#new-tab').click();
  const ids=await order();assert.equal(await page.locator('#tab-strip').evaluate(el=>el.scrollWidth>el.clientWidth),true);
  await page.locator('#new-tab').focus();const plus=await page.locator('#new-tab').boundingBox(),strip=await page.locator('#tab-strip').boundingBox();assert(plus.x>=strip.x-.5&&plus.x+plus.width<=strip.x+strip.width+.5);
  const first=ids[0];await page.locator(`[data-select-tab="${first}"]`).click();assert.equal(await selected(),first);
  const count=ids.length;await page.locator('.tab-row.active .tab-close').click();assert.equal((await order()).length,count-1);
  await page.locator('.statusbar').click({button:'right'});await page.getByRole('menuitem',{name:'Reopen closed tab',exact:true}).click();assert.equal((await order()).length,count);
  await section('appearance');const before=await order(),active=await selected();await choose('Tab orientation','Vertical');assert.deepEqual(await order(),before);assert.equal(await selected(),active);await choose('Tab orientation','Horizontal');
 });
 await step('settings search finds names, aliases, descriptions and sections across the full registry',async()=>{
  for(const [query,expected] of [['font',['General Font','Font size']],[' TABS ',['Tab orientation','Tab width']],['color',['Accent Color']],['panic',['Panic Key','Enable Panic Key']],[' SEARCH    ENGINE ',['Search Engine']],['bookmarks',['Bookmarks Bar Visibility','Bookmarks orientation']],['radius',['Corner radius','Menu roundness']],['icon',['Tab favicon']],['cookie',['Website data']],['Advanced',['Proxy information','Diagnostics']],['About',['About & Credits']]]){
   await page.locator('#toggle-settings-search').click();await search.fill(query);const names=await matches().locator('span').allTextContents();for(const name of expected)assert(names.includes(name),`${query}: ${name}; got ${names.join(',')}`);
  }
  const rows=await matches().evaluateAll(nodes=>nodes.map(node=>({id:node.dataset.settingId,stars:node.querySelectorAll('[data-star-setting]').length})));for(const row of rows)assert.equal(row.stars,Number(validFavoriteId(row.id)),row.id);
 });
 await step('search clicks open the real control, scroll it into view and briefly highlight it',async()=>{
  await page.locator('#toggle-settings-search').click();await search.fill('font size');await matches().filter({hasText:'Font size'}).locator('[data-search-open]').click();assert.equal(await page.locator('[data-section=appearance]').getAttribute('aria-current'),'page');
  assert.equal(await page.locator('#appearance-fontSize').evaluate(el=>document.activeElement===el),true);assert.equal(await page.locator('#appearance-fontSize').evaluate(el=>el.closest('.setting-found')!==null),true);
  const panel=await page.locator('.settings-panel').boundingBox(),row=await page.locator('#appearance-fontSize').boundingBox();assert(row.y>=panel.y&&row.y+row.height<=panel.y+panel.height);assert.equal(await search.inputValue(),'');assert.equal(await page.locator('#settings-search-results').isVisible(),false);
  await page.waitForFunction(()=>!document.querySelector('.setting-found'));
  await page.locator('#toggle-settings-search').click();await search.fill('Tab favicon');await matches().filter({hasText:'Tab favicon'}).first().locator('[data-search-open]').click();assert.equal(await page.locator('[data-section=appearance]').getAttribute('aria-current'),'page');assert.equal(await page.getByRole('combobox',{name:'Custom tab icon',exact:true}).evaluate(el=>el===document.activeElement),true);
 });
 await step('search keyboard selection, Escape, clearing, outside dismissal and empty results work',async()=>{
  await page.locator('#toggle-settings-search').click();await search.fill('font');const first=await matches().first().locator('span').innerText();await search.press('ArrowDown');assert.notEqual(await page.locator('#settings-search-results [aria-selected=true] span').innerText(),first);
  const chosen=await page.locator('#settings-search-results [aria-selected=true] span').innerText();await search.press('Enter');assert.equal(await page.locator('.setting-found').locator('label,h2').first().innerText(),chosen);
  await page.locator('#toggle-settings-search').click();await search.fill('nothing can match zzzq');assert.equal(await page.locator('.settings-search-empty').innerText(),'No settings found');await search.press('ArrowDown');await search.press('Enter');await search.press('Escape');assert.equal(await search.getAttribute('aria-expanded'),'false');
  await page.locator('#toggle-settings-search').click();await search.fill('bookmarks');await page.locator('#clear-settings-search').click();assert.equal(await search.inputValue(),'');assert.equal(await search.evaluate(el=>document.activeElement===el),true);
  await page.locator('#toggle-settings-search').click();await search.fill('privacy');await page.locator('.settings-title-row>h1').click();assert.equal(await search.getAttribute('aria-expanded'),'false');
 });
 await step('Paper surfaces follow every preset and custom accent with readable, distinct surfaces',async()=>{
  await section('appearance');await page.locator('[data-theme-choice=light]').click();let previous;
  for(const accent of ['#9b6dff','#d483b5','#6ca8e8','#70bba0','#ddb46a']){
   await page.locator(`[data-accent="${accent}"]`).click();const palette=await colors();if(previous)assert.notEqual(palette.bg,previous);previous=palette.bg;
   assert.notEqual(palette.bg,palette.sidebar);assert.notEqual(palette.surface,palette.raised);
   for(const fg of ['text','muted','faint','accent-ink'])assert(contrastRatio(palette[fg],palette.raised)>=4.5,`${accent} ${fg}`);
   const rgb=palette.bg.match(/\w{2}/g).map(n=>parseInt(n,16));assert(Math.min(...rgb)>=240,accent);
   const expected=accent.slice(1).match(/\w{2}/g).map(n=>Math.round(255*.96+parseInt(n,16)*.04));for(let i=0;i<3;i++)assert(Math.abs(rgb[i]-expected[i])<=1,accent);
  }
  await page.locator('#custom-accent').click();await page.locator('#picker-hex').fill('#15a6b2');await page.locator('#picker-hex').press('Tab');const preview=(await colors()).bg;await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.locator('.color-picker-dialog').waitFor({state:'detached'});assert.notEqual((await colors()).bg,preview);
  await page.locator('#custom-accent').click();await page.locator('#picker-hex').fill('#15a6b2');await page.locator('#picker-hex').press('Tab');await page.getByRole('button',{name:'Apply',exact:true}).click();await page.locator('.color-picker-dialog').waitFor({state:'detached'});assert.equal((await colors()).bg,preview);
  await page.locator('#quick-settings-button').click();const menu=await page.locator('.quick-settings').evaluate(el=>getComputedStyle(el).backgroundColor);assert.notEqual(menu,'rgb(27, 22, 40)');await page.getByRole('button',{name:'Close Quick Settings'}).click();
  await page.reload();await section('appearance');assert.equal((await colors()).bg,preview);assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
 });
 await step('Void and Midnight backgrounds remain unchanged when accents change',async()=>{
  for(const [theme,bg] of [['purple','#100d18'],['midnight','#111214']]){await page.locator(`[data-theme-choice=${theme}]`).click();for(const accent of ['#9b6dff','#70bba0','#ddb46a']){await page.locator(`[data-accent="${accent}"]`).click();assert.equal((await colors()).bg,bg);}}
 });
 await step('the uploaded logo remains unchanged at 16, 32, 64 and 128 pixels',async()=>{
  const source=await readFile('public/assets/void-logo-white.png');
  const href=await page.locator('.identity img').getAttribute('src');assert.equal(href,'data:image/png;base64,'+source.toString('base64'));
  const dimensions=await page.locator('.identity img').evaluate(async image=>{await image.decode();return {width:image.naturalWidth,height:image.naturalHeight,fit:getComputedStyle(image).objectFit,filter:getComputedStyle(image).filter};});assert.deepEqual(dimensions,{width:1433,height:1098,fit:'contain',filter:'none'});
  await section('appearance');await choose('Tab appearance preset','Microsoft Word');const word=await page.locator('link[rel~=icon][sizes=any]').getAttribute('href');await page.locator('#reset-tab-appearance').click();assert.equal(await page.title(),'VOID III');assert.notEqual(await page.locator('link[rel~=icon][sizes=any]').getAttribute('href'),word);const favicon=await page.locator('link[rel~=icon][sizes=any]').getAttribute('href');assert.match(favicon,/^data:image\/svg\+xml;base64,/);assert(Buffer.from(favicon.split(',')[1],'base64').toString().includes(href));assert.equal(await page.locator('link[rel~=icon]').count(),4);
  const gallery='<!doctype html><style>body{font:14px system-ui;margin:0}.row{display:flex;gap:32px;padding:32px;align-items:center}.dark{background:#100d18;color:white}.light{background:#fafafa;color:#25232a}img{display:block;object-fit:contain}</style>'+['dark','light'].map(theme=>`<div class="row ${theme}">${[16,32,64,128].map(size=>`<div><img src="${href}" width="${size}" height="${size}">${size}px</div>`).join('')}</div>`).join('');await writeFile('test-results/logo-sizes.html',gallery);const g=await context.newPage();await g.goto(pathToFileURL(process.cwd()+'/test-results/logo-sizes.html').href);await g.screenshot({path:'test-results/logo-sizes.png',fullPage:true});await g.close();
 });
 await step('narrow layouts keep tab rows, settings search and Paper menus within the viewport',async()=>{
  await section('appearance');await page.locator('[data-theme-choice=light]').click();await choose('Tab orientation','Horizontal');await page.setViewportSize({width:390,height:844});await page.locator('#toggle-settings-search').click();await search.fill('bookmarks');const result=await page.locator('#settings-search-results').boundingBox();assert(result.x>=0&&result.x+result.width<=390);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await search.press('Escape');
  await page.locator('#appearance-controlHeight').press('End');await page.locator('#appearance-density').press('End');const top=await page.locator('#horizontal-tabs').boundingBox(),toolbar=await page.locator('.toolbar').boundingBox();assert(top.y+top.height<=toolbar.y+.5);
  await page.screenshot({path:'test-results/tabs-paper-mobile.png',animations:'disabled'});await page.setViewportSize({width:1360,height:960});await page.locator('#reset-appearance').click();await page.locator('[data-theme-choice=light]').click();await page.locator('#toggle-settings-search').click();await search.fill('color');await page.screenshot({path:'test-results/settings-search-paper.png',animations:'disabled'});
 });
 await step('the standalone interface uses no external files and has no runtime errors',()=>{assert.deepEqual(errors,[]);assert.equal(requests.filter(url=>url.startsWith('file:')&&!url.endsWith('VOID-III.html')&&!url.endsWith('logo-sizes.html')).length,0);});
}catch(error){console.error(error.stack);process.exitCode=1;await page.screenshot({path:'test-results/tabs-settings-paper-failure.png',animations:'disabled'});}finally{await writeFile('test-results/tabs-settings-paper.json',JSON.stringify({executedAt:new Date().toISOString(),results,errors},null,2));await browser.close();}

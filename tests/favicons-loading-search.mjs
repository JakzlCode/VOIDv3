import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
const image=color=>'data:image/svg+xml;base64,'+Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="${color}"/></svg>`).toString('base64');
const initial=image('#8040c0'),changed=image('#e08020');
const html=`<!doctype html><title>Site icon fixture</title><link rel="shortcut icon" href="${initial}"><h1>Interactive icon page</h1><button id="change">Change icon</button><script>document.querySelector('#change').onclick=()=>{document.querySelector('link[rel]').href=${JSON.stringify(changed)};history.pushState({},'', '/icon-updated');};</script>`;
const code=Buffer.from(html).toString('base64');assert(!code.includes('/'));
const fixture='https://httpbin.org/base64/'+code;
const browser=await chromium.launch({headless:true,executablePath:browserPath()}),context=await browser.newContext({viewport:{width:1380,height:900},reducedMotion:'reduce'}),page=await context.newPage(),results=[],errors=[];
page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));
const file=pathToFileURL(process.cwd()+'/VOID-III.html').href;
const choose=async(label,name)=>{await page.getByRole('combobox',{name:label,exact:true}).click();await page.getByRole('option',{name,exact:true}).click();};
const section=async name=>{await page.locator('#settings-button').click();await page.locator(`[data-section=${name}]`).click();};
const prefs=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('void-iii:settings')));
const activeId=()=>page.locator('.tab-row.active').getAttribute('data-tab-id');
const frame=()=>page.frameLocator('#engine').frameLocator('iframe:not([hidden])');
const go=async(url,wait=true)=>{await page.locator('#address').fill(url);await page.locator('#address').press('Enter');if(wait){await page.locator('#loading-overlay').waitFor({state:'hidden',timeout:60000});assert.equal(await page.locator('#error-page').isVisible(),false,await page.locator('#error-page').innerText());}};
const pixel=async selector=>page.locator(selector).evaluate(async element=>{await element.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=16;const ctx=canvas.getContext('2d');ctx.drawImage(element,0,0,16,16);return [...ctx.getImageData(8,8,1,1).data];});
const step=async(name,fn)=>{try{await fn();results.push({name,passed:true});console.log('PASS',name);}catch(error){results.push({name,passed:false,error:error.message});throw error;}};
try{
 await page.goto(file);await section('advanced');await page.waitForFunction(()=>document.querySelector('#proxy-info').textContent.includes('Ready'),null,{timeout:60000});
 let siteId,siteIcon;
 await step('website-declared SVG is safely rasterized into the internal tab without changing the host favicon',async()=>{
  const host=await page.locator('link[rel~=icon][sizes=any]').getAttribute('href');await go(fixture);siteId=await activeId();const icon=page.locator(`[data-tab-id="${siteId}"] .site-favicon`);await icon.waitFor();siteIcon=await icon.getAttribute('src');assert(siteIcon.startsWith('data:image/png;base64,'));assert.deepEqual(await pixel(`[data-tab-id="${siteId}"] .site-favicon`),[128,64,192,255]);assert.equal(await page.locator('link[rel~=icon][sizes=any]').getAttribute('href'),host);
 });
 await step('client-side favicon changes and history updates update only their own tab',async()=>{
  await frame().locator('#change').click();await page.waitForFunction(({id,old})=>document.querySelector(`[data-tab-id="${id}"] .site-favicon`)?.src!==old,{id:siteId,old:siteIcon});assert.deepEqual(await pixel(`[data-tab-id="${siteId}"] .site-favicon`),[224,128,32,255]);siteIcon=await page.locator(`[data-tab-id="${siteId}"] .site-favicon`).getAttribute('src');assert.equal(await page.locator('#address').inputValue(),'https://httpbin.org/icon-updated');
 });
 await step('switching, reordering and both tab orientations retain the correct image',async()=>{
  await page.locator('#new-tab').click();await page.locator(`[data-select-tab="${siteId}"]`).click();assert.equal(await page.locator(`[data-tab-id="${siteId}"] .site-favicon`).getAttribute('src'),siteIcon);
  await section('appearance');await choose('Tab orientation','Horizontal');await page.locator(`[data-tab-id="${siteId}"]`).click({button:'right'});await page.getByRole('menuitem',{name:'Move tab right',exact:true}).click();assert.equal(await page.locator(`[data-tab-id="${siteId}"] .site-favicon`).getAttribute('src'),siteIcon);await choose('Tab orientation','Vertical');
 });
 await step('cached icons restore immediately from saved tabs after file refresh',async()=>{
  await section('privacy');await page.getByRole('checkbox',{name:'Save tabs between sessions',exact:true}).check();await section('general');await page.getByRole('combobox',{name:'Startup behavior',exact:true}).click();await page.getByRole('option',{name:'Restore previous tabs',exact:true}).click();
  await page.reload();await page.locator('.tab-row .site-favicon').waitFor();assert((await page.locator('.tab-row .site-favicon').first().getAttribute('src')).startsWith('data:image/png;base64,'));
 });
 await step('loading overlay stays inside the viewport, supports tab switching and cancels cleanly',async()=>{
  await page.locator('#new-tab').click();const id=await activeId();await go('https://httpbin.org/delay/3',false);await page.locator('#loading-overlay').waitFor({state:'visible'});
  const overlay=await page.locator('#loading-overlay').boundingBox(),viewport=await page.locator('#viewport').boundingBox(),back=await page.locator('#back').boundingBox();assert.equal(overlay.x,viewport.x);assert.equal(overlay.y,viewport.y);assert(overlay.y>back.y+back.height);assert.equal(await page.locator('.loading-orbit').evaluate(el=>getComputedStyle(el).animationName),'none');
  await page.locator('#new-tab').click();assert.equal(await page.locator('#loading-overlay').isVisible(),false);await page.locator(`[data-select-tab="${id}"]`).click();await page.getByRole('button',{name:'Stop loading',exact:true}).click();await page.locator('#loading-overlay').waitFor({state:'hidden'});assert.equal(await page.locator('#reload').getAttribute('aria-label'),'Reload');
 });
 await step('document-ready navigation hides the overlay while errors remain visible in page content',async()=>{
  await go('https://httpbin.org/html');await frame().locator('h1').waitFor();await go('https://httpbin.org/status/502',false);await page.locator('#error-page').waitFor({state:'visible',timeout:60000});assert.match(await page.locator('#error-page').innerText(),/HTTP 502/);await page.locator('#loading-overlay').waitFor({state:'hidden'});
 });
 await step('unavailable website icons use a neutral globe without letter placeholders',async()=>{
  await go('https://example.com/');await page.waitForFunction(()=>document.querySelector('#browser-status').dataset.state==='ready',null,{timeout:12000});assert.equal(await page.locator('.tab-row.active .site-favicon').count(),0);assert.equal(await page.locator('.tab-row.active .tab-glyph svg').count(),1);assert.equal(await page.locator('.tab-row.active .tab-glyph').innerText(),'');
 });
 await step('real GitHub root favicon is discovered without an aggregation service',async()=>{
  await go('https://github.com/robots.txt');await page.locator('.tab-row.active .site-favicon').waitFor({timeout:30000});assert((await page.locator('.tab-row.active .site-favicon').getAttribute('src')).startsWith('data:image/png;base64,'));
 });
 await step('custom-engine popup validates names, schemes and required placeholders',async()=>{
  await choose('Search engine','Add Custom Search Engine…');await page.getByRole('button',{name:'Add',exact:true}).click();assert.match(await page.locator('#custom-search-error').innerText(),/name/);
  await page.locator('#custom-search-name').fill('Fixture Search');await page.locator('#custom-search-url').fill('javascript:[query]');await page.getByRole('button',{name:'Add',exact:true}).click();assert.match(await page.locator('#custom-search-error').innerText(),/HTTP/);
  await page.locator('#custom-search-url').fill('https://httpbin.org/get');await page.getByRole('button',{name:'Add',exact:true}).click();assert.match(await page.locator('#custom-search-error').innerText(),/\[query\]/);
  await page.locator('#custom-search-url').fill('https://httpbin.org/get?q=[query]');await page.locator('#custom-search-shortcut').fill('fx');await page.getByRole('button',{name:'Add',exact:true}).click();await page.locator('.custom-search-dialog').waitFor({state:'detached'});assert.equal(await page.getByRole('combobox',{name:'Search engine',exact:true}).innerText(),'Fixture Search');
 });
 await step('custom searches encode the query once and navigate through the actual standalone proxy',async()=>{
  const query='cats & dogs/ü #tag';await go(query);const result=JSON.parse(await frame().locator('pre').innerText());assert.equal(result.args.q,query);assert.equal(new URL(await page.locator('#address').inputValue()).searchParams.get('q'),query);
 });
 await step('custom search edits and default selection synchronize Settings, Home and Quick Settings',async()=>{
  await section('browsing');assert.equal(await page.getByRole('combobox',{name:'Search Engine',exact:true}).innerText(),'Fixture Search');await page.getByRole('button',{name:'Edit Fixture Search',exact:true}).click();await page.locator('#custom-search-name').fill('Edited Search');await page.locator('#custom-search-url').fill('https://httpbin.org/get?term=[query]');await page.getByRole('button',{name:'Save',exact:true}).click();await page.locator('.custom-search-dialog').waitFor({state:'detached'});await choose('Search engine','Bing');await page.getByRole('button',{name:'Set Edited Search as default',exact:true}).click();assert.equal(await page.getByRole('combobox',{name:'Search engine',exact:true}).innerText(),'Edited Search');await page.locator('#quick-settings-button').click();assert.equal(await page.getByRole('combobox',{name:'Quick search engine',exact:true}).innerText(),'Edited Search');await page.getByRole('button',{name:'Close Quick Settings',exact:true}).click();await page.locator('#home-button').click();assert.equal(await page.getByRole('combobox',{name:'New tab search engine',exact:true}).innerText(),'Edited Search');
 });
 await step('custom engines persist in profile export/import and after refresh',async()=>{
  await section('privacy');const pending=page.waitForEvent('download');await page.locator('#export-profile').click();const download=await pending;const {readFile}=await import('node:fs/promises');const profile=JSON.parse(await readFile(await download.path(),'utf8'));assert.equal(profile.settings.customSearchEngines[0].label,'Edited Search');
  await page.locator('#profile-file').setInputFiles({name:'void-profile.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(profile))});await page.getByRole('button',{name:'Import',exact:true}).last().click();await page.waitForLoadState('load');await section('browsing');assert.equal(await page.getByRole('combobox',{name:'Search Engine',exact:true}).innerText(),'Edited Search');await page.reload();await section('browsing');assert.equal((await prefs()).customSearchEngines[0].label,'Edited Search');
 });
 await step('deleting the selected custom engine falls back to Bing without removing built-ins',async()=>{
  await page.getByRole('button',{name:'Delete Edited Search',exact:true}).click();await page.getByRole('button',{name:'Delete',exact:true}).last().click();await page.locator('dialog').waitFor({state:'detached'});assert.equal((await prefs()).searchEngine,'bing');await page.getByRole('combobox',{name:'Search engine',exact:true}).click();for(const name of ['Bing','DuckDuckGo','Google','Brave','Add Custom Search Engine…'])assert.equal(await page.getByRole('option',{name,exact:true}).count(),1);assert.equal(await page.getByRole('option',{name:'Startpage',exact:true}).count(),0);await page.keyboard.press('Escape');
 });
 await step('toolbar controls align at desktop, medium and narrow widths in both orientations',async()=>{
  await section('appearance');for(const width of [1380,850,390]){await page.setViewportSize({width,height:900});for(const orientation of ['Horizontal','Vertical']){await choose('Tab orientation',orientation);for(const visible of [true,false]){await page.getByRole('checkbox',{name:'Show bookmarks bar',exact:true}).setChecked(visible);const boxes=await page.locator('.toolbar').evaluate(toolbar=>{const box=element=>{const r=element.getBoundingClientRect();return {x:r.x,right:r.right,y:r.y,height:r.height,width:r.width};};const visible=element=>getComputedStyle(element).display!=='none';return {toolbar:box(toolbar),controls:[...toolbar.children].filter(element=>visible(element)&&!element.classList.contains('progress')).map(box),buttons:[...toolbar.querySelectorAll('.navigation .icon-button,#quick-settings-button')].map(box),address:box(document.querySelector('#address-form'))};});for(let i=1;i<boxes.controls.length;i++)assert(boxes.controls[i].x>=boxes.controls[i-1].right-1,JSON.stringify({width,orientation,boxes}));for(const button of boxes.buttons){assert(Math.abs(button.y+button.height/2-boxes.address.y-boxes.address.height/2)<1);assert.equal(button.height,boxes.address.height);}assert(boxes.address.width>35);assert(Math.abs(boxes.controls[0].x-boxes.toolbar.x-(boxes.toolbar.right-boxes.controls.at(-1).right))<1);}}}
  await page.setViewportSize({width:1380,height:900});await page.screenshot({path:'test-results/favicons-loading-search.png'});
 });
 await step('the updated standalone interface raised no application runtime errors',()=>assert.deepEqual(errors,[]));
}catch(error){console.error(error.stack);process.exitCode=1;await page.screenshot({path:'test-results/favicons-loading-search-failure.png'});}
finally{await writeFile('test-results/favicons-loading-search.json',JSON.stringify({executedAt:new Date().toISOString(),results,errors},null,2));await browser.close();}

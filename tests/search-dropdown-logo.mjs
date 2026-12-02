import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
const browser=await chromium.launch({headless:true,executablePath:browserPath()}),context=await browser.newContext({viewport:{width:1440,height:960},reducedMotion:'reduce'});
await context.setOffline(true);const page=await context.newPage(),results=[],errors=[],requests=[];page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
const file=pathToFileURL(process.cwd()+'/VOID-III.html').href,logo='data:image/png;base64,'+(await readFile('public/assets/void-logo-white.png')).toString('base64');
const blackLogo='data:image/png;base64,'+(await readFile('public/assets/void-logo-black.png')).toString('base64');
const favicon='data:image/svg+xml;base64,'+(await readFile('public/assets/void-favicon-white.svg')).toString('base64'),blackFavicon='data:image/svg+xml;base64,'+(await readFile('public/assets/void-favicon-black.svg')).toString('base64');
const combo=()=>page.getByRole('combobox',{name:'Search engine',exact:true});
const choose=async label=>{await combo().click();await page.getByRole('option',{name:label,exact:true}).click();};
const section=async id=>{await page.locator('#settings-button').click();await page.locator(`[data-section=${id}]`).click();};
const prefs=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('void-iii:settings')));
const step=async(name,fn)=>{await fn();results.push({name,passed:true});console.log('PASS',name);};
try{
 await page.goto(file);await page.locator('#start-input').waitFor();
 await step('uploaded logo is byte-identical, fully visible and offline in Home, header and default favicon',async()=>{
  assert((await readFile('public/assets/void-logo-white.png')).length>0);
  for(const selector of ['.identity img','.homepage-logo']){assert.equal(await page.locator(selector).getAttribute('src'),logo);const info=await page.locator(selector).evaluate(async image=>{await image.decode();const r=image.getBoundingClientRect(),s=getComputedStyle(image);return [image.naturalWidth,image.naturalHeight,r.width/r.height,s.objectFit,s.filter,s.objectPosition];});assert.deepEqual(info,[1433,1098,1,'contain','none','50% 50%']);}
  assert.equal(await page.locator('link[rel~=icon][sizes=any]').getAttribute('href'),favicon);assert.equal(await page.locator('link[rel~=icon][sizes=any]').getAttribute('type'),'image/svg+xml');
 });
 const providers=[['Bing','search/bing.ico','image/x-icon'],['DuckDuckGo','search/duckduckgo.ico','image/x-icon'],['Google','tab-icons/google.png','image/png'],['Brave','search/brave.png','image/png']];
 await step('all four official engine icons decode offline in options and selected controls',async()=>{
  for(const [label,path,type] of providers){await combo().click();const option=page.getByRole('option',{name:label,exact:true}),expected=`data:${type};base64,${(await readFile('public/assets/'+path)).toString('base64')}`;assert.equal(await option.locator('img').getAttribute('src'),expected);await option.locator('img').evaluate(image=>image.decode());await option.click();if(label==='Google'){await page.getByRole('button',{name:'Agree'}).click();await page.waitForFunction(()=>document.querySelector('#search-engine .dropdown-label').textContent==='Google');}assert.equal(await combo().innerText(),label);assert.equal(await combo().locator('img').getAttribute('src'),expected);await combo().locator('img').evaluate(image=>image.decode());assert.equal(await page.locator('#start-engine img').getAttribute('src'),expected);}
 });
 await step('keyboard navigation, focus return, Escape and outside dismissal work',async()=>{
  await combo().focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('Home');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');assert.equal(await combo().innerText(),'DuckDuckGo');assert.equal(await combo().evaluate(el=>el===document.activeElement),true);
  await combo().press('Enter');await page.keyboard.press('Escape');await page.locator('.dropdown-menu').waitFor({state:'detached'});assert.equal(await combo().getAttribute('aria-expanded'),'false');await combo().click();await page.locator('#address').click();await page.locator('.dropdown-menu').waitFor({state:'detached'});
 });
 const long='Research Library International Search Collection';
 await step('long custom engine names size the closed selector and menu without truncation',async()=>{
  await choose('Add Custom Search Engine…');await page.locator('#custom-search-name').fill(long);await page.locator('#custom-search-url').fill('https://example.com/search?q=[query]');await page.getByRole('button',{name:'Add',exact:true}).click();assert.equal(await combo().innerText(),long);
  await page.waitForTimeout(150);const r=await combo().boundingBox();assert(r.width>300&&r.width<600,JSON.stringify(r));const fits=await combo().locator('.dropdown-label').evaluate(el=>el.scrollWidth<=el.clientWidth+1);assert(fits);assert.equal(await combo().locator('.dropdown-icon svg').count(),1);assert.equal(await combo().locator('img').count(),0);
  await combo().click();const option=page.getByRole('option',{name:long,exact:true});const fit=await option.locator('.option-label').evaluate(el=>el.scrollWidth<=el.clientWidth+1);assert(fit);assert((await page.locator('.dropdown-menu').boundingBox()).width>=r.width);await page.keyboard.press('Escape');await choose('Bing');assert.equal((await combo().boundingBox()).width,r.width);
 });
 await step('configured icon URLs validate and persist with custom engines',async()=>{
  await section('browsing');await page.getByRole('button',{name:`Edit ${long}`,exact:true}).click();await page.locator('#custom-search-icon').fill('javascript:alert(1)');await page.getByRole('button',{name:'Save',exact:true}).click();assert.match(await page.locator('#custom-search-error').innerText(),/HTTP or HTTPS/);await page.locator('#custom-search-icon').fill('https://example.com/search-icon.png');await page.getByRole('button',{name:'Save',exact:true}).click();assert.equal((await prefs()).customSearchEngines[0].iconUrl,'https://example.com/search-icon.png');await choose(long);
 });
 await step('Settings, Quick Settings and Home share the selected engine name and icon',async()=>{
  assert.equal(await page.getByRole('combobox',{name:'Search Engine',exact:true}).innerText(),long);await page.locator('#quick-settings-button').click();assert.equal(await page.getByRole('combobox',{name:'Quick search engine',exact:true}).innerText(),long);assert.equal(await page.getByRole('combobox',{name:'Quick search engine',exact:true}).locator('.dropdown-icon svg').count(),1);await page.getByRole('button',{name:'Close Quick Settings'}).click();await page.locator('#home-button').click();assert.equal(await page.getByRole('combobox',{name:'New tab search engine',exact:true}).innerText(),long);
 });
 await step('narrow layouts wrap complete names and retain toolbar controls in both orientations',async()=>{
  for(const orientation of ['vertical','horizontal']){
   await section('appearance');await page.getByRole('combobox',{name:'Tab orientation',exact:true}).click();await page.getByRole('option',{name:orientation==='vertical'?'Vertical':'Horizontal',exact:true}).click();
   for(const width of [850,390,320]){await page.setViewportSize({width,height:900});await page.waitForTimeout(150);const info=await page.evaluate(()=>{const bar=document.querySelector('.toolbar'),els=[...bar.children].filter(el=>getComputedStyle(el).display!=='none'&&!el.matches('#progress')).map(el=>{const r=el.getBoundingClientRect();return {id:el.id,x:r.x,right:r.right,width:r.width};});const label=document.querySelector('#search-engine .dropdown-label');return {els,overflow:document.documentElement.scrollWidth>innerWidth,clipped:label.scrollWidth>label.clientWidth+1};});assert.equal(info.overflow,false,JSON.stringify(info));assert.equal(info.clipped,false,JSON.stringify(info));for(const el of info.els){assert(el.x>=0&&el.right<=width+.5,JSON.stringify(info));}for(let i=1;i<info.els.length;i++)assert(info.els[i].x>=info.els[i-1].right-.5,JSON.stringify(info));await combo().click();const menu=await page.locator('.dropdown-menu').boundingBox();assert(menu.x>=0&&menu.x+menu.width<=width);assert(await page.getByRole('option',{name:long,exact:true}).locator('.option-label').evaluate(el=>el.scrollWidth<=el.clientWidth+1));await page.keyboard.press('Escape');}
   await page.setViewportSize({width:1440,height:960});
  }
 });
 await step('all themes, theme previews and About retain the unchanged uploaded logo',async()=>{
  await section('appearance');for(const theme of ['purple','midnight','light']){await page.locator(`[data-theme-choice=${theme}]`).click();for(const image of await page.locator('img[data-brand]').all()){const preview=await image.getAttribute('data-brand-theme');assert.equal(await image.getAttribute('src'),(preview||theme)==='light'?blackLogo:logo);}assert.equal(await page.locator('link[rel~=icon][sizes=any]').getAttribute('href'),theme==='light'?blackFavicon:favicon);}await section('about');assert.equal(await page.locator('.about-identity img').getAttribute('src'),blackLogo);
 });
 await step('Home search stays centered and usable with long names on narrow screens',async()=>{
  await page.locator('#home-button').click();for(const width of [390,320]){await page.setViewportSize({width,height:844});await page.waitForTimeout(150);const boxes=await page.locator('.start-row').evaluate(row=>[row,...row.children].map(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width};}));for(const box of boxes)assert(box.left>=0&&box.right<=width,JSON.stringify(boxes));assert(boxes[2].width>=99);assert(await page.locator('#start-engine .dropdown-label').evaluate(el=>el.scrollWidth<=el.clientWidth+1));const logo=await page.locator('.homepage-logo').boundingBox();assert(Math.abs(logo.x+logo.width/2-width/2)<1);}
  await page.setViewportSize({width:1440,height:960});
 });
 await step('refresh, reopen and about:blank preserve embedded assets and preferences offline',async()=>{
  await page.reload();assert.equal(await combo().innerText(),long);assert.equal(await page.locator('link[rel~=icon][sizes=any]').getAttribute('href'),blackFavicon);const other=await context.newPage();await other.goto(file);assert.equal(await other.locator('#search-engine .dropdown-label').innerText(),long);assert.equal(await other.locator('.identity img').getAttribute('src'),blackLogo);await other.close();await section('privacy');const opened=page.waitForEvent('popup');await page.locator('#open-blank').click();const blank=await opened;await blank.locator('#start-input').waitFor();assert.equal(blank.url(),'about:blank');assert.equal(await blank.locator('.homepage-logo').getAttribute('src'),blackLogo);assert.equal(await blank.locator('link[rel~=icon][sizes=any]').getAttribute('href'),blackFavicon);await blank.close();
 });
 await page.locator('#home-button').click();await page.screenshot({path:'test-results/search-dropdown-logo-desktop.png'});await page.setViewportSize({width:390,height:844});await page.screenshot({path:'test-results/search-dropdown-logo-mobile.png'});
 await step('standalone interface loads without extra files or runtime errors',()=>{assert.deepEqual(errors,[]);assert.deepEqual(requests.filter(url=>url.startsWith('file:')&&url!==file),[]);assert.equal(requests.filter(url=>/^https?:/.test(url)).length,0);});
}catch(error){console.error(error.stack);results.push({name:'Harness',passed:false,error:error.message});process.exitCode=1;await page.screenshot({path:'test-results/search-dropdown-logo-failure.png'});}
finally{await writeFile('test-results/search-dropdown-logo.json',JSON.stringify({executedAt:new Date().toISOString(),results,errors},null,2));await browser.close();}

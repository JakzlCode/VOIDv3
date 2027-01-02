import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const [file,output]=process.argv.slice(2);
const browser=await chromium.launch({executablePath:browserPath(),chromiumSandbox:true});
const context=await browser.newContext({offline:true,viewport:{width:1380,height:850}});
await context.routeWebSocket('**/*',socket=>socket.close());
await context.addInitScript(()=>{
 if(window!==top||location.protocol!=='file:'||localStorage.getItem('void-iii:settings'))return;
 localStorage.setItem('void-iii:settings',JSON.stringify({
  version:5,autoUpdates:false,scrollingWarningDismissed:true,appearance:{radius:20,density:85},
 }));
});
const page=await context.newPage();
page.setDefaultTimeout(9000);
const report={browser:browser.version(),filters:[],errors:[]};
page.on('pageerror',error=>report.errors.push(error.message));
const first=selector=>page.locator(selector).first();
const click=selector=>first(selector).click();
const chord=async()=>page.keyboard.press('Escape');

try{
 await page.goto(pathToFileURL(file).href+'?dev&developer&fixture=local');
 await page.waitForFunction(()=>window.__VOID_APP_INITIALIZED__);
 await click('#settings-button');
 await click('#toggle-settings-search');
 const input=first('#settings-search'),results=first('#settings-search-results');
 const search=async query=>{
  await input.fill(query);
  return results.locator('[data-setting-id]').evaluateAll(rows=>rows.map(row=>row.dataset.settingId));
 };
 const press='appearance.pressFeedback';
 assert.equal((await search('animation style'))[0],press);
 assert.equal((await search('animaton style'))[0],press);
 assert.equal((await search('shrink'))[0],press);
 assert((await search('animation')).includes('appearance.motion'));
 assert((await search('text')).includes('appearance.addressFont'));
 assert((await search('speed')).includes('advanced.scheduling'));
 assert.equal((await search('colours'))[0],'appearance.accent');
 assert((await search('fragments')).includes('browsing.showFullUrl'));
 assert.deepEqual(await search('qxz unrelated'),[]);
 await search('animation style');
 await results.locator(`[data-setting-id="${press}"]`).hover();
 await results.screenshot({path:output.replace('.json','-search.png')});
 const star=results.locator(`[data-star-setting="${press}"]`);
 await star.click();
 assert.equal(await star.getAttribute('aria-pressed'),'true');
 await input.press('Home');
 await input.press('Enter');
 await first('[data-section=appearance][aria-current=page]').waitFor();
 const chooser=page.getByRole('combobox',{name:'Press Feedback Style',exact:true});
 await chooser.click();
 await page.getByRole('option',{name:'Scale',exact:true}).click();
 await click('[data-section=general]');
 assert.equal(await page.getByRole('combobox',{name:'Quick Access Press Feedback Style'}).innerText(),'Scale');
 report.search=true;

 // Test a short and a long tab row, near the maximum corner radius.
 await click('#sidebar-toggle');
 await page.waitForFunction(()=>Math.abs(document.getElementById('browser-sidebar').getBoundingClientRect().width-60)<.5);
 const rows=page.locator('#browser-sidebar .tab-row');
 for(const row of await rows.all()){
  for(const hovered of [false,true]){
   if(hovered)await row.hover();
   else await page.mouse.move(350,30);
   const geometry=await row.evaluate(node=>{
    const tab=node.getBoundingClientRect(),glyph=node.querySelector('.tab-glyph').getBoundingClientRect();
    const close=node.querySelector('.tab-close'),button=close.getBoundingClientRect();
    const hit=(x,y)=>document.elementFromPoint(x,y)?.closest('button');
    return {
     dx:glyph.x+glyph.width/2-tab.x-tab.width/2,dy:glyph.y+glyph.height/2-tab.y-tab.height/2,
     top:button.y-tab.y,right:tab.right-button.right,clipped:getComputedStyle(node).overflow,
     center:hit(glyph.x+glyph.width/2,glyph.y+glyph.height/2)?.classList.contains('tab-select'),
     inside:hit(button.x+button.width/2,button.y+button.height/2)===close,
    };
   });
   assert(Math.abs(geometry.dx)<.5&&Math.abs(geometry.dy)<.5,JSON.stringify(geometry));
   assert(geometry.top===5&&geometry.right===5&&geometry.clipped==='clip'&&geometry.center,JSON.stringify(geometry));
   if(hovered)assert(geometry.inside,JSON.stringify(geometry));
  }
 }
 await first('#browser-sidebar .tab-row.active').screenshot({path:output.replace('.json','-tab.png')});
 report.tabs=true;
 await click('#sidebar-toggle');

 await click('#dev-mode');
 const developer=page.getByRole('dialog',{name:'Developer Mode',exact:true});
 await developer.waitFor();
 assert(await developer.getByText(/transport diagnostics/).isVisible());
 await developer.screenshot({path:output.replace('.json','-developer.png')});
 await page.mouse.click(400,100);
 await developer.waitFor({state:'hidden'});
 assert(new URL(page.url()).searchParams.has('dev'));
 await click('#dev-mode');
 await chord();
 await developer.waitFor({state:'hidden'});
 assert.equal(await first('#dev-mode').evaluate(node=>node===document.activeElement),true);
 await click('#dev-mode');
 await developer.getByRole('button',{name:'Close Developer Mode'}).click();
 await developer.waitFor({state:'hidden'});
 assert(new URL(page.url()).searchParams.has('developer'));
 report.developerDismissal=true;

 await click('#logs-button');
 await page.waitForFunction(()=>getComputedStyle(document.documentElement).getPropertyValue('--logs-progress').trim()==='1');
 const toolbar=first('#severity');
 for(const width of [1380,500,320,240,178]){
  await page.setViewportSize({width,height:820});
  const buttons=toolbar.locator('button');
  assert.deepEqual(await buttons.allTextContents(),['All','Info','OK','Warn','Err','Stream','Debug']);
  const measurements=await toolbar.evaluate(node=>[...node.querySelectorAll('button')].map(button=>{
   const region=node.getBoundingClientRect(),bounds=button.getBoundingClientRect(),range=document.createRange();
   range.selectNodeContents(button);
   const text=range.getBoundingClientRect();
   const hit=document.elementFromPoint(bounds.x+bounds.width/2,bounds.bottom-4)?.closest('button');
   return {label:button.textContent,row:bounds.top,dx:text.x+text.width/2-bounds.x-bounds.width/2,
    dy:text.y+text.height/2-bounds.y-bounds.height/2,visible:text.left>=bounds.left&&text.right<=bounds.right,
    fits:bounds.left>=region.left-.25&&bounds.right<=region.right+.25,
    hit:hit===button,intercept:hit!==button?hit?.getAttribute('aria-label')||hit?.outerHTML.slice(0,100):undefined};
  }));
  for(const button of measurements)assert(button.visible&&button.fits&&button.hit&&Math.abs(button.dx)<.75&&Math.abs(button.dy)<1.25,JSON.stringify({width,button}));
  report.filters.push({width,rows:new Set(measurements.map(item=>item.row)).size});
  if(width===320)await toolbar.screenshot({path:output.replace('.json','-logs.png')});
 }
 await page.setViewportSize({width:1200,height:840});
 for(const name of ['Info','OK','Warn','Err','Stream','Debug','All']){
  const control=toolbar.getByRole('button',{name,exact:true});
  await control.click();
  assert.equal(await control.getAttribute('aria-pressed'),'true');
 }
 await click('#close-log');
 await click('#dev-mode');
 await developer.getByRole('button',{name:'Leave Developer Mode'}).click();
 await page.waitForURL(url=>!url.searchParams.has('dev')&&!url.searchParams.has('developer')&&url.searchParams.get('fixture')==='local');
 await page.waitForFunction(()=>window.__VOID_APP_INITIALIZED__&&!document.querySelector('#dev-mode'));
 report.explicitLeave=true;
 assert.deepEqual(report.errors,[]);
 report.passed=true;
}finally{
 await writeFile(output,JSON.stringify(report,null,2)+'\n');
 await browser.close();
}

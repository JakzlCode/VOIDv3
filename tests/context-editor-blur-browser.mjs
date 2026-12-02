import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const path=process.argv[2]||'candidates/context-editor-blur/VOID-III.html';
const output='test-results/context-editor-blur/'+(process.env.VOID_BROWSER_REPORT||'chromium');
const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
const report={browser:browser.version(),protocol:'file:',checks:[]};
try{
 await mkdir(output,{recursive:true});
 const context=await browser.newContext({viewport:{width:1120,height:660}});
 await context.routeWebSocket('**/*',ws=>ws.close());
 await context.addInitScript(()=>{
  if(location.protocol==='file:'&&!localStorage.getItem('void-iii:settings')){
   localStorage.setItem('void-iii:settings',JSON.stringify({scrollingWarningDismissed:true}));
  }
 });
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
 const pass=label=>{report.checks.push(label);console.log('PASS',label);};
 const shot=name=>page.screenshot({path:output+'/'+name+'.png',animations:'disabled'});
 const section=async name=>{
  if(!await page.locator('.settings-panel').isVisible())await page.locator('#settings-button').click();
  await page.locator(`[data-section=${name}]`).click();
 };
 const choose=async (combobox,name)=>{
  await combobox.click();await page.getByRole('option',{name,exact:true}).click();
 };
 const blur=(selector,pseudo)=>page.locator(selector).evaluate((node,pseudo)=>getComputedStyle(node,pseudo).backdropFilter,pseudo);
 const asideBlur=()=>blur('body','::before');
 const layout=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('void-iii:settings')).contextMenuLayout);
 async function drag(from,to){
  await from.scrollIntoViewIfNeeded();await to.scrollIntoViewIfNeeded();
  const a=await from.boundingBox(),b=await to.boundingBox();
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2);
  await page.mouse.down();
  await page.mouse.move(a.x+a.width/2+8,a.y+a.height/2+2,{steps:4});
  await page.mouse.move(b.x+b.width/2,b.y+3,{steps:12});
  await page.mouse.move(b.x+b.width/2+2,b.y+3);
  await page.mouse.up();
 }
 async function overscroll(owner){
  await owner.scrollIntoViewIfNeeded();
  await owner.and(page.locator('[data-scroll-ready=true]')).waitFor();
  await owner.evaluate(node=>node.scrollTop=0);
  await page.waitForFunction(id=>{
   const node=document.getElementById(id);
   return node?.dataset.scrollReady==='true'&&node.scrollTop===0;
  },await owner.getAttribute('id'));
  const result=await owner.evaluate(async node=>{
   const layer=document.querySelector(`[data-scroll-owner="${node.id}"]`);
   const content=[...node.children].filter(child=>child!==layer);
   const target=node.querySelector('button span,button,li')||node;
   const frame=()=>new Promise(requestAnimationFrame);
   const wheel=deltaY=>target.dispatchEvent(new WheelEvent('wheel',{deltaY,bubbles:true,cancelable:true,composed:true}));
   const read=()=>content.map(child=>child.style.translate).find(Boolean)||'';
   const count=()=>document.querySelectorAll(`[data-scroll-owner="${node.id}"]`).length;
   wheel(-90);const top=read();
   wheel(200);const reversed=node.scrollTop;
   node.scrollTop=node.scrollHeight;await frame();await frame();
   wheel(90);const bottom=read();
   return {top,bottom,reversed,count:count(),extent:node.scrollHeight-node.clientHeight};
  });
  assert(result.extent>0);
  assert(parseFloat(result.top.split(' ')[1])>0,JSON.stringify(result));
  assert(parseFloat(result.bottom.split(' ')[1])<0,JSON.stringify(result));
  assert(result.reversed>0);
  assert.equal(result.count,1);
  await page.waitForFunction(id=>document.getElementById(id)?.dataset.elasticOffset==='0',await owner.getAttribute('id'));
 }

 await page.goto(pathToFileURL(path).href);
 await section('appearance');
 const toggle=page.getByRole('checkbox',{name:'Blur Background Behind Popups',exact:true});
 const intensity=page.getByRole('slider',{name:'Blur Intensity',exact:true});
 const preview=page.locator('.popup-blur-example');
 assert(await toggle.isChecked());
 assert.equal(await intensity.inputValue(),'6');
 assert.equal(await preview.locator('output').innerText(),'6px');
 await intensity.press('ArrowRight');await intensity.press('ArrowRight');
 assert.equal(await preview.locator('output').innerText(),'8px');
 assert.equal(await blur('.popup-blur-example','::before'),'blur(8px)');
 await shot('live-blur-preview');
 const test=page.getByRole('button',{name:'Test Popup',exact:true});
 await test.click();
 const sample=page.getByRole('dialog',{name:'Test Popup'});
 assert.equal(await asideBlur(),'blur(8px)');
 assert.equal(await sample.evaluate(node=>getComputedStyle(node).filter),'none');
 assert((await sample.innerText()).includes('8px'));
 await shot('test-popup');
 await page.mouse.click(4,4);await sample.waitFor({state:'detached'});
 await test.click();await page.keyboard.press('Escape');await sample.waitFor({state:'detached'});
 await toggle.uncheck();assert.equal(await intensity.isVisible(),false);
 await test.click();
 assert.equal(await asideBlur(),'none');
 await sample.getByRole('button',{name:'Close'}).click();
 await toggle.check();
 const quick=page.getByRole('button',{name:'Quick Settings',exact:true});
 await quick.click();assert.equal(await asideBlur(),'blur(8px)');
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>getComputedStyle(document.body,'::before').visibility==='hidden');
 pass('Default and adjustable blur, sharp modal and preview, off state, and Escape/outside dismissal');

 await section('general');
 const open=page.getByRole('button',{name:'Customize',exact:true});
 await open.click();
 const editor=page.getByRole('dialog',{name:'Customize Context Menu'});
 const pool=editor.locator('.context-editor-list'),menu=editor.locator('.context-editor-preview');
 const grid=editor.locator('.context-editor-grid');
 const box=await grid.boundingBox(),outer=await editor.boundingBox();
 assert(box.width/outer.width>.91);
 assert((await menu.boundingBox()).width>(await pool.boundingBox()).width);
 assert.equal(await asideBlur(),'blur(8px)');
 const menuContext=editor.getByRole('combobox',{name:'Menu context'});
 await menuContext.click();
 assert.equal(await page.locator('body > [data-void-popup]').count(),2);
 assert.equal(await asideBlur(),'blur(8px)');
 await page.getByRole('option',{name:'Tabs',exact:true}).click();
 await overscroll(pool);await overscroll(menu);
 await pool.evaluate(node=>node.scrollTop=0);await menu.evaluate(node=>node.scrollTop=0);
 await shot('unified-editor');

 const duplicate=menu.getByRole('button',{name:'Remove Duplicate Tab'});
 await duplicate.click();
 const available=pool.locator('[data-pool=duplicate] > span');
 const back=menu.locator('[data-reorder-source=back] > span');
 await drag(available,back);
 assert((await layout()).tabs.sequence.indexOf('duplicate')<(await layout()).tabs.sequence.indexOf('back'));
 const title=menu.locator('[data-reorder-source=duplicate] > span');
 const saved=await layout();
 await title.click();assert.deepEqual(await layout(),saved);
 await drag(title,menu.locator('[data-reorder-source=volume] > span'));
 assert.notDeepEqual(await layout(),saved);
 assert.equal(await page.evaluate(()=>getSelection().toString()),'');
 await menu.getByRole('button',{name:'Move Duplicate Tab',exact:true}).press('ArrowDown');
 const separator=pool.locator('.divider-source > span');
 const dividers=()=>menu.locator('.context-editor-divider').count();
 const before=await dividers();
 await drag(separator,menu.locator('[data-reorder-source=forward] > span'));
 await drag(separator,menu.locator('[data-reorder-source=reload] > span'));
 assert.equal(await dividers(),before+2);
 assert(await separator.isVisible());
 const id=await menu.getAttribute('id');
 assert.equal(await page.locator(`[data-scroll-owner="${id}"]`).count(),1);
 await editor.getByRole('button',{name:'Reset to Default'}).click();
 assert.equal((await layout()).tabs,undefined);
 await page.setViewportSize({width:480,height:640});
 assert.equal((await grid.evaluate(node=>getComputedStyle(node).gridTemplateColumns)).split(' ').length,1);
 await shot('stacked-editor');
 await page.mouse.click(4,4);await editor.waitFor({state:'detached'});
 assert.equal(await page.locator(`[data-scroll-owner="${id}"]`).count(),0);
 pass('Shared editor, nested blur, direct text drag in both directions, keyboard reorder, reusable dividers, narrow layout, and pane overscroll');

 await page.setViewportSize({width:1120,height:660});
 await section('appearance');
 await overscroll(page.locator('.settings-panel'));
 const fontList=page.locator('.font-manager-list');
 await fontList.evaluate(node=>node.style.maxHeight='120px');
 await overscroll(fontList);
 const fontTrigger=page.getByRole('combobox',{name:'General Font',exact:true});
 await fontTrigger.click();
 const dropdown=page.getByRole('listbox',{name:'General Font'});
 await dropdown.evaluate(node=>node.style.setProperty('max-height','120px','important'));
 await overscroll(dropdown);
 await page.keyboard.press('Escape');
 await quick.click();
 const quickPanel=page.locator('.quick-settings');
 await quickPanel.evaluate(node=>node.style.setProperty('max-height','150px','important'));
 await overscroll(quickPanel);
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Browse Fonts',exact:true}).click();
 const fonts=page.getByRole('dialog',{name:'Browse Google Fonts'});
 await overscroll(fonts.locator('.font-browser-list'));
 await fonts.getByRole('button',{name:'Close',exact:true}).click();
 await section('shortcuts');
 await page.locator('#apply-alt-shortcuts').click();
 await overscroll(page.locator('.shortcut-preset-preview'));
 await page.keyboard.press('Escape');
 await page.locator('#metrics-button').click();
 const metrics=page.locator('.metrics-dialog');
 await metrics.evaluate(node=>node.style.maxHeight='130px');
 await overscroll(metrics);
 await page.keyboard.press('Escape');
 await page.locator('#logs-button').click();
 const logs=page.getByRole('dialog',{name:'Logs',exact:true});
 const logContents=logs.locator('.logs-content');
 await page.waitForFunction(()=>document.querySelector('[data-logs-refresh]')?.disabled===false);
 await logContents.evaluate(node=>{
  node.style.maxHeight='86px';
  for(let index=1;index<=12;index++){
   const entry=document.createElement('p');entry.textContent='Fixture log entry '+index;node.append(entry);
  }
 });
 await overscroll(logContents);
 await page.keyboard.press('Escape');
 await page.locator('#request-activity').click();
 const requests=page.locator('#request-monitor');
 assert.equal(await asideBlur(),'blur(8px)');
 await requests.evaluate(node=>node.style.maxHeight='75px');
 await overscroll(requests);
 await page.keyboard.press('Escape');
 const bookmarkBar=page.locator('#bookmarks-bar');
 await bookmarkBar.evaluate(node=>{
  // Force an overflow using an ordinary horizontal child.
  const child=document.createElement('span');child.style.flex='0 0 200vw';node.append(child);
 });
 await page.waitForFunction(()=>document.querySelector('#bookmarks-bar')?.dataset.scrollX==='true');
 await bookmarkBar.evaluate(node=>node.scrollLeft=0);
 assert.equal(await bookmarkBar.evaluate(node=>node.dataset.elastic),'false');
 assert.equal(await bookmarkBar.evaluate(node=>getComputedStyle(node).overscrollBehavior),'none');
 const bar=await bookmarkBar.boundingBox();
 await page.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);
 await page.mouse.wheel(90,0);
 await page.waitForFunction(()=>document.querySelector('#bookmarks-bar').scrollLeft>0);
 pass('Settings, fonts, dropdowns, Quick Settings, shortcut confirmation, Metrics, Logs, and Request Monitor share elasticity; bookmarks retain ordinary horizontal scrolling');

 await section('browsing');
 const address=page.locator('#address');
 const display=page.locator('.address-display');
 await page.getByRole('checkbox',{name:'Show Full URL',exact:true}).uncheck();
 assert.equal(await display.textContent(),'settings/browsing');
 await address.focus();assert.equal(await address.inputValue(),'void://settings/browsing');
 await address.press('Escape');
 const full='http://www.example.test:8080/a%20b/?q=2#part';
 await address.fill(full);await address.press('Enter');
 assert.equal(await display.textContent(),'www.example.test:8080/a%20b/');
 await address.focus();assert.equal(await address.inputValue(),full);
 await address.press('Escape');
 await section('appearance');
 await page.reload();await section('appearance');
 assert(await toggle.isChecked());assert.equal(await intensity.inputValue(),'8');
 pass('Simplified internal and website display keeps the full editing and navigation address; blur preferences persist after reload');
 assert.deepEqual(errors,[]);
 await writeFile(output+'/results.json',JSON.stringify(report,null,2)+'\n');
}finally{await browser.close();}

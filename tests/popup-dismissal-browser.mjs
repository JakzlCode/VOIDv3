import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const [file='latest.html',label='chromium']=process.argv.slice(2);
const out=process.env.VOID_BENCH_OUTPUT||'test-results/v1.4.10';
const browser=await chromium.launch({chromiumSandbox:true,executablePath:browserPath()});
const report={file,browser:browser.version(),checks:[]};
try{
 await mkdir(out,{recursive:true});
 const context=await browser.newContext({offline:true,viewport:{width:1240,height:850}});
 await context.routeWebSocket('**/*',socket=>socket.close());
 const page=await context.newPage();
 page.setDefaultTimeout(9000);
 const prefs=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('void-iii:settings'))||{});
 const open=()=>page.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
 const gone=popup=>popup.waitFor({state:'detached'});
 const outside=()=>page.mouse.click(3,3);
 const section=async name=>{
  if(!await page.locator('.settings-panel').isVisible())await page.locator('#settings-button').click();
  await page.locator(`[data-section=${name}]`).click();
 };
 const blur=on=>page.waitForFunction(on=>Number(getComputedStyle(document.body,'::before').opacity)===Number(on),on);
 const warning=page.getByRole('dialog',{name:'Elastic Scrolling Warning'});
 await open();await warning.waitFor();await blur(true);
 await warning.getByRole('checkbox').check();
 await outside();await gone(warning);await blur(false);assert.notEqual((await prefs()).scrollingWarningDismissed,true);
 await page.reload({waitUntil:'domcontentloaded'});
 await warning.getByRole('checkbox').check();await page.keyboard.press('Escape');await gone(warning);
 assert.notEqual((await prefs()).scrollingWarningDismissed,true);
 await page.reload({waitUntil:'domcontentloaded'});
 await warning.getByRole('checkbox').check();await warning.getByRole('button',{name:'I understand'}).click();await gone(warning);
 assert.equal((await prefs()).scrollingWarningDismissed,true);
 report.checks.push('Outside click and Escape cancel the startup warning, while explicit acknowledgment persists');

 const search=page.locator('#search-engine button');
 await search.click();await page.getByRole('option',{name:'Google',exact:true}).click();
 const google=page.getByRole('dialog',{name:'Google Search Compatibility'});
 await google.waitFor();await outside();await gone(google);
 assert.notEqual((await prefs()).searchEngine,'google');
 report.checks.push('Outside click cancels the pending Google selection');

 await section('appearance');
 await page.locator('#test-popup-blur').click();
 const test=page.locator('dialog[open]');
 await test.locator('h2').click();assert(await test.isVisible());await blur(true);
 await outside();await gone(test);await blur(false);
 await page.locator('#custom-accent').click();
 const picker=page.locator('.color-picker-dialog');
 await picker.locator('input').filter({visible:true}).first().waitFor();
 const accent=(await prefs()).appearance?.accent;
 await picker.locator('#picker-hex').fill('#3bab93');
 await outside();await gone(picker);
 assert.equal((await prefs()).appearance?.accent,accent);
 assert.equal(await page.locator('html').evaluate(n=>n.style.getPropertyValue('--accent').trim()),accent||'#9b6dff');
 await page.locator('#custom-accent').click();
 await picker.locator('#picker-hex').fill('#3bab93');
 await picker.locator('#picker-apply').click();await gone(picker);
 assert.equal((await prefs()).appearance.accent,'#3bab93');
 report.checks.push('Dialog interiors stay open, blur clears on dismissal, and accent draft rollback and explicit apply both work');

 await section('general');
 const contextButton=page.locator('#customize-context-menu');
 const editor=page.getByRole('dialog',{name:'Customize Context Menu'});
 const menuContext=editor.getByRole('combobox',{name:'Menu context'});
 const before=(await prefs()).contextMenuLayout;
 await page.evaluate(()=>{
  window.contextDraftMessages=[];
  window.contextDraftListener=new BroadcastChannel('void-iii:settings-sync:v1');
  window.contextDraftListener.onmessage=({data})=>{if(data.type==='update'&&data.fields?.contextMenuLayout)window.contextDraftMessages.push(data);};
 });
 await contextButton.click();
 await editor.locator('[data-removable=true]').first().focus();await page.keyboard.press('Delete');
 await menuContext.click();
 await page.getByRole('listbox',{name:'Menu context'}).waitFor();
 await outside();await gone(page.getByRole('listbox',{name:'Menu context'}));assert(await editor.isVisible());
 await outside();await gone(editor);assert.deepEqual((await prefs()).contextMenuLayout,before);
 assert.equal(await page.evaluate(()=>window.contextDraftMessages.length),0);
 await contextButton.click();await editor.locator('[data-removable=true]').first().focus();await page.keyboard.press('Delete');
 await editor.getByRole('button',{name:'Save',exact:true}).click();await gone(editor);
 assert.notDeepEqual((await prefs()).contextMenuLayout,before);
 await page.waitForFunction(()=>window.contextDraftMessages.length>0);
 report.checks.push('Outside click closes the editor dropdown first and discards the editor draft until Save is clicked');

 await section('appearance');
 const manager=page.locator('#font-manager');
 await manager.locator('input[type=file]').setInputFiles('public/assets/fonts/roboto/roboto-latin-400-normal.woff2');
 const imported=manager.locator('[data-font-id^=custom-font-]');
 const remove=imported.getByRole('button',{name:'Delete',exact:true});
 const confirm=page.getByRole('dialog',{name:'Delete imported font?'});
 for(const exit of [outside,()=>page.keyboard.press('Escape'),()=>confirm.getByRole('button',{name:'Cancel'}).click()]){
  await remove.click();await confirm.waitFor();await exit();await gone(confirm);
  assert(await manager.isVisible());assert.equal(await imported.count(),1);
 }
 await remove.click();await confirm.getByRole('button',{name:'Delete',exact:true}).click();await imported.waitFor({state:'detached'});
 report.checks.push('Font Manager stays open and preserves the font after three cancellation paths; explicit Delete removes it');

 const metrics=page.getByRole('dialog',{name:'Browser Metrics'});
 const metricsButton=page.locator('#metrics-button');
 const openMetrics=async()=>{await metricsButton.click();await metrics.waitFor();};
 await page.locator('#quick-settings-button').click();
 const box=await metricsButton.boundingBox();
 await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
 await gone(page.locator('.quick-settings'));assert(!await metrics.isVisible());
 await openMetrics();await outside();await gone(metrics);
 await page.locator('#request-activity').click();await outside();await page.locator('#request-monitor').waitFor({state:'hidden'});
 await metricsButton.click({button:'right'});await page.locator('.context-menu').waitFor();await outside();await gone(page.locator('.context-menu'));
 report.checks.push('Quick Settings, Metrics, Requests and right-click menus dismiss without activating an underlying control');

 await section('about');
 const [changelog]=await Promise.all([page.waitForEvent('popup'),page.getByRole('button',{name:'Open changelog'}).click()]);
 await changelog.getByRole('heading',{name:'Changelog',exact:true}).waitFor();
 await outside();assert(changelog.isClosed()||await changelog.waitForEvent('close').then(()=>true));
 report.checks.push('Clicking the VOID III opener outside the standalone Changelog closes it');

 // A future browser dialog inherits light-dismiss even without a component hook.
 await page.evaluate(()=>{
  for(const id of ['future-parent','future-child']){
   const dialog=document.createElement('dialog');dialog.id=id;dialog.textContent=id;
   document.body.append(dialog);dialog.showModal();
   dialog.addEventListener('close',()=>{window.futureResult=dialog.returnValue;dialog.remove();},{once:true});
  }
 });
 await outside();await gone(page.locator('#future-child'));assert(await page.locator('#future-parent').isVisible());
 await outside();await gone(page.locator('#future-parent'));
 assert.equal(await page.evaluate(()=>window.futureResult),'cancel');await blur(false);
 assert.equal(await page.locator('html').getAttribute('data-popup-outside-capture'),null);
 report.checks.push('A new native dialog inherits light-dismiss, leaves no overlay, and receives cancel');
}finally{
 await browser.close();await writeFile(`${out}/${label}-popup-dismissal.json`,JSON.stringify(report,null,2)+'\n');
}

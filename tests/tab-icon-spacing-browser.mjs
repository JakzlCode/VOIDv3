import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const [file='latest.html',label='chromium',baseline='candidates/v1.4.9-2/VOID-III.html']=process.argv.slice(2);
const output=process.env.VOID_BENCH_OUTPUT||'test-results/v1.4.10';
const browser=await chromium.launch({chromiumSandbox:true,executablePath:browserPath()});
try{
 await mkdir(output,{recursive:true});
 const ctx=await browser.newContext({reducedMotion:'reduce',offline:true,viewport:{width:1240,height:850}});
 await ctx.routeWebSocket('**/*',ws=>ws.close());
 await ctx.addInitScript(()=>{localStorage.setItem('void-iii:settings','{"scrollingWarningDismissed":true}');});
 const page=await ctx.newPage();
 const inspect=async (path,key)=>{
  await page.goto(pathToFileURL(path).href,{waitUntil:'domcontentloaded'});
  await page.locator('#settings-button').click();await page.locator('[data-section=appearance]').click();
  const area=page.locator('#tab-cloaking');
  await area.evaluate(n=>n.scrollIntoView({block:'center'}));
  await page.screenshot({path:`${output}/${label}-tab-icons-${key}.png`});
  return area.evaluate(n=>{
   const rect=selector=>n.querySelector(selector).getBoundingClientRect();
   const icon=rect('#tab-icon button'),actions=rect('.tab-identity-actions'),title=rect('.host-tab-preview-title'),preview=rect('.host-tab-preview');
   return {height:n.offsetHeight,iconToActions:actions.top-icon.bottom,actionsToTitle:title.top-actions.bottom,titleToPreview:preview.top-title.bottom,iconWidth:icon.width,iconHeight:icon.height,previewWidth:preview.width,previewHeight:preview.height};
  });
 };
 const before=await inspect(baseline,'before'),after=await inspect(file,'after');
 await writeFile(`${output}/${label}-tab-icons.json`,JSON.stringify({browser:browser.version(),before,after},null,2)+'\n');
 assert(after.height<before.height);assert(after.iconToActions<before.iconToActions);
 assert(after.actionsToTitle<before.actionsToTitle);assert(after.titleToPreview<=before.titleToPreview);
 for(const field of ['iconWidth','iconHeight','previewWidth','previewHeight'])assert.equal(after[field],before[field],field);
}finally{await browser.close();}

import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const browser=await chromium.launch({executablePath:browserPath(),headless:true,chromiumSandbox:true});
const reportDir='test-results/ui-refinement/'+(process.env.VOID_BROWSER_REPORT||'chromium');
const origin='https://void-package-ui.test',path=process.env.VOID_PACKAGE||'candidates/ui-refinement/VOID-III.html';
const html=await readFile(path),report={browser:browser.version(),checks:[]};
try{
 await mkdir(reportDir,{recursive:true});
 const context=await browser.newContext({reducedMotion:'reduce'});
 await context.routeWebSocket('**/*',ws=>ws.close());
 await context.route('**/*',route=>route.request().url()===origin+'/'?route.fulfill({body:html,contentType:'text/html'}):route.abort());
 await context.addInitScript(()=>{
  if(window!==top||!location.href.startsWith('https://void-package-ui.test/'))return;
  if(!localStorage.getItem('void-iii:settings'))localStorage.setItem('void-iii:settings',JSON.stringify({scrollingWarningDismissed:true}));
  const original=window.open;
  window.open=(...args)=>{
   if(sessionStorage.getItem('test-block-next')==='1'){
    sessionStorage.removeItem('test-block-next');
    sessionStorage.setItem('test-block-count',String(Number(sessionStorage.getItem('test-block-count')||0)+1));
    return null;
   }
   return original.apply(window,args);
  };
 });
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(14000);
 let popups=0;page.on('popup',()=>popups++);
 const ready=target=>target.waitForFunction(()=>window.__VOID_APP_INITIALIZED__===true);
 async function settings(target,section){
  const choice=target.locator(`[data-section="${section}"]`);
  if(!await choice.isVisible())await target.locator('#settings-button').click();
  await choice.click();
 }
 await page.goto(origin);await ready(page);
 await settings(page,'general');
 const toggle=target=>target.getByRole('checkbox',{name:'Automatically Open in about:blank',exact:true});
 assert.equal(await toggle(page).isChecked(),false);assert.equal(popups,0);
 await toggle(page).check();
 await settings(page,'privacy');
 const manuallyOpened=page.waitForEvent('popup');
 await page.getByRole('button',{name:'Open in about:blank',exact:true}).click();
 const manual=await manuallyOpened;await ready(manual);
 assert.equal(manual.url(),'about:blank');
 assert.equal(await manual.getByRole('tab',{name:'Settings',exact:true}).count(),1);
 await settings(manual,'general');assert.equal(await toggle(manual).isChecked(),true);
 assert.equal(popups,1);
 await manual.close();
 await page.evaluate(()=>sessionStorage.setItem('test-block-next','1'));
 await page.reload();await ready(page);
 await page.locator('#toast').getByRole('button',{name:'Open in about:blank'}).waitFor();
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('test-block-count')),'1');
 assert.equal(popups,1);
 const manualRetry=page.waitForEvent('popup');
 await page.locator('#toast').getByRole('button',{name:'Open in about:blank'}).click();
 const retry=await manualRetry;await ready(retry);assert.equal(retry.url(),'about:blank');await retry.close();
 await page.reload();await ready(page);assert.equal(popups,2);
 report.checks.push('Packaged default Off, manual opener copies live tabs and settings, popup-blocked startup offers manual retry, and reload does not repeat the attempt');
 const initial=await context.newPage(),automatic=initial.waitForEvent('popup');
 await initial.goto(origin);await ready(initial);
 const child=await automatic;await ready(child);
 assert.equal(child.url(),'about:blank');
 assert.equal(context.pages().length,3);
 await initial.reload();await ready(initial);
 assert.equal(context.pages().length,3);
 report.checks.push('Real automatically opened about:blank initializes once in a new launch, without recursion or duplicate popups on reload');
 await child.close();
 await settings(page,'appearance');
 await page.getByRole('button',{name:'Browse Fonts'}).click();
 await page.getByRole('dialog',{name:'Browse Google Fonts'}).waitFor();
 report.checks.push('Exact packaged candidate opens the existing Google Fonts browser');
 assert.deepEqual(errors,[]);
 await writeFile(reportDir+'/package-results.json',JSON.stringify(report,null,2)+'\n');
 for(const result of report.checks)console.log('PASS',result);
}finally{await browser.close();}

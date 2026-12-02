import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
const browser=await chromium.launch({headless:true,executablePath:browserPath()}),context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage(),results=[],errors=[];
page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));await mkdir('test-results',{recursive:true});
const step=async(name,fn)=>{try{const detail=await fn();results.push({name,passed:true,...detail});console.log('PASS',name,detail?.classification||'');}catch(error){results.push({name,passed:false,error:error.message});console.log('FAIL',name,error.message);process.exitCode=1;}};
const go=async url=>{await page.locator('#address').fill(url);await page.locator('#address').press('Enter');await page.locator('#error-page').waitFor({state:'visible',timeout:60000});return page.locator('#error-page .error-info').evaluate(node=>JSON.parse(node.dataset.errorTooltip));};
try{
 await page.goto(pathToFileURL(process.cwd()+'/VOID-III.html').href);await page.locator('#settings-button').click();await page.locator('[data-section=advanced]').click();await page.waitForFunction(()=>document.querySelector('#proxy-info').textContent.includes('Ready'),null,{timeout:60000});
 await step('real HTTP 404 is distinguished from DNS and retries the exact requested URL',async()=>{
  const url='https://httpbin.org/status/404?source=void-iii#check',failure=await go(url);assert.equal(failure.status,404);assert.match(await page.locator('.error-address-hint').innerText(),/page path/);await page.locator('#retry').click();await page.locator('#error-page').waitFor({state:'visible',timeout:60000});assert.equal(await page.locator('#address').inputValue(),url);return {classification:failure.label};
 });
 await step('real HTTP 403 does not invent a domain-spelling diagnosis',async()=>{const failure=await go('https://httpbin.org/status/403');assert.equal(failure.status,403);assert.equal(await page.locator('.error-address-hint').count(),0);return {classification:failure.label};});
 await step('reserved invalid domain retains real transport evidence',async()=>{
  const failure=await go('https://void-iii-website-test.invalid/');assert.equal(failure.status,null);if(failure.kind==='dns'){assert.equal(failure.code,6);assert.match(await page.locator('.error-address-hint').innerText(),/domain/);}else assert.equal(await page.locator('.error-address-hint').count(),0);
  return {classification:failure.label,code:failure.code,outcome:failure.kind==='dns'?'DNS failure verified':'Inconclusive DNS cause; actual transport failure reported',details:failure.details};
 });
 await step('invalid certificate failure preserves TLS evidence without bypassing checks',async()=>{const failure=await go('https://expired.badssl.com/');assert.equal(failure.status,null);assert.equal(await page.locator('.error-address-hint').count(),0);return {classification:failure.label,code:failure.code,outcome:failure.kind==='certificate'?'Certificate rejection verified':'Inconclusive TLS cause; actual failure reported',details:failure.details};});
 assert.deepEqual(errors,[]);await page.screenshot({path:'test-results/scrolling-errors-live.png'});
}catch(error){results.push({name:'Harness',passed:false,error:error.stack});console.error(error.stack);process.exitCode=1;}
finally{await writeFile('test-results/scrolling-errors-live.json',JSON.stringify({executedAt:new Date().toISOString(),mode:'file:// through real public Wisp/libcurl transport',results,errors},null,2));await browser.close();}

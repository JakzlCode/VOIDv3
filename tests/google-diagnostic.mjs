import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {pathToFileURL} from 'node:url';
const browser=await chromium.launch({headless:true,executablePath:browserPath()});
try {
 const page=await browser.newPage();
 await page.goto(pathToFileURL(process.cwd()+'/VOID-III.html').href);
 await page.locator('#address').fill('https://www.google.com/search?q=web%20standards');
 await page.locator('#address').press('Enter');
 await page.waitForFunction(()=>document.querySelector('#status').textContent==='Error',null,{timeout:90000});
 const error=await page.locator('#error-page').innerText();
 assert.match(error,/Google requires a browser capability/);
 console.log('PASS Google JavaScript retry page produces a clear compatibility error');
 console.log(error);
} finally {await browser.close();}

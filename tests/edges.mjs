import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { browserPath } from './browser-path.mjs';
const browser = await chromium.launch({ headless:true, executablePath:browserPath() });
const page = await browser.newPage();
const exceptions = [];
page.on('pageerror', error => exceptions.push(error.message));
const open = async url => { await page.locator('#address').fill(url); await page.locator('#address').press('Enter'); };
try {
  await page.goto('http://localhost:3000');
  await open('javascript:alert(1)');
  assert.match(await page.locator('#toast').innerText(), /HTTP or HTTPS/);
  console.log('PASS invalid URL displays understandable validation');
  await open('https://example.com');
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Ready'));
  await page.locator('#back').click();
  await page.locator('#start-input').waitFor();
  assert.equal(await page.locator('.tab-row.active .tab-text').innerText(),'New tab');
  await page.locator('#forward').click();
  await page.waitForFunction(()=>document.querySelector('.tab-row.active .tab-text').textContent==='Example Domain');
  console.log('PASS Back to new-tab page and Forward restore the live page');
  await open('http://localhost/');
  await page.locator('#retry').waitFor({timeout:15000});
  assert.match(await page.locator('#error-page').innerText(), /could not be reached/);
  await page.locator('#retry').click();
  await page.locator('#retry').waitFor({timeout:15000});
  assert.ok(await page.locator('#retry').isVisible());
  console.log('PASS actual private destination is blocked, error page and Retry work');
  const denied = await new Promise((done, fail) => {
    const req = http.get('http://localhost:3000/', { headers: { Host: 'evil.example:3000' } }, res => { res.resume(); done(res.statusCode); });
    req.on('error', fail);
  });
  assert.equal(denied,403);
  console.log('PASS server rejects a nonlocal Host');
  assert.deepEqual(exceptions,[]);
} finally { await browser.close(); }

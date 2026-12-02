import { chromium } from 'playwright';
import { browserPath } from './browser-path.mjs';
const browser = await chromium.launch({ headless: true, executablePath: browserPath() });
const page = await browser.newPage({ viewport: { width:1440,height:960 } });
page.on('pageerror', error => console.log('Page error:', error.message));
await page.goto('http://localhost:3000');
for (const url of ['https://lite.duckduckgo.com/lite/?q=browser+proxy','https://html.duckduckgo.com/html/?q=browser+proxy','https://www.bing.com/search?q=browser+proxy','https://en.wikipedia.org/wiki/Web_proxy','https://developer.mozilla.org/en-US/docs/Web/JavaScript']) {
  await page.locator('#address').fill(url); await page.locator('#address').press('Enter');
  await page.waitForTimeout(6000);
  const frame = page.frames().find(f=>f.url().includes('/proxy/'));
  console.log(JSON.stringify({url,status:await page.locator('#status').innerText(),title:await frame?.title().catch(()=>''),text:(await frame?.locator('body').innerText().catch(()=>''))?.slice(0,1200)}));
}
await browser.close();

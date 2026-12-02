import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { startServers } from '../server/index.mjs';
import { resolvePublicHost } from '../server/security.mjs';
import { startFixture, fixtureRequests } from './fixture.mjs';
import { browserPath } from './browser-path.mjs';

await mkdir('test-results', { recursive: true });
const fixture = await startFixture();
const servers = await startServers({ port: 3100, enginePort: 3101, fixtureMode: true,
  resolver: hostname => hostname === 'fixture.void.test' ? '127.0.0.1' : resolvePublicHost(hostname) });
const browser = await chromium.launch({ headless: true, executablePath: browserPath() });
const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => { errors.push(error.message); console.log('PAGEERROR',error.message); });
page.on('console', msg => { if (msg.type() === 'error') { errors.push(msg.text()); console.log('CONSOLE',msg.text().slice(0,400)); } });
const results = [];
const step = async (name, action) => {
  try { await action(); results.push({ name, passed: true }); console.log('PASS', name); }
  catch (error) { results.push({ name, passed: false, error: error.message }); console.log('FAIL', name, error.message); await page.screenshot({ animations: 'disabled', path: 'test-results/failure.png' }); throw error; }
};
async function open(url) {
  await page.locator('#address').fill(url); await page.locator('#address').press('Enter');
}
const engine = () => page.frames().find(frame => frame.url() === 'http://localhost:3101/');
const web = () => engine().childFrames().find(frame => !frame.url().startsWith('about:') && frame.url().includes('/proxy/'));
const waitText = async (selector, value) => {
  await page.waitForFunction(({ selector, value }) => {
    const iframe = document.querySelector('#engine');
    return !!iframe;
  }, { selector, value });
  const started = Date.now();
  while (Date.now() - started < 20000) {
    const frames = engine()?.childFrames() || [];
    for (const frame of frames) {
      if (await frame.locator(selector).textContent({ timeout: 200 }).catch(() => '') === value) return frame;
    }
    await page.waitForTimeout(100);
  }
  throw new Error(`Expected ${selector}: ${value}. Status: ${await page.locator('#status').innerText()}`);
};
try {
  await page.goto('http://localhost:3100');
  await step('application starts with purple appearance and local fonts', async () => {
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'purple');
    await page.locator('#start-input').waitFor();
    const warning=page.getByRole('dialog').filter({has:page.getByRole('button',{name:'I understand'})});
    await warning.getByRole('checkbox').check();
    await warning.getByRole('button',{name:'I understand'}).click();
    assert.equal(await page.locator('.tab-row').count(), 1);
    await page.evaluate(() => document.fonts.load('12px "JetBrains Mono"'));
    assert.equal(await page.evaluate(() => document.fonts.check('12px "JetBrains Mono"')), true);
    await page.screenshot({ animations: 'disabled', path: 'test-results/newtab.png' });
  });
  await step('proxy loads HTML, external CSS, image, font, fetch, XHR, and ES modules', async () => {
    await open('http://fixture.void.test:3909/');
    const frame = await waitText('#module', 'ES modules work');
    await waitText('#fetch', 'Fetch works'); await waitText('#xhr', 'XHR works');
    assert.equal(await frame.locator('#css').evaluate(el => getComputedStyle(el).color), 'rgb(30, 140, 80)');
    await frame.waitForFunction(() => document.querySelector('#image').naturalWidth === 30);
    await frame.evaluate(() => document.fonts.ready);
    assert.equal(await frame.evaluate(() => document.fonts.check('12px FixtureMono')), true);
    for (const path of ['/style.css','/image.svg','/font.woff2','/module.js','/dependency.js','/api']) assert.ok(fixtureRequests.some(r=>r.path===path), path);
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Ready'));
  });
  await step('tab switching and appearance changes preserve live DOM and script state', async () => {
    await web().locator('#counter').click(); await web().locator('#page-input').fill('retained page state');
    await page.locator('#new-tab').click();
    await page.locator('#settings-button').click();
    await page.locator('[data-section="appearance"]').click();
    await page.locator('[data-theme-choice="midnight"]').click();
    await page.locator('[data-accent="#70bba0"]').click();
    const originalTab = page.locator('.tab-select').filter({ hasText: 'Proxy fixture' });
    await originalTab.click();
    assert.equal(await web().locator('#counter').innerText(), 'Count 1');
    assert.equal(await web().locator('#page-input').inputValue(), 'retained page state');
  });
  await step('client-side pushState, replaceState, native back and forward', async () => {
    await web().locator('#push').click();
    await page.waitForFunction(() => document.querySelector('#address').value.endsWith('/client-route'));
    await web().locator('#replace').click();
    await page.waitForFunction(() => document.querySelector('#address').value.endsWith('/replaced-route'));
    await page.locator('#back').click();
    await page.waitForFunction(() => document.querySelector('#address').value === 'http://fixture.void.test:3909/');
    assert.equal(await web().locator('#counter').innerText(), 'Count 1');
    await page.locator('#forward').click();
    await page.waitForFunction(() => document.querySelector('#address').value.endsWith('/replaced-route'));
    assert.equal(await web().evaluate(() => history.state.value), 9);
  });
  await step('cookies and origin storage survive reload', async () => {
    await web().locator('#store').click(); await web().locator('#cookie').click();
    const frame = await waitText('#storage', 'persisted');
    await frame.waitForFunction(() => document.querySelector('#cookie-result').textContent.includes('client=kept'));
    assert.ok((await frame.locator('#cookie-result').innerText()).includes('server=kept'));
    assert.ok(!(await frame.evaluate(() => document.cookie)).includes('server=kept'));
    await page.locator('#reload').click(); await waitText('#module', 'ES modules work');
    assert.equal(await web().locator('#storage').innerText(), 'persisted');
  });
  await step('relative link, back, redirect, and redirect cookie', async () => {
    await web().locator('#next').click(); await waitText('h1', 'Next page');
    await page.waitForFunction(() => document.querySelector('#address').value.endsWith('/next'));
    await page.locator('#back').click(); await waitText('#module', 'ES modules work');
    await web().locator('#redirect').click(); const frame = await waitText('h1', 'Next page');
    assert.ok((await frame.locator('#server-cookie').innerText()).includes('redirect=kept'));
    assert.ok((await page.locator('#address').inputValue()).endsWith('/next'));
  });
  await step('GET and POST form submissions pass through proxy', async () => {
    await open('http://fixture.void.test:3909/'); await waitText('#module', 'ES modules work');
    await web().locator('#get-form button').click(); await waitText('#form-result', 'hello world');
    assert.equal(await web().locator('#method').innerText(), 'GET');
    await open('http://fixture.void.test:3909/'); await waitText('#module', 'ES modules work');
    await web().locator('#post-form button').click(); await waitText('#form-result', 'posted value');
    assert.equal(await web().locator('#method').innerText(), 'POST');
  });
  await step('target blank opens a separate live tab and close releases its frame', async () => {
    await open('http://fixture.void.test:3909/'); await waitText('#module', 'ES modules work');
    const before = engine().childFrames().length;
    await web().locator('#new-window').click(); await waitText('h1', 'Next page');
    assert.equal(engine().childFrames().length, before + 1);
    await page.locator('.tab-row.active .tab-close').click();
    await page.locator('.tab-select').filter({ hasText: 'Proxy fixture' }).click();
    await page.waitForFunction(() => document.querySelector('.tab-row.active .tab-text').textContent === 'Proxy fixture');
    assert.equal(engine().childFrames().length, before);
  });
  await step('stop loading cancels navigation and loading indicator', async () => {
    await open('http://fixture.void.test:3909/slow');
    await page.locator('#reload[aria-label="Stop loading"]').waitFor();
    await page.locator('#reload').click();
    await page.waitForFunction(() => document.querySelector('#progress').hidden);
  });
  await step('appearance persists after refresh and responsive layout stays within viewport', async () => {
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'midnight');
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent')), '#70bba0');
    await page.locator('#settings-button').click();
    await page.locator('[data-section="appearance"]').click();
    await page.screenshot({ animations: 'disabled', path: 'test-results/appearance.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    // The responsive sidebar occupies its own grid column, including on mobile.
    await page.waitForFunction(()=>{
      const workspace=document.querySelector('.workspace').getBoundingClientRect();
      const sidebar=document.querySelector('.sidebar').getBoundingClientRect();
      return Math.abs(workspace.left-sidebar.right)<=1 && Math.abs(workspace.right-innerWidth)<=1 && workspace.width>=innerWidth*.57;
    });
    await page.screenshot({ animations: 'disabled', path: 'test-results/mobile.png' });
    await page.setViewportSize({ width: 1440, height: 960 });
  });
  await step('real public website loads through restricted network transport', async () => {
    await open('https://example.com/');
    const started = Date.now();
    while (Date.now() - started < 25000) {
      if ((await web()?.locator('body').innerText({timeout:200}).catch(()=>''))?.includes('This domain')) return;
      await page.waitForTimeout(150);
    }
    throw new Error('Real website did not load');
  });
  await step('real search returns clickable results through the proxy', async () => {
    await open('javascript');
    await page.waitForFunction(() => document.querySelector('#address').value.startsWith('https://www.bing.com/search?q='));
    const started = Date.now();
    while (Date.now() - started < 25000) {
      if (await web()?.locator('#b_results .b_algo').count()) {
        console.log('Bing result count:', await web().locator('#b_results .b_algo').count()); return;
      }
      await page.waitForTimeout(150);
    }
    throw new Error('Search did not return result links');
  });
  await step('website data clearing removes cookies and persisted page storage', async () => {
    await page.locator('#settings-button').click();
    await page.locator('[data-section="privacy"]').click();
    await page.locator('#clear-data').click();
    await page.locator('dialog button[value="confirm"]').click();
    await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('Website data cleared'));
    assert.equal(engine().childFrames().length, 0);
    await page.locator('#new-tab').click();
    await open('http://fixture.void.test:3909/'); const frame = await waitText('#module', 'ES modules work');
    assert.equal(await frame.locator('#storage').innerText(), 'empty');
    const cookie = await frame.evaluate(() => document.cookie);
    assert.ok(!cookie.includes('client=kept'));
    assert.ok(!fixtureRequests.at(-1).cookie.includes('redirect=kept'));
  });
  await step('saved tabs restore lazily and preferences survive app reload', async () => {
    await page.locator('#settings-button').click();
    await page.locator('[data-section="privacy"]').click();
    await page.locator('[data-section="general"]').click();
    await page.getByRole('combobox',{name:'Startup behavior'}).click();
    await page.getByRole('option',{name:'Restore previous tabs',exact:true}).click();
    const count = await page.locator('.tab-row').count();
    await page.reload();
    await page.getByRole('combobox',{name:'Startup behavior'}).waitFor();
    assert.equal(await page.locator('.tab-row').count(), count);
    assert.match(await page.getByRole('combobox',{name:'Startup behavior'}).innerText(), /Restore previous tabs/);
    await page.locator('.tab-select').filter({hasText:'fixture.void.test'}).click();
    await waitText('#module','ES modules work');
  });
  await step('no uncaught application or integration console errors, including tab cleanup', async () => assert.deepEqual(errors, []));
} catch (error) {
  console.error(error.message); process.exitCode = 1;
} finally {
  await writeFile('test-results/browser-results.json', JSON.stringify({ executedAt: new Date().toISOString(), results, consoleErrors: errors, fixtureRequests }, null, 2));
  await browser.close();
  fixture.closeAllConnections(); fixture.close();
  servers.shell.closeAllConnections(); servers.engine.closeAllConnections();
  await servers.close();
}

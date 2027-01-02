import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { browserPath } from './browser-path.mjs';

const origin = 'https://void-request-fixture.test';
const reportDir = process.env.VOID_REQUEST_REPORT || 'test-results/compact-request-status';
const fixture = `
  export async function createProxy() {
    let selected, documentId;
    const proxy = new EventTarget();
    window.requestFixture = {
      reads: 0, finished: 0, delay: 0, hosted: false, failures: 0, responses: [],
      emit(type, data = {}) { proxy.dispatchEvent(new CustomEvent('message', {detail:{type,...data}})); },
      go(data) {
        documentId = data.id;
        setTimeout(() => this.emit('state',{id:data.id,url:data.url,title:'Fixture site',loading:false,history:[data.url],index:0}),0);
      }
    };
    const fixture = window.requestFixture;
    proxy.ready = true;
    proxy.queue = [];
    proxy.send = (type, data) => {
      if (type === 'select') selected = data.id;
      if (type === 'go') fixture.go(data);
      if (type !== 'metrics') return;
      fixture.reads++;
      const details = fixture.hosted ? {} : {queuedRequests:0,transportTimings:{resourceFailures:fixture.failures},scriptResponses:selected===documentId ? fixture.responses : []};
      const snapshot = {requestId:data.requestId,activeRequests:0,completedRequests:0,...details};
      setTimeout(() => {fixture.finished++;fixture.emit('metrics',snapshot);},fixture.delay);
    };
    setTimeout(()=>fixture.emit('ready'),0);
    return proxy;
  }
`;
const types = { js:'text/javascript', css:'text/css', html:'text/html', svg:'image/svg+xml', png:'image/png', ico:'image/x-icon', woff2:'font/woff2' };
const browser = await chromium.launch({ headless: true, chromiumSandbox: true, executablePath: browserPath() });
const context = await browser.newContext({ viewport: {width: 1060, height: 720}, serviceWorkers: 'block' });
await context.addInitScript(() => {
  localStorage.setItem('void-iii:settings', JSON.stringify({startup:'newtab', scrollingWarningDismissed:true, shortcutCustomizations:['nextTab'], shortcuts:{nextTab:'Alt+KeyJ'}}));
});
await context.route('**/*', async route => {
  const url = new URL(route.request().url());
  if (url.origin !== origin) return route.abort();
  if (url.pathname === '/proxy.js') return route.fulfill({contentType:'text/javascript',body:fixture});
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  const contentType = types[path.split('.').at(-1)];
  if (!contentType || !/^\/[\w./-]+$/.test(path) || path.includes('..')) return route.abort();
  try { return route.fulfill({contentType, body:await readFile('public'+path)}); }
  catch { return route.fulfill({status:404, body:''}); }
});

const page = await context.newPage();
page.setDefaultTimeout(6500);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const report = { browser:browser.version(), fixture:'Full source UI with controlled request events and diagnostics', passed: [] };
const pass = message => { report.passed.push(message); console.log('PASS', message); };
const outline = locator => locator.evaluate(node => getComputedStyle(node).outlineStyle);
const matches = (locator, selector) => locator.evaluate((node, selector) => node.matches(selector), selector);
const waitText = (selector, text) => page.waitForFunction(([selector,text]) => document.querySelector(selector)?.textContent === text, [selector,text]);
const prefs = options => page.evaluate(async options => (await import('/settings.js')).updateSettings(options), options);
const snapshotReads = () => page.evaluate(() => requestFixture.reads);
const settled = () => page.waitForFunction(() => requestFixture.reads === requestFixture.finished);
const chip = page.getByRole('button', {name:'Request Activity', exact:true});
const panel = page.getByRole('dialog', {name:'Request Activity'});
const close = panel.getByRole('button', {name:'Close Request Activity'});
const panelGone = () => panel.waitFor({state:'hidden'});

async function checkStatusGeometry() {
  const sizes = await chip.evaluate(pill => {
    const status = pill.querySelector('#status'), badge = pill.querySelector('i');
    const metrics = document.querySelector('#metrics-button');
    const style = getComputedStyle(pill);
    const text = document.createRange();
    text.selectNodeContents(status);
    const rect = pill.getBoundingClientRect(), dot = badge.getBoundingClientRect();
    const label = status.getBoundingClientRect(), m = metrics.getBoundingClientRect();
    const width = dot.width+text.getBoundingClientRect().width+['columnGap','paddingLeft','paddingRight','borderLeftWidth','borderRightWidth'].reduce((total,key)=>total+parseFloat(style[key]),0);
    return {
      label:status.textContent, width:rect.width, expected:width, height:rect.height, metricsHeight:m.height,
      aligned:rect.top===m.top&&rect.bottom===m.bottom, centered:Math.abs(dot.top+dot.height/2-label.top-label.height/2)<1,
      fits:rect.right<=innerWidth&&status.scrollWidth<=status.clientWidth+1, icon:pill.querySelector('.status-chevron,svg')!==null,
    };
  });
  assert.equal(sizes.height,sizes.metricsHeight);
  assert(sizes.aligned&&sizes.centered&&sizes.fits&&!sizes.icon,JSON.stringify(sizes));
  assert(Math.abs(sizes.width-sizes.expected)<1,JSON.stringify(sizes));
  return sizes;
}

try {
  await mkdir(reportDir, {recursive:true});
  await page.goto(origin);
  await waitText('#status','Ready');
  const readyGeometry = await checkStatusGeometry();
  if(!process.argv.includes('--activity-only')){
    await page.locator('#new-tab').click();
    const first = page.getByRole('tab').first(), second = page.getByRole('tab').nth(1);
    await first.click();
    assert(await matches(first, ':focus'));
    await page.keyboard.press('x');
    assert(await matches(first, ':focus-visible'), 'Browser heuristic should reproduce in the fixture');
    assert.equal(await outline(first), 'none');
    assert.equal(await first.getAttribute('aria-selected'), 'true');
    await page.keyboard.press('Alt+j');
    assert.equal(await second.getAttribute('aria-selected'), 'true');
    assert.equal(await outline(first),'none');
    for (let cycle=0;cycle<3;cycle++) {
      await first.locator('.tab-glyph').click();
      await second.locator('.tab-glyph').click();
    }
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    assert(await matches(second,':focus-visible'));
    assert.equal(await outline(second),'solid');
    await page.keyboard.press('ArrowUp');
    assert(await matches(first,':focus-visible'));
    assert.equal(await first.getAttribute('aria-selected'),'true');
    await page.locator('[data-tab-id]').nth(1).hover();
    await page.locator('[data-close-tab]').nth(1).click();
    assert.equal(await page.getByRole('tab').count(),1);
    pass('Pointer tab selection, ordinary letters, configured shortcut, repeated icon switching, close buttons, Tab / Shift+Tab and arrow navigation');

    await page.locator('#settings-button').click();
    await page.keyboard.press('x');
    assert.equal(await outline(page.locator('#settings-button')),'none');
    await page.locator('#search-engine [role=combobox]').click();
    await page.keyboard.press('ArrowDown');
    assert(await page.getByRole('listbox').isVisible());
    await page.keyboard.press('Escape');
    assert(await matches(page.locator('#search-engine [role=combobox]'),':focus-visible'));
  }
  const address = page.locator('#address');
  await address.fill('https://fixture.example/');
  assert(await matches(page.locator('.address-bar'),':focus-within'));
  await address.press('Enter');
  await page.getByRole('tab', {name:'Fixture site'}).waitFor();
  if(!process.argv.includes('--activity-only')){
    await page.locator('#tabs').getByRole('tab',{name:'Fixture site'}).click({button:'right'});
    await page.getByRole('menu').waitFor();
    await page.keyboard.press('ArrowDown');
    assert(await page.getByRole('menu').locator(':focus-visible').count());
    await page.keyboard.press('Escape');
    pass('Settings, search selector, address field and keyboard context menu retain focus feedback');
  }

  const active=page.locator('#tabs .tab-row.active');
  const glyph=active.locator('.tab-glyph');
  const favicon=async present=>page.evaluate(present=>{
   const url='https://fixture.example/';
   const id=document.querySelector('#tabs .tab-row.active').dataset.tabId;
   const canvas=document.createElement('canvas');canvas.width=canvas.height=16;
   const ctx=canvas.getContext('2d');
   ctx.fillRect(1,3,10,12);
   requestFixture.emit('favicon',{id,pageUrl:url,url:present?canvas.toDataURL():''});
   requestFixture.emit('state',{id,url,title:'Fixture site',loading:!present,history:[url],index:0});
  },present);
  await page.locator('#sidebar-toggle').click();
  await page.waitForFunction(()=>Math.abs(document.querySelector('#browser-sidebar').getBoundingClientRect().width-60)<.5);
  const centered=async visual=>assert(await glyph.evaluate((element,visual)=>{
   const row=element.closest('.tab-row').getBoundingClientRect();
   const image=element.querySelector('img');
   const r=visual&&image?image.getBoundingClientRect():element.getBoundingClientRect();
   const x=r.x+(visual?6:8),y=r.y+(visual?9:8);
   return Math.abs(x-row.x-row.width/2)<.55&&Math.abs(y-row.y-row.height/2)<.55;
  },visual));
  await favicon(true);
  await glyph.locator('img').waitFor();
  await page.waitForFunction(()=>document.querySelector('#tabs .tab-row.active .tab-glyph').style.getPropertyValue('--favicon-x')==='2px');
  await centered(true);
  await page.evaluate(()=>{
   const id=document.querySelector('#tabs .tab-row.active').dataset.tabId,url='https://fixture.example/';
   requestFixture.emit('state',{id,url,title:'Fixture site',loading:true,history:[url],index:0});
  });
  await active.locator('.tab-glyph.loading').waitFor();
  // A spinning border has a larger axis-aligned box during rotation but its center is stable.
  assert(await glyph.evaluate(element=>{
   const row=element.closest('.tab-row').getBoundingClientRect(),r=element.getBoundingClientRect();
   return Math.abs(r.x+r.width/2-row.x-row.width/2)<.55&&Math.abs(r.y+r.height/2-row.y-row.height/2)<.55;
  }));
  await favicon(true);
  await page.locator('#sidebar-toggle').click();
  pass('The collapsed sidebar centers a favicon with asymmetric transparent padding and a rotating loading icon');

  await chip.click();
  await panel.waitFor();
  await waitText('#request-monitor [data-count=queued]', '0');
  await page.waitForFunction(() => document.querySelector('.request-monitor-empty')?.textContent === 'No recent script responses.');
  await page.evaluate(() => requestFixture.emit('requests',{active:3,queued:2,completed:18,connectionState:'CONNECTED'}));
  await waitText('#request-monitor [data-count=active]', '3');
  await waitText('#request-monitor [data-count=queued]', '2');
  assert.match(await page.locator('#status').textContent(),/^5 pending/);
  assert((await checkStatusGeometry()).width>readyGeometry.width);
  await page.evaluate(() => {
    const now = Date.now();
    requestFixture.responses = [
      {url:'https://person:token@example.com/private?secret=1',at:now,status:200,kind:'module',mime:'text/javascript',headers:{cookie:'PRIVATE'},method:'GET',duration:400},
      {url:'https://api.example.net/hidden#secret',at:now+1,status:503,kind:'classic',mime:'text/html'},
    ];
    requestFixture.failures=1;
    requestFixture.emit('requests',{active:0,queued:0,completed:23,connectionState:'CONNECTED'});
  });
  await waitText('#status','Ready');
  await waitText('#request-monitor [data-count=completed]', '23');
  await waitText('#request-monitor [data-count=resourceFailures]', '1');
  const failed = panel.locator('summary[data-state=failed]');
  assert.equal(await failed.textContent(),'api.example.netHTTP 503');
  await failed.click();
  assert.match(await panel.innerText(),/Classic script · text\/html/);
  assert.doesNotMatch(await panel.textContent(), /secret|private|cookie|\bGET\b|400 ms/i);
  await page.screenshot({path:`${reportDir}/${process.env.VOID_FOCUS_REPORT || 'chromium'}-responses.png`});
  const readsAtRest = await snapshotReads();
  await page.waitForTimeout(550);
  assert.equal(await snapshotReads(),readsAtRest);
  pass('Live counts, real diagnostic fields, failed status, expandable rows, redaction, content-sized chip and no idle polling');

  await page.evaluate(() => {
    requestFixture.responses=Array.from({length:30}, (_,index)=>({url:'https://cdn.example.test/a',status:200,kind:'module',at:Date.now()+index}));
    requestFixture.emit('requests',{active:0,queued:0,completed:55});
  });
  await page.waitForFunction(() => document.querySelectorAll('.request-responses li').length === 20);
  const scroll = panel.locator('.request-monitor-content');
  await page.waitForFunction(() => document.querySelector('.request-monitor-content')?.dataset.scrollReady === 'true');
  const thumb=scroll.locator('.scrollbar-thumb').first();
  const rail=scroll.locator('.scrollbar-rail').first();
  const resting=await thumb.getAttribute('d');
  assert(!resting.includes(' A '));
  const anchorTrack=await rail.getAttribute('d');
  await scroll.hover();
  await page.mouse.wheel(0,80);
  await page.waitForFunction(() => document.querySelector('.request-monitor-content').scrollTop > 0);
  assert.equal(await thumb.getAttribute('d'),resting);
  for(const direction of [-1,1]){
    await scroll.evaluate((node,direction)=>node.scrollTop=direction<0?0:node.scrollHeight,direction);
    await page.waitForFunction(()=>document.querySelector('.request-monitor-content').dataset.elasticOffset==='0');
    await page.mouse.wheel(0,90*direction);
    await page.waitForFunction(direction=>{
      const node=document.querySelector('.request-monitor-content');
      return Number(node.dataset.elasticOffset)*direction<0&&node.querySelector('.scrollbar-thumb').getAttribute('d').includes(' A ');
    },direction);
    assert.equal(await rail.getAttribute('d'),anchorTrack);
    const suffix=direction<0?'top':'bottom';
    await page.screenshot({path:`${reportDir}/elastic-${suffix}.png`});
    await page.waitForFunction(()=>document.querySelector('.request-monitor-content').dataset.elasticOffset==='0');
    assert.equal(await thumb.getAttribute('d'),resting);
  }
  pass('Request Activity scrollbar stays straight while scrolling, curves at either elastic edge and returns to its stationary track');
  await page.setViewportSize({width:360,height:430});
  await prefs({appearance:{theme:'light',motion:false}});
  const rect = await panel.boundingBox();
  assert(rect.x>=0 && rect.y>=0 && rect.x+rect.width<=360 && rect.y+rect.height<=430);
  const list = panel.locator('.request-monitor-content');
  assert(await list.evaluate(list => list.scrollHeight > list.clientHeight));
  await list.evaluate(node=>node.scrollTop=0);
  await list.hover();
  await page.mouse.wheel(0,130);
  await page.waitForFunction(() => document.querySelector('.request-monitor-content').scrollTop > 0);
  await page.screenshot({path:`${reportDir}/${process.env.VOID_FOCUS_REPORT || 'chromium'}-paper.png`});
  await page.keyboard.press('Escape');
  await panelGone();
  assert(await matches(chip, ':focus'));
  await page.keyboard.press('Shift+Tab');
  assert(await matches(page.locator('#metrics-button'),':focus-visible'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert(await matches(close, ':focus-visible'));
  await chip.click();
  await panelGone();
  await chip.click();
  await page.locator('#metrics-button').click();
  await panelGone();
  // The dismissal gesture is consumed by the shared popup manager.
  await page.locator('#metrics-button').click();
  await page.getByRole('dialog',{name:'Browser Metrics'}).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog',{name:'Browser Metrics'}).waitFor({state:'hidden'});
  const activeTab = page.getByRole('tab',{name:'Fixture site'});
  await activeTab.click();
  await page.keyboard.press('x');
  assert.equal(await outline(activeTab),'none');
  pass('Small Paper viewport, scrolling list, reduced motion, keyboard open and Escape, trigger toggle, outside click and Browser Metrics');

  await page.setViewportSize({width:1060,height:720});
  await prefs({appearance:{theme:'purple',motion:true}});
  await settled();
  await page.evaluate(() => { requestFixture.hosted=true;requestFixture.delay=240; });
  for (let repeat=0;repeat<5;repeat++) {
    await chip.click();
    await close.click();
  }
  await chip.click();
  await page.waitForFunction(() => document.querySelector('.request-monitor-empty')?.textContent === 'Script response details are unavailable.');
  assert.equal(await panel.locator('[data-count=resourceFailures]').textContent(),'—');
  await page.evaluate(() => requestFixture.emit('requests',{active:2,completed:57}));
  await waitText('#request-monitor [data-count=active]', '2');
  assert.equal(await panel.locator('[data-count=queued]').textContent(),'—');
  await page.screenshot({path:`${reportDir}/${process.env.VOID_FOCUS_REPORT || 'chromium'}-void.png`});
  await close.click();
  await settled();
  const closedReads = await snapshotReads();
  await page.evaluate(() => requestFixture.emit('requests',{active:0,completed:59}));
  await page.waitForTimeout(550);
  assert.equal(await snapshotReads(),closedReads);
  const before = await snapshotReads();
  await chip.click();
  await page.waitForFunction(before => requestFixture.reads === before+1, before);
  await settled();
  assert.equal(await page.locator('#request-monitor').count(),1);
  await close.click();
  pass('Repeated open and close, delayed snapshots, one fresh read on reopening, unsupported fields and no reads while closed');

  report.statusGeometry=[];
  for (const width of [1060,480,360,320]) {
    await page.setViewportSize({width,height:600});
    for (const [connectionState,active,queued,label] of [
      ['CONNECTED',0,0,'Ready'],['CONNECTED',12,147,'159 pending'],
      ['CONNECTING',0,0,'Connecting'],['RECOVERING',2,4,'6 pending · Reconnecting'],
      ['DISCONNECTED',12,2048,'2060 pending · Disconnected'],
    ]) {
      await page.evaluate(data=>requestFixture.emit('requests',data),{connectionState,active,queued});
      await waitText('#status',label);
      report.statusGeometry.push({viewport:width,...await checkStatusGeometry()});
    }
  }
  await page.evaluate(()=>requestFixture.emit('requests',{connectionState:'CONNECTED',active:0,queued:0}));
  await waitText('#status','Ready');
  await chip.click();
  await panel.waitFor();
  await page.keyboard.press('Escape');
  await panelGone();
  await page.locator('.statusbar').screenshot({path:`${reportDir}/${process.env.VOID_FOCUS_REPORT || 'chromium'}-footer.png`});
  pass('Equal height and vertical alignment, exact content width, no chevron or clipping, and working trigger for all tested layouts');
  assert.deepEqual(errors, []);
  await writeFile(`${reportDir}/${process.env.VOID_FOCUS_REPORT || 'chromium'}.json`,JSON.stringify(report,null,2)+'\n');
} finally {
  await browser.close();
}

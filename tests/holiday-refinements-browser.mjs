import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const [file, output] = process.argv.slice(2);
const browser = await chromium.launch({executablePath: browserPath(), chromiumSandbox: true});
const context = await browser.newContext({viewport: {width: 1360, height: 850}, offline: true});
await context.routeWebSocket('**/*', socket => socket.close());
await context.addInitScript(() => {
 if (window !== top) return;
 const key = 'void-iii:settings';
 if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
  version: 5, autoUpdates: false, scrollingWarningDismissed: true,
  starredSettings: ['appearance.holidayMode', 'appearance.holidayIntensity'],
 }));
 const prototype = CanvasRenderingContext2D.prototype;
 const {clearRect,arc} = prototype;
 window.snowFrames = [];
 window.snowPaints = 0;
 let frame;
 prototype.clearRect = function (...args) {
  if (this.canvas.classList.contains('snowfall-particles')) {
   frame = {id: ++window.snowPaints, width: innerWidth, height: innerHeight, points: []};
   window.snowFrames.push(frame);
   if (window.snowFrames.length > 120) window.snowFrames.shift();
  }
  return clearRect.apply(this, args);
 };
 prototype.arc = function (x, y, radius, ...rest) {
  if (this.canvas.classList.contains('snowfall-particles')) frame.points.push({x,y,radius,alpha:this.globalAlpha});
  return arc.call(this, x, y, radius, ...rest);
 };
});

const page = await context.newPage();
page.setDefaultTimeout(9000);
const report = {browser: browser.version(), checks: [], errors: []};
page.on('pageerror', error => report.errors.push(error.message));
const url = pathToFileURL(file).href;
const canvas = page.locator('canvas.snowfall-particles');
const group = page.locator('#appearance-christmas');
const toggle = page.getByRole('checkbox', {name:'Christmas Mode',exact:true});
const search = page.locator('#settings-search');
const result = page.getByRole('button', {name:'Open Christmas Mode',exact:true});
const intensity = page.getByRole('slider', {name:'Snowfall Intensity',exact:true});
const quick = page.getByRole('checkbox', {name:'Quick Access Christmas Mode'});
const latestFrame = () => page.evaluate(() => window.snowFrames.at(-1));
const date = (year, month, day) => page.clock.setFixedTime(new Date(year, month - 1, day, 12));
const load = async query => {
 await page.goto(url + query);
 await page.waitForFunction(() => window.__VOID_APP_INITIALIZED__);
};
async function settings(section = 'appearance') {
 await page.locator('#settings-button').click();
 await page.locator(`[data-section="${section}"]`).click();
}
const shot = name => page.screenshot({path: output.replace('.json', '-' + name + '.png')});
const clickToggle = () => page.locator('.switch:has([data-toggle=holidayMode])').click();
async function noPaint() {
 await canvas.waitFor({state:'detached'});
 const paints = await page.evaluate(() => window.snowPaints);
 await page.waitForTimeout(160);
 assert.equal(await page.evaluate(() => window.snowPaints), paints);
}
async function searchChristmas() {
 await page.locator('#toggle-settings-search').click();
 await search.fill('Christmas Mode');
 await page.locator('#settings-search-results').waitFor();
}

try {
 await date(2026, 7, 6);
 await load('?fixture=snow');
 await settings();
 assert.equal(await group.isVisible(), false);
 await searchChristmas();
 assert.equal(await result.count(), 0);
 await search.press('Escape');
 await settings('general');
 assert.equal(await quick.count(), 0);

 await date(2026, 12, 1);
 await load('?fixture=snow');
 await settings();
 assert(await group.isVisible());
 assert.equal(await toggle.isChecked(), false);
 await noPaint();
 await searchChristmas();
 assert.equal(await result.count(), 1);
 await search.press('Escape');
 await settings('general');
 assert.equal(await quick.count(), 1);
 await settings();
 await clickToggle();
 await canvas.waitFor();
 assert.equal(await page.getByRole('combobox', {name:'Preview holiday'}).count(), 0);
 await page.locator('#home-button').click();
 await page.locator('#start-input').waitFor();
 await page.waitForFunction(() => window.snowFrames.at(-1)?.points.length >= 50);
 const initialFrame = await latestFrame();
 const quadrants = new Set(initialFrame.points.filter(({x,y}) => x >= 0 && y >= 0 && x < 1360 && y < 850)
  .map(({x,y}) => (x < 680 ? 0 : 1) + (y < 425 ? 0 : 2)));
 assert.equal(quadrants.size, 4);
 assert.equal(await canvas.evaluate(node=>getComputedStyle(node).pointerEvents),'none');
 await shot('home');

 await settings();
 const initial = await canvas.elementHandle();
 const beforeIncrease = await latestFrame();
 await intensity.press('End');
 await page.waitForFunction(count => window.snowFrames.at(-1)?.points.length >= count + 10, beforeIncrease.points.length);
 const entered = await page.evaluate(({id,points}) => {
  const seen = new Set(points.map(point => point.radius));
  const added = [];
  for (const frame of window.snowFrames.filter(frame => frame.id > id)) {
   for (const point of frame.points) {
    if (seen.has(point.radius)) continue;
    added.push(point);
    seen.add(point.radius);
   }
  }
  return added;
 }, beforeIncrease);
 assert(entered.length >= 10);
 assert(entered.every(({y,radius}) => y + radius < 0));
 await shot('intensity-increased');

 const beforeDecrease = await latestFrame();
 await intensity.press('Home');
 await page.waitForTimeout(800);
 const afterDecrease = await latestFrame();
 const left = await page.evaluate(({id,points}) => {
  let previous = points;
  const removed = [];
  for (const frame of window.snowFrames.filter(frame => frame.id > id)) {
   const current = new Set(frame.points.map(point => point.radius));
   removed.push(...previous.filter(point => !current.has(point.radius)));
   previous = frame.points;
  }
  return removed;
 }, beforeDecrease);
 const midScreen = beforeDecrease.points.find(point => point.y > 350 && point.y < 430);
 const surviving = afterDecrease.points.find(point => point.radius === midScreen.radius);
 assert(surviving.y > midScreen.y);
 assert.equal(surviving.alpha, midScreen.alpha);
 assert(left.every(point => point.y >= 850));
 assert(await canvas.evaluate((node,previous) => node === previous,initial));
 await shot('intensity-zero-draining');
 await intensity.press('End');
 report.geometry = {quadrants:quadrants.size, newFlakesAboveTop:entered.length, lowerEdgeExits:left.length};

 await page.setViewportSize({width:920,height:710});
 await page.waitForFunction(() => window.snowFrames.at(-1)?.width === 920);
 assert(await canvas.evaluate((node,previous) => node === previous,initial));
 await initial.dispose();
 await shot('resized');
 await page.emulateMedia({reducedMotion:'reduce'});
 await noPaint();
 await shot('reduced-motion');
 await page.emulateMedia({reducedMotion:'no-preference'});
 await canvas.waitFor();
 const speed = page.locator('[data-slider=animationSpeed]');
 await speed.press('Home');
 await noPaint();
 await speed.press('End');
 await canvas.waitFor();
 await clickToggle();
 await noPaint();
 await clickToggle();
 await canvas.waitFor();

 await date(2026,12,31);
 await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
 assert(await group.isVisible());
 await searchChristmas();
 assert.equal(await result.count(), 1);
 await date(2027,1,1);
 await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
 await noPaint();
 assert.equal(await group.isVisible(), false);
 assert.equal(await result.count(), 0);
 report.checks.push('December boundaries, default Off, Settings search and saved Quick Access favorites.');

 await load('?dev&fixture=snow');
 await settings();
 assert(await toggle.isChecked());
 assert.equal(await intensity.inputValue(), '100');
 await canvas.waitFor();
 await page.locator('#dev-mode').click();
 await page.getByRole('button',{name:'Leave Developer Mode'}).click();
 await page.waitForURL(value => !value.searchParams.has('dev') && value.searchParams.has('fixture'));
 await page.waitForFunction(() => window.__VOID_APP_INITIALIZED__);
 await settings();
 await noPaint();
 assert.equal(await group.isVisible(), false);
 assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('void-iii:settings')).appearance.holidayMode),true);
 report.checks.push('Developer Mode override, exit outside December, preference persistence, resize, and renderer cleanup.');
 report.checks.push('Intensity increases introduce flakes above the window. Zero intensity lets existing flakes fall without resetting the canvas.');
 assert.deepEqual(report.errors,[]);
 report.passed = true;
} catch (error) {
 report.failure = error.message;
 await shot('failure').catch(() => {});
 throw error;
} finally {
 await writeFile(output,JSON.stringify(report,null,2)+'\n');
 await browser.close();
}

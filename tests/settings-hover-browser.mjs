import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { browserPath } from './browser-path.mjs';

const oldOrigin = 'https://settings-before.test';
const newOrigin = 'https://settings-after.test';
const output = 'test-results/settings-hover';
const name = process.env.VOID_SETTINGS_HOVER_BROWSER || 'chromium';
const report = { sections: [], before: {}, after: {}, checks: [] };
const headings = ['general','appearance','browsing','shortcuts','privacy','advanced','about'];
const styles = ['font-faces','styles','controls','settings','browser-ui','motion','scrolling','errors','address-tools','sidebar'];
const types = { js:'text/javascript', css:'text/css', svg:'image/svg+xml', png:'image/png', ico:'image/x-icon', woff2:'font/woff2' };
const fixture = `
  import { SettingsView } from '/settings-view.js';
  import { settings, updateSettings, subscribeSettings } from '/settings.js';
  import { applyAppearance } from '/appearance.js';
  import { configuredRelays } from '/relay-config.js';
  import { Bookmarks } from '/bookmarks.js';
  import { importFont,loadImportedFont } from '/font-library.js';
  import { initializeFocusInput } from '/focus-input.js';
  import { initializeScrolling } from '/scrolling.js';
  const bookmarks = new Bookmarks();
  bookmarks.add('https://example.org/long-path-for-wrapping','Long bookmark title for the Settings row audit');
  const proxyInfo = () => ({engine:'Fixture',status:'Ready',canDiagnose:true,relays:{config:settings.relays,state:'READY',activeRelay:settings.relays.preferred,recent:[],activeRequests:0,pendingRequests:0,recoveryAttempts:0,relays:configuredRelays(settings.relays).map(relay=>({...relay,active:relay.endpoint===settings.relays.preferred}))}});
  document.documentElement.dataset.bookmarks = 'horizontal';
  initializeFocusInput();
  applyAppearance();
  const view = new SettingsView(document.querySelector('#internal-page'),{section:name=>view.setSection(name),searchEngine:searchEngine=>updateSettings({searchEngine}),dataAction:name=>window.lastAction=name,toast:()=>{},bookmarks,bookmarkOpen:()=>{},proxyInfo,diagnose:()=>{},relayAction:async()=>proxyInfo().relays});
  view.setSection('general');
  const scrolling = initializeScrolling(()=>settings.appearance);
  subscribeSettings(()=>{applyAppearance();view.sync();scrolling.update();});
  const testFont = async () => {
    const source = await fetch('/assets/fonts/inter/inter-latin-400-normal.woff2');
    const font = await importFont(new File([await source.arrayBuffer()],'Layout audit.woff2'));
    if (!await loadImportedFont(font.value)) throw new Error('Fixture font did not load');
    updateSettings({appearance:{font:font.value}});
    return font.value;
  };
  window.audit={ view,settings,updateSettings,testFont };
`;
const pageMarkup = `<!doctype html><html lang="en"><head><meta charset="utf-8">${styles.map(name=>`<link rel="stylesheet" href="/${name}.css">`).join('')}<style>#internal-page{left:var(--fixture-sidebar,0px)}</style></head><body><div class="internal-page" id="internal-page"></div><script type="module" src="/fixture.js"></script></body></html>`;

const previous = await mkdtemp(join(tmpdir(),'void-settings-before-'));
const baseline = 'candidates/focus-request-monitor/VOID-III.html';
const packed = await readFile(baseline, 'utf8');
const marker='data:application/x-xz;base64,', start=packed.indexOf(marker)+marker.length;
assert(start>=marker.length);
const archive = Buffer.from(packed.slice(start,packed.indexOf('</template>',start)),'base64');
execFileSync('tar',['-xJf','-','-C',previous,'public'],{input:archive,env:{...process.env,COPYFILE_DISABLE:'1'}});
await mkdir(output,{recursive:true});

const surfaces = [
  '.setting-card','.setting-row','.setting-actions','.data-action','.url-setting','.slider-row',
  '.shortcut-row','.shortcut-actions','.quick-access-row','.font-manager-heading','.font-manager-row',
  '.tab-identity-actions','.engine-list-actions','.search-engine-item','.bookmark-manager-toolbar',
  '.managed-bookmark','.diagnostic-actions','.relay-row','.relay-actions','.relay-diagnostics > summary',
  '.font-credits > div','.component-credits > div','.credit-links','.settings-group > p:has(> a)',
].join(',');
const representative = {
  profile: ['privacy','[data-setting-key="privacy.profile"]'],
  dropdown: ['general','[data-setting-key="general.startup"]'],
  slider: ['appearance','[data-setting-key="appearance.fontSize"]'],
  search: ['browsing','.search-engine-item'],
};

const browser = await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
try {
  report.browser = browser.version();
  const context = await browser.newContext({viewport:{width:1240,height:860},serviceWorkers:'block'});
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if (![oldOrigin,newOrigin].includes(url.origin)) return route.abort();
    if (url.pathname==='/') return route.fulfill({contentType:'text/html',body:pageMarkup});
    if (url.pathname==='/fixture.js') return route.fulfill({contentType:'text/javascript',body:fixture});
    const type=types[url.pathname.split('.').at(-1)];
    if (!type || !/^\/[\w./-]+$/.test(url.pathname) || url.pathname.includes('..')) return route.abort();
    const base=url.origin===oldOrigin?join(previous,'public'):'public';
    try { return route.fulfill({contentType:type,body:await readFile(base+url.pathname)}); }
    catch { return route.fulfill({status:404,body:''}); }
  });
  const errors=[];
  const page = await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(6500);
  const go = section => page.evaluate(section=>audit.view.setSection(section),section);
  const change = patch => page.evaluate(patch=>audit.updateSettings(patch),patch);
  const save = async (which, key, row) => {
    await row.hover({position:{x:8,y:10}});
    await page.evaluate(()=>document.fonts.ready);
    await row.screenshot({path:`${output}/${name}-${key}-${which}.png`,animations:'disabled'});
    const metrics = await row.evaluate(node=>{
      const rect=node.getBoundingClientRect();
      const children=[...node.children].filter(child=>!child.matches('.scrollbar-layer')).map(child=>child.getBoundingClientRect()).filter(rect=>rect.height>0);
      const style=getComputedStyle(node);
      return {top:rect.top,bottom:rect.bottom,above:Math.min(...children.map(r=>r.top))-rect.top,below:rect.bottom-Math.max(...children.map(r=>r.bottom)),radius:style.borderTopLeftRadius,background:style.backgroundColor,borderTop:style.borderTopWidth};
    });
    report[which][key]=metrics;
    return metrics;
  };
  for (const [phase,origin] of [['before',oldOrigin],['after',newOrigin]]) {
    await page.goto(origin);
    await page.waitForFunction(()=>!!window.audit);
    await change({appearance:{theme:'midnight',motion:false}});
    for (const [key,[section,selector]] of Object.entries(representative)) {
      await go(section);
      const row=page.locator(selector).first(), measured=await save(phase,key,row);
      if (phase==='after') {
        assert(Math.abs(measured.above-measured.below)<=1,`${key}: ${JSON.stringify(measured)}`);
        assert.equal(measured.borderTop,'0px');
        assert.notEqual(measured.background,'rgba(0, 0, 0, 0)');
      }
    }
  }
  assert(report.before.profile.above-report.before.profile.below>=10);
  assert.equal(report.before.profile.borderTop,'1px');

  await change({startup:'home',starredSettings:['privacy.profile','appearance.fontSize','appearance.tabPreset','privacy.panic','general.startup'],panic:{action:'url'},tabAppearance:{preset:'custom'}});
  const font=await page.evaluate(()=>audit.testFont());
  await page.waitForFunction(font=>document.fonts.check(`16px "VOID-${font}"`) && getComputedStyle(document.body).fontFamily.includes(font),font);
  const configurations = [
    {width:1500,height:900,sidebar:216,theme:'purple',fontSize:13,motion:true},
    {width:1120,height:730,sidebar:216,theme:'midnight',fontSize:11,motion:true},
    {width:480,height:720,sidebar:120,theme:'light',fontSize:17,motion:false},
    {width:360,height:720,sidebar:0,theme:'light',fontSize:17,motion:false},
  ];
  for (const config of configurations) {
    await page.setViewportSize({width:config.width,height:config.height});
    await page.emulateMedia({reducedMotion:config.motion?'no-preference':'reduce'});
    await page.evaluate(sidebar=>document.documentElement.style.setProperty('--fixture-sidebar',`${sidebar}px`),config.sidebar);
    await change({appearance:{theme:config.theme,fontSize:config.fontSize,motion:config.motion}});
    for (const section of headings) {
      await go(section);
      if (section==='advanced') await page.locator('.relay-diagnostics').evaluate(el=>el.open=true);
      const audit=await page.evaluate(({surfaces})=>{
        const panel=document.querySelector('#settings-panel');
        const problems=[];
        let rows=0;
        const visible=node=>node.getBoundingClientRect().height>0;
        for (const node of panel.querySelectorAll(surfaces)) {
          if (!visible(node)) continue;
          rows++;
          const rect=node.getBoundingClientRect(),style=getComputedStyle(node);
          const label=node.dataset.settingKey || node.className || node.tagName;
          const ptop=parseFloat(style.paddingTop),pbot=parseFloat(style.paddingBottom);
          if (Math.abs(ptop-pbot)>.25 || ptop<6 || style.borderTopLeftRadius!==getComputedStyle(document.documentElement).getPropertyValue('--radius')) problems.push([label,{ptop,pbot,radius:style.borderTopLeftRadius}]);
          if (style.borderTopWidth!=='0px' || style.borderBottomWidth!=='0px') problems.push([label,'row divider']);
          for (const child of node.querySelectorAll('input:not([type=hidden]),button,a[href],output')) {
            const b=child.getBoundingClientRect();
            if (b.height>0 && !child.closest('.scrollbar-layer') && (b.left<rect.left-1 || b.right>rect.right+1 || b.top<rect.top-1 || b.bottom>rect.bottom+1)) problems.push([label,child.outerHTML.slice(0,110),'overflow',Math.round(b.right-rect.right)]);
          }
          if (style.transitionProperty.includes('background-color') && document.documentElement.dataset.motion==='off' && parseFloat(style.transitionDuration)>0) problems.push([label,'reduced motion']);
        }
        if (panel.scrollWidth>panel.clientWidth+1) problems.push(['panel overflow',panel.scrollWidth,panel.clientWidth]);
        const groups=[...panel.querySelectorAll(':scope > .settings-group')].filter(visible);
        const dividers=groups.map(node=>getComputedStyle(node).borderBlockStartWidth);
        if (dividers.some((width,i)=>width!==(i?'1px':'0px'))) problems.push(['section divider',dividers]);
        return {rows,problems};
      },{surfaces});
      assert(audit.rows>0,section);
      assert.deepEqual(audit.problems,[],`${config.width}/${config.sidebar} ${section}`);
      report.sections.push({config,section,rows:audit.rows});
    }
  }

  await go('privacy');
  const profile = page.locator('[data-setting-key="privacy.profile"]');
  await profile.scrollIntoViewIfNeeded();
  await page.mouse.move(0,0);
  await profile.getByRole('button',{name:'Export'}).focus();
  await page.keyboard.press('Tab');
  assert.equal(await profile.evaluate(el=>el.matches(':focus-within') && getComputedStyle(el).backgroundColor!=='rgba(0, 0, 0, 0)'),true);
  await profile.getByRole('button',{name:'Export'}).click();
  assert.equal(await page.evaluate(()=>window.lastAction),'export-profile');
  await go('general');
  const quickProfile=page.locator('[data-quick-row="privacy.profile"]');
  await quickProfile.getByRole('button',{name:'Export'}).click();
  assert.equal(await page.evaluate(()=>window.lastAction),'export-profile');
  await page.locator('#toggle-settings-search').click();
  await page.locator('#settings-search').fill('Portable profile');
  await page.getByRole('button',{name:'Open Portable profile'}).click();
  await profile.waitFor();
  assert(await profile.locator('[data-star-setting="privacy.profile"]').getAttribute('aria-pressed')==='true');
  report.checks.push('Keyboard focus shading, favorite, Quick Access and Search navigation, Portable profile action and imported font');
  assert.deepEqual(errors,[]);
  await writeFile(`${output}/${name}.json`,JSON.stringify(report,null,2)+'\n');
  console.log(`${name}: ${report.sections.length} section layouts, ${report.sections.reduce((n,s)=>n+s.rows,0)} measured rows, before/after screenshots and interactions passed`);
} finally {
  await browser.close();
  await rm(previous,{recursive:true,force:true});
}

import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const [file='latest.html',label='chromium']=process.argv.slice(2);
const out=process.env.VOID_BENCH_OUTPUT||'test-results/v1.4.10';
const browser=await chromium.launch({chromiumSandbox:true,executablePath:browserPath()});
const report={file,browser:browser.version(),checks:[],fonts:{}};
try{
 await mkdir(out,{recursive:true});
 const context=await browser.newContext({viewport:{width:1240,height:850},reducedMotion:'reduce'});
 await context.routeWebSocket('**/*',socket=>socket.close());
 await context.addInitScript(()=>{
  if(window!==top)return;
  localStorage.setItem('void-iii:settings','{"scrollingWarningDismissed":true,"appearance":{"font":"inter"}}');
  const fetchSource=window.fetch;
  window.fontNetwork={active:0,peak:0,requests:[]};
  window.fetch=async function(resource,...args){
   const url=new URL(String(resource),location.href);
   if(!['fonts.googleapis.com','fonts.gstatic.com'].includes(url.hostname))return fetchSource.call(this,resource,...args);
   const state=window.fontNetwork;state.requests.push(url.href);state.peak=Math.max(state.peak,++state.active);
   try{return await fetchSource.call(this,resource,...args);}finally{state.active--;}
  };
 });
 let cdnBlocked=false;
 await context.route('https://fonts.googleapis.com/**',route=>{
  const url=new URL(route.request().url());
  return cdnBlocked||url.searchParams.get('family')?.startsWith('Alegreya:')?route.abort():route.continue();
 });
 await context.route('https://fonts.gstatic.com/**',route=>cdnBlocked?route.abort():route.continue());
 const page=await context.newPage();page.setDefaultTimeout(15000);
 await page.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
 await page.locator('#settings-button').click();await page.locator('[data-section=appearance]').click();
 const browserButton=page.getByRole('button',{name:'Browse Fonts',exact:true});
 const dialog=page.getByRole('dialog',{name:'Browse Google Fonts'}),search=dialog.getByRole('searchbox');
 const dimensions=()=>dialog.evaluate(n=>[n.offsetWidth,n.offsetHeight]);
 const open=()=>browserButton.click();
 const close=async()=>{await page.mouse.click(3,3);await dialog.waitFor({state:'detached'});};
 const cdp=await context.newCDPSession(page);
 await cdp.send('DOM.enable');await cdp.send('CSS.enable');
 async function glyphs(selector){
  const {root}=await cdp.send('DOM.getDocument');
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector});
  assert(nodeId);
  const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
  return fonts.map(({familyName,postScriptName,glyphCount,isCustomFont})=>({familyName,postScriptName,glyphCount,isCustomFont}));
 }
 const row=id=>dialog.locator('[data-google-font="'+id+'"]');
 const sample=id=>row(id).locator('[data-preview-state="ready"]');
 async function select(name,id){
  await search.fill(name);await sample(id).waitFor();
  const selector='[data-google-font="'+id+'"] [data-font-sample]';
  const actual=await glyphs(selector);
  assert(actual.some(face=>face.isCustomFont&&face.glyphCount>0));
  assert(actual.filter(face=>face.glyphCount>0).every(face=>face.isCustomFont&&face.familyName.toLowerCase().includes(name.toLowerCase().split(' ')[0])),JSON.stringify(actual));
  return actual;
 }
 await open();
 const size=await dimensions();
 const catalogList=dialog.locator('.font-browser-list');
 for(let i=0;i<11;i++)await catalogList.evaluate((list,n)=>{list.scrollTop=n%2?10000:0;},i);
 await search.fill('42dot Sans');
 report.fonts['42dot Sans']=await select('42dot Sans','42dotsans');
 report.fonts['Playfair Display']=await select('Playfair Display','playfairdisplay');
 report.fonts.Roboto=await select('Roboto','roboto');
 report.fonts['JetBrains Mono']=await select('JetBrains Mono','jetbrainsmono');
 assert.deepEqual(await dimensions(),size);
 const nameFont=await row('jetbrainsmono').locator('strong').evaluate(n=>getComputedStyle(n).fontFamily);
 const buttonFont=await row('jetbrainsmono').getByRole('button',{name:'Preview JetBrains Mono'}).evaluate(n=>getComputedStyle(n).fontFamily);
 assert.match(nameFont,/Inter/);assert.match(buttonFont,/Inter/);
 await dialog.getByRole('textbox',{name:'Preview text'}).fill('VOID 123');
 await dialog.getByRole('slider',{name:'Preview size'}).press('End');
 await sample('jetbrainsmono').getByText('VOID 123',{exact:true}).waitFor();
 assert.equal(await sample('jetbrainsmono').evaluate(n=>getComputedStyle(n).fontSize),'42px');
 assert.deepEqual(await dimensions(),size);
 await search.fill('Alegreya');
 await row('alegreya').getByText('Preview unavailable',{exact:true}).waitFor();
 const network=await page.evaluate(()=>window.fontNetwork);
 assert(network.peak<=3);
 assert(network.requests.every(url=>!new URL(url).searchParams.has('text')));
 report.network={peak:network.peak,requests:network.requests.length};
 await search.fill('Playfair Display');await sample('playfairdisplay').waitFor();
 await row('playfairdisplay').getByRole('button',{name:'Install Playfair Display',exact:true}).click();
 await row('playfairdisplay').getByRole('button',{name:'Apply Playfair Display',exact:true}).waitFor();
 await close();
 cdnBlocked=true;
 const playfairRequests=()=>page.evaluate(()=>window.fontNetwork.requests.filter(url=>new URL(url).searchParams.get('family')==='Playfair Display:wght@400').length);
 const count=await playfairRequests();
 await open();await search.fill('Playfair Display');await sample('playfairdisplay').waitFor();
 assert.equal(await playfairRequests(),count);
 report.fonts['Playfair Display installed']=await glyphs('[data-google-font=playfairdisplay] [data-font-sample]');
 assert(report.fonts['Playfair Display installed'].some(face=>face.isCustomFont&&face.glyphCount>0));
 await page.screenshot({path:`${out}/${label}-inline-preview.png`});
 await close();
 assert.equal(await page.evaluate(()=>[...document.fonts].filter(face=>face.family.startsWith('VOID-Catalog-')).length),0);
 report.checks.push('Actual Chromium-rendered glyphs identified from four fonts, stable dialog size, preview text and size, three concurrent requests, accurate failure state, installed font reused with CDN blocked, and temporary faces released');
}finally{await browser.close();await writeFile(`${out}/${label}-inline-fonts.json`,JSON.stringify(report,null,2)+'\n');}

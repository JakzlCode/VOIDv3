// Controlled real-browser layout checks. The proxy's network traffic is blocked.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
const baseline=process.argv.includes('--reproduce'),origin='https://void-selector.test';
const index=await readFile('public/index.html','utf8');
const stylePaths=[...index.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m=>m[1]);
const css=(await Promise.all(stylePaths.map(p=>readFile(baseline&&['/browser-ui.css','/address-tools.css'].includes(p)?'backups/search-selector-before'+p:'public'+p,'utf8')))).join('\n');
const app=(await build({stdin:{resolveDir:process.cwd(),contents:`
 import './public/app.js';
 import {settings,updateSettings} from './public/settings.js';
 Object.assign(window,{selectorSettings:settings,changeSelectorSettings:updateSettings});
 `},bundle:true,format:'esm',write:false,plugins:baseline?[{name:'baseline',setup(plugin){plugin.onLoad({filter:/public\/components\/dropdown\.js$/},async()=>({contents:await readFile('backups/search-selector-before/dropdown.js','utf8'),loader:'js',resolveDir:process.cwd()+'/public/components'}));}}]:[]})).outputFiles[0].text;
const html=index.replace(/<link rel="stylesheet"[^>]*>/g,'').replace('</head>',()=>'<style>'+css+'</style></head>');
const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
const ctx=await browser.newContext({viewport:{width:1440,height:920},serviceWorkers:'block'}),errors=[];
await ctx.route('**/*',async route=>{
 const url=new URL(route.request().url());if(url.origin!==origin)return route.abort();
 if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
 if(url.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:app});
 if(/^\/assets\/[a-zA-Z0-9_./-]+\.(png|svg|ico|woff2)$/.test(url.pathname)&&!url.pathname.includes('..')){
  try{return await route.fulfill({body:await readFile('public'+url.pathname),contentType:url.pathname.endsWith('woff2')?'font/woff2':url.pathname.endsWith('svg')?'image/svg+xml':url.pathname.endsWith('ico')?'image/x-icon':'image/png'});}catch{}
 }
 return route.abort();
});
const page=await ctx.newPage();page.setDefaultTimeout(7000);page.on('pageerror',error=>errors.push(error.message));
const result={browser:browser.version(),baseline,cycles:0,checks:0};
async function frames(){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
async function dimensions(){return page.evaluate(()=>{
 const host=document.querySelector('#search-engine'),trigger=host.querySelector('button'),label=host.querySelector('.dropdown-label'),address=document.querySelector('#address-form'),input=document.querySelector('#address');
 const box=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};
 const s=getComputedStyle(label);const labelBox=box(label),shown=s.display!=='none';
 return {host:box(host),trigger:box(trigger),label:labelBox,shown,lineHeight:parseFloat(s.lineHeight),text:label.textContent,scrollWidth:label.scrollWidth,nowrap:s.whiteSpace,inlineWidth:host.style.width,address:box(address),input:box(input),icon:box(host.querySelector('.dropdown-icon')),arrow:box(trigger.querySelector(':scope>svg')),viewport:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth};
 });}
try{
 await page.goto(origin);await page.waitForFunction(()=>window.__VOID_APP_INITIALIZED__===true&&window.changeSelectorSettings);
 await page.waitForFunction(()=>!document.querySelector('#start-input')?.disabled);await frames();
 const before=await dimensions();
 await page.evaluate(()=>{changeSelectorSettings({searchEngine:'bing'});document.querySelector('#progress').hidden=false;});await frames();
 const during=await dimensions();result.reproduction={before,during};
 if(baseline){assert(during.trigger.width<before.trigger.width);assert(during.label.height>during.lineHeight*1.5);console.log('REPRODUCED',JSON.stringify(result));}
 else{
  assert.equal(during.text,'Bing');assert.equal(during.inlineWidth,'');assert(during.label.height<=during.lineHeight+1);
  const custom=[{value:'custom-short',label:'Go',template:'https://example.com/?q=[query]',enabled:true},{value:'custom-long',label:'International Research Library Search Collection',template:'https://example.com/?q=[query]',enabled:true}];
  await page.evaluate(custom=>changeSelectorSettings({customSearchEngines:custom}),custom);
  const values=['bing','google','duckduckgo','brave','custom-short','custom-long'];
  for(const [value,label] of [['duckduckgo','DuckDuckGo'],['google','Google'],['bing','Bing'],['brave','Brave']]){
   await page.getByRole('combobox',{name:'Search engine',exact:true}).click();
   await page.getByRole('option',{name:label,exact:true}).click();
   if(value==='google')await page.getByRole('button',{name:'Agree',exact:true}).click();
   await page.waitForFunction(label=>document.querySelector('#search-engine .dropdown-label').textContent===label,label);
   await page.locator('#search-engine img').evaluate(image=>image.decode());
  }
  const combo=page.getByRole('combobox',{name:'Search engine',exact:true});
  await combo.focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('Home');await page.keyboard.press('Enter');
  await page.waitForFunction(()=>selectorSettings.searchEngine==='bing');
  await page.evaluate(()=>{const stale=document.querySelector('#search-engine img');changeSelectorSettings({searchEngine:'google'});const current=document.querySelector('#search-engine img');stale.onerror();if(document.querySelector('#search-engine img')!==current)throw new Error('An old icon failure replaced the selected icon.');});
  result.mouseAndKeyboard=true;

  const fonts=['sf','inter','jetbrains','geist','manrope','system'];
  const widths=[1440,1024,820,680,640,460,360];
  const tabs=page.locator('#tabs [role=tab]');
  for(let cycle=0;cycle<84;cycle++){
   const viewport=widths[cycle%widths.length],engine=values[cycle%values.length];
   await page.setViewportSize({width:viewport,height:920});
   await page.evaluate(({engine,cycle,fonts})=>{
    changeSelectorSettings({searchEngine:engine,addressToolsExpanded:cycle%5!==0,appearance:{font:fonts[Math.floor(cycle/6)%fonts.length],theme:['purple','midnight','light'][Math.floor(cycle/5)%3],animationSpeed:Math.floor(cycle/7)%2?90:0}});
    document.querySelector('#progress').hidden=cycle%5<2;
   },{engine,cycle,fonts});
   // Exercise open/close transitions and font/selection updates while a menu is open.
   const combo=page.getByRole('combobox',{name:'Search engine',exact:true});await combo.click();await page.keyboard.press('Escape');
   if(cycle%7===0){await page.locator('#new-tab').click();if(await tabs.count()>1)await tabs.first().click();}
   if(cycle%6===0){
    await page.evaluate(()=>{const t=document.querySelector('.toolbar');t.hidden=true;changeSelectorSettings({searchEngine:'google'});});await frames();
    await page.evaluate(engine=>{document.querySelector('.toolbar').hidden=false;changeSelectorSettings({searchEngine:engine});},engine);
   }
   await frames();
   const d=await dimensions();assert(d.host.width>=40&&d.trigger.width>=40,JSON.stringify(d));assert(!d.overflow,JSON.stringify(d));
   assert(d.icon.width>=15&&d.arrow.width>=13,JSON.stringify(d));
   assert(Math.abs((d.icon.y+d.icon.height/2)-(d.arrow.y+d.arrow.height/2))<1,JSON.stringify(d));
   if(d.shown){assert.equal(d.nowrap,'nowrap');assert(d.label.height<=d.lineHeight+1,JSON.stringify(d));}
   assert(d.input.width>=(viewport<=460?24:70),JSON.stringify(d));
   assert(d.address.width>=150,JSON.stringify(d));assert(d.host.right<=d.address.x+1||d.host.bottom<=d.address.y+1,JSON.stringify(d));
   assert.equal(d.inlineWidth,'');assert.equal(d.text,custom.find(c=>c.value===engine)?.label||{bing:'Bing',google:'Google',duckduckgo:'DuckDuckGo',brave:'Brave'}[engine]);
   if(viewport>=1440&&d.shown)assert(d.label.width+1>=d.scrollWidth,JSON.stringify(d));
   result.checks++;result.cycles++;
  }
  // No observer/frame can overwrite a rapid batch of current selections.
  await page.setViewportSize({width:1440,height:920});
  await page.evaluate(values=>{for(let i=0;i<200;i++)changeSelectorSettings({searchEngine:values[i%values.length]});changeSelectorSettings({searchEngine:'bing',addressToolsExpanded:false,appearance:{font:'sf',animationSpeed:0}});},values);await frames();
  const short=await dimensions();assert.equal(short.text,'Bing');
  await page.evaluate(()=>changeSelectorSettings({searchEngine:'custom-long'}));await frames();const long=await dimensions();
  assert(long.trigger.width>short.trigger.width+100);assert(long.label.width+1>=long.scrollWidth);
  result.shortWidth=short.trigger.width;result.longWidth=long.trigger.width;assert.deepEqual(errors,[]);
  await page.reload();await page.waitForFunction(()=>window.__VOID_APP_INITIALIZED__===true);await frames();assert.equal((await dimensions()).text,custom[1].label);
  result.persisted=true;console.log('PASS',JSON.stringify(result));
 }
 if(process.env.VOID_SELECTOR_REPORT)await writeFile(process.env.VOID_SELECTOR_REPORT,JSON.stringify(result,null,2)+'\n');
}finally{await browser.close();}

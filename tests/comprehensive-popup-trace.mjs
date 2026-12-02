import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
const [file,label]=process.argv.slice(2);
const out='test-results/comprehensive-performance-optimization';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:browserPath(),chromiumSandbox:true});
try{
 const ctx=await browser.newContext({viewport:{width:1200,height:800}});
 await ctx.routeWebSocket('**/*',ws=>ws.close());
 await ctx.addInitScript(()=>{if(window===top)localStorage.setItem('void-iii:settings','{"scrollingWarningDismissed":true}');});
 const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);
 await page.goto(pathToFileURL(file).href);
 await page.locator('#settings-button').click();
 await page.locator('[data-section=appearance]').click();
 const test=page.locator('#test-popup-blur');await test.scrollIntoViewIfNeeded();
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});await cdp.send('Profiler.enable');
 const events=[];
 cdp.on('Tracing.dataCollected',e=>events.push(...e.value));
 await cdp.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,cc,disabled-by-default-devtools.timeline.frame',transferMode:'ReportEvents'});
 await cdp.send('Profiler.start');
 for(let i=0;i<3;i++){await test.evaluate(b=>b.click());await page.waitForTimeout(350);await page.evaluate(()=>document.querySelector('dialog:modal').close());await page.waitForTimeout(350);}
 const {profile}=await cdp.send('Profiler.stop');
 const complete=new Promise(r=>cdp.once('Tracing.tracingComplete',r));
 await cdp.send('Tracing.end');await complete;
 const names=['Paint','RasterTask','UpdateLayoutTree','Layout','CompositeLayers','Commit','Layerize','DrawFrame','RunTask'];
 const totals=Object.fromEntries(names.map(name=>{const group=events.filter(x=>x.name===name);return [name,{count:group.length,threadMs:group.reduce((n,x)=>n+(x.dur||0),0)/1000}];}));
 const hitters=profile.nodes.filter(n=>n.hitCount).sort((a,b)=>b.hitCount-a.hitCount).slice(0,30).map(({callFrame,hitCount})=>({name:callFrame.functionName,column:callFrame.columnNumber,hits:hitCount}));
 const encode=await page.evaluate(()=>{
  const view=new Uint8Array(2*1024*1024+2).subarray(1,-1);
  const measure=fn=>{const ms=[];let answer;for(let i=0;i<7;i++){const start=performance.now();answer=fn();ms.push(performance.now()-start);}return {ms,chars:answer.length};};
  return {legacy:measure(()=>{let text='';for(let i=0;i<view.length;i+=32768)text+=String.fromCharCode(...view.subarray(i,i+32768));return btoa(text);}),native:view.toBase64?measure(()=>view.toBase64()):null};
 });
 await writeFile(out+'/'+label+'-trace.json',JSON.stringify({browser:browser.version(),totals,hitters,encode},null,2));
}finally{await browser.close();}

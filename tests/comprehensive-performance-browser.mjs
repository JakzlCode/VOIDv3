import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {cpus} from 'node:os';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const [file,label]=process.argv.slice(2);
const root='test-results/comprehensive-performance-optimization';
await mkdir(root,{recursive:true});
const browser=await chromium.launch({executablePath:browserPath(),chromiumSandbox:true});
const report={file,browser:browser.version(),cpu:cpus()[0].model,runs:[],starts:[]};
try{
 for(let trial=0;trial<3;trial++){
  const ctx=await browser.newContext({viewport:{width:1200,height:800}});
  await ctx.routeWebSocket('**/*',ws=>ws.close());
  await ctx.addInitScript(()=>{if(window===top)localStorage.setItem('void-iii:settings',JSON.stringify({scrollingWarningDismissed:true}));});
  const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  await page.goto(pathToFileURL(file).href);
  await page.locator('#settings-button').waitFor();
  await cdp.send('HeapProfiler.collectGarbage');
  const startup=await metrics();
  report.starts.push({...await page.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];return {dom:n.domContentLoadedEventEnd,load:n.loadEventEnd,paint:performance.getEntriesByName('first-contentful-paint')[0]?.startTime};}),heap:startup.JSHeapUsedSize,nodes:startup.Nodes,listeners:startup.JSEventListeners});
  await page.locator('#settings-button').click();
  await page.locator('[data-section=appearance]').click();
  const trigger=page.locator('#test-popup-blur');
  await trigger.scrollIntoViewIfNeeded();
  for(const rate of [1,2,4,6]){
   await cdp.send('Emulation.setCPUThrottlingRate',{rate});
   for(const blur of [4,0,1,20,...(rate===4?[ 'radius-experiment' ]:[])]){
    await page.evaluate(blur=>{
     const experiment=document.getElementById('benchmark-radius');experiment?.remove();
     const root=document.documentElement;
     root.dataset.popupBlur=blur?'on':'off';
     root.style.setProperty('--popup-blur',(typeof blur==='number'?blur:4)+'px');
     if(typeof blur==='string'){
      const s=document.createElement('style');s.id='benchmark-radius';
      s.textContent=':root[data-popup-blur=on] body::before{backdrop-filter:blur(0px);transition:backdrop-filter var(--panel-time) var(--ease), visibility 0s var(--panel-time);opacity:1}:root[data-popup-blur=on] body:has(>dialog[open]:not([data-motion-closing=true]))::before{backdrop-filter:blur(4px);transition-delay:0s}';
      document.head.append(s);
     }
    },blur);
    const before=await metrics();
    const sample=await trigger.evaluate(async button=>{
     const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve)),frames=[],latencies=[],long=[];
     const observer=new PerformanceObserver(list=>long.push(...list.getEntries().map(e=>e.duration)));observer.observe({type:'longtask'});
     for(const action of [()=>button.click(),()=>document.querySelector('dialog:modal').close()]){
      await raf();const start=performance.now();action();let prev=performance.now(),first=true;
      while(performance.now()-start<400){await raf();const now=performance.now();frames.push(now-prev);if(first){latencies.push(now-start);first=false;}prev=now;}
     }
     observer.disconnect();return {frames,latencies,long};
    });
    assert.equal(await page.locator('dialog[open]').count(),0);
    const after=await metrics(),ms=key=>1000*(after[key]-before[key]);
    report.runs.push({trial,rate,blur,...sample,taskMs:ms('TaskDuration'),layoutMs:ms('LayoutDuration'),styleMs:ms('RecalcStyleDuration'),scriptMs:ms('ScriptDuration')});
   }
  }
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
  await cdp.send('HeapProfiler.collectGarbage');const end=await metrics();
  Object.assign(report.starts.at(-1),{afterCyclesHeap:end.JSHeapUsedSize,afterCyclesNodes:end.Nodes});
  await ctx.close();
 }
}finally{await browser.close();await writeFile(root+'/'+label+'-ui.json',JSON.stringify(report)+'\n');}

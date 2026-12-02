import {VERSION} from '../version.js';
import {animateDialog} from '../motion.js';
import {icon} from '../icons.js';

const value=(number,unit='')=>Number.isFinite(number)?`${Math.round(number).toLocaleString()}${unit}`:'N/A';
const bytes=number=>!Number.isFinite(number)?'N/A':number>=1048576?`${(number/1048576).toFixed(1)} MB`:`${(number/1024).toFixed(1)} KB`;
function localStorageBytes(){
 try{return Object.keys(localStorage).reduce((sum,key)=>sum+(key.length+localStorage.getItem(key).length)*2,0);}
 catch{return null;}
}
const updateText=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
const interval=3000;

function metricGroups(engine,storage,{tabCount,queuedCommands,proxyInfo,startTime}){
 const memory=performance.memory,connection=navigator.connection;
 const seconds=Math.floor((performance.now()-startTime)/1000),page=engine.pagePerformance,timing=engine.transportTimings;
 return [
  ['Session',[
   ['Application version',VERSION],
   ['Uptime',`${Math.floor(seconds/3600)}h ${Math.floor(seconds/60)%60}m ${seconds%60}s`],
   ['Open tabs',String(tabCount())],['Live proxy frames',value(engine.liveFrames)],
  ]],
  ['Requests',[
   ['Active handlers',value(engine.activeRequests)],['Completed handlers',value(engine.completedRequests)],
   ['Queued HTTP handlers',value(engine.queuedRequests)],['Queued commands',String(queuedCommands())],
   ['Transport retries',value(timing?.retries)],['Coalesced resource requests',value(timing?.deduplicated)],
   ['Relay failovers',value(timing?.failovers)],['Resource request failures',value(timing?.resourceFailures)],
  ]],
  ['Network',[
   ['Proxy endpoint',engine.endpoint||'N/A'],['Runtime',proxyInfo().status],
   ['Initialization',value(timing?.initializationMs,' ms')],['WASM initialization',value(timing?.wasmMs,' ms')],
   ['Relay handshake',value(timing?.connectionMs,' ms')],['Connection type',connection?.effectiveType||'N/A'],
   ['HTTP test round trip',value(engine.lastRoundTrip,' ms')],
   ['Estimated downlink',Number.isFinite(connection?.downlink)?`${connection.downlink} Mbps`:'N/A'],
  ]],
  ['Storage',[
   ['Shell usage / quota',`${bytes(storage?.usage)} / ${bytes(storage?.quota)}`],
   ['Proxy usage / quota',`${bytes(engine.storage?.usage)} / ${bytes(engine.storage?.quota)}`],
   ['Shell local storage text',bytes(localStorageBytes())],[engine.cacheLabel||'Proxy Cache API entries',value(engine.cacheEntries)],
   ['Browser page cache','Unavailable'],
  ]],
  ['Active proxied document',[
   ['Page load',value(page?.loadTime,' ms')],['Document ready incl. proxy',value(page?.firstDocumentMs,' ms')],
   ['HTML / critical resource rewrite',value(page?.rewriteMs,' ms')],['JavaScript transform CPU',value(page?.jsMs,' ms')],
   ['Reused script transformations',value(engine.transformCacheHits)],['Response headers',value(page?.headersMs,' ms')],
   ['Response body',value(page?.bodyMs,' ms')],['Time to interactivity','Unavailable'],
   ['First contentful paint',value(page?.fcp,' ms')],['Resource timing entries',value(page?.resources)],['Destination',page?.url||'N/A'],
  ]],
  ['Host JavaScript heap',[['Used',bytes(memory?.usedJSHeapSize)],['Limit',bytes(memory?.jsHeapSizeLimit)]]],
 ];
}

export function openMetrics(options){
 const existing=document.querySelector('dialog.metrics-dialog[open]');
 if(existing)return existing.focus();
 const previous=document.activeElement,dialog=document.createElement('dialog');
 dialog.className='metrics-dialog';dialog.setAttribute('aria-label','Browser Metrics');
 dialog.innerHTML=`<h2>Browser Metrics</h2><p class="control-note">Values are sampled about every 3 seconds while this panel is visible.</p><div class="metrics-content" data-scroll-area aria-busy="true"><p data-metrics-loading role="status">Loading measurements…</p><div class="metrics-overview"></div><div class="metrics-grid"></div><p class="control-note" data-metrics-note></p></div><div class="dialog-actions"><button class="quiet-button" id="metrics-refresh">${icon('reload')}Refresh</button><button class="primary-button" id="metrics-close">Close</button></div>`;
 const content=dialog.querySelector('.metrics-content'),button=dialog.querySelector('#metrics-refresh');
 const overview=content.querySelector('.metrics-overview'),grid=content.querySelector('.metrics-grid');
 const note=content.querySelector('[data-metrics-note]');
 const lifecycle=new AbortController(),elements=[];
 let timer,busy=false;
 const visible=()=>dialog.open&&!dialog.hidden&&!document.hidden&&!lifecycle.signal.aborted;
 const clear=()=>{clearTimeout(timer);timer=null;};
 function paint(engine,estimate){
  const groups=metricGroups(engine,estimate,options);
  for(const [i,[title,rows]] of groups.entries()){
   if(!elements[i]){
    const section=document.createElement('section');section.className='metrics-group';
    const heading=document.createElement('h3');heading.textContent=title;
    const list=document.createElement('dl');section.append(heading,list);(i<2?overview:grid).append(section);
    elements[i]=rows.map(()=>{
     const item=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
     item.append(dt,dd);list.append(item);return [dt,dd];
    });
   }
   rows.forEach(([label,data],index)=>{
    const [dt,dd]=elements[i][index];updateText(dt,label);updateText(dd,String(data));
   });
  }
  const disclaimer=engine.measurementNote||'Request handlers count proxy processing until the response is handed to the browser, not streaming downloads. Page timings include proxy overhead.';
  updateText(note,disclaimer+' N/A means the API or measurement is unavailable.');
  content.querySelector('[data-metrics-loading]')?.remove();content.removeAttribute('aria-busy');
 }
 async function refresh(){
  clear();if(busy||!visible())return;
  busy=true;button.setAttribute('aria-disabled','true');
  try{
   const [engine,estimate]=await Promise.all([
    Promise.resolve().then(options.engineSnapshot).catch(()=>({})),
    Promise.resolve().then(()=>navigator.storage?.estimate?.()).catch(()=>null),
   ]);
   if(visible()){const top=content.scrollTop;paint(engine||{},estimate);content.scrollTop=top;}
  }finally{
   busy=false;button.removeAttribute('aria-disabled');
   if(visible())timer=setTimeout(refresh,interval);
  }
 }
 function stop(){clear();lifecycle.abort();observer.disconnect();}
 const observer=new MutationObserver(()=>{if(visible())void refresh();else clear();});
 observer.observe(dialog,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('visibilitychange',()=>{if(visible())void refresh();else clear();},{signal:lifecycle.signal});
 button.onclick=()=>void refresh();
 dialog.querySelector('#metrics-close').onclick=()=>dialog.close();
 dialog.addEventListener('void-dialog-close',stop,{once:true});
 dialog.addEventListener('close',()=>{stop();dialog.remove();if(previous?.isConnected)previous.focus();},{once:true});
 document.body.append(dialog);animateDialog(dialog);dialog.showModal();void refresh();
 return dialog;
}

import {VERSION} from '../version.js';
import {animateDialog} from '../motion.js';
import {escapeHtml} from '../utils.js';
import {redactDetails} from '../errors.js';
import {icon} from '../icons.js';
// Read the existing bounded engine diagnostics; this is a view, not another logger.
export function diagnosticEntries(snapshot={},info={}){
 const entries=[];
 const clean=value=>redactDetails(String(value??'').replace(/(?:https?|wss?):\/\/[^\s<>"']+/gi,url)).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
 const url=value=>{try{const u=new URL(value);return `${u.protocol}//${u.host}/[path redacted]`;}catch{return '';}};
 const add=(kind,entry)=>{const status=Number(entry.status)||0,level=kind==='application'?'error':kind==='response'?(status>=400?'error':'info'):kind==='script'?(status>=400||/http|mime|load|module|parse|runtime|error|resource/.test(entry.kind||'')?'error':'warning'):/error|fail|unavailable/i.test(entry.event||entry.failure||entry.type||entry.kind||entry.message||'')?'error':'info';const at=entry.at??entry.timestamp??entry.time;entries.push({kind,level,time:typeof at==='number'&&Number.isFinite(at)&&at>1e11&&at<=8640000000000000?new Date(at).toISOString():'',status,message:clean(entry.message||entry.event||entry.failure||entry.state||entry.type||entry.kind),detail:kind==='response'?clean(`${entry.kind||'script'} · HTTP ${status||'N/A'} · ${entry.mime||'No MIME type'}`):clean([entry.kind||entry.code,status?'HTTP '+status:'',entry.mime,entry.line?'line '+entry.line:''].filter(Boolean).join(' · ')),url:url(entry.url||entry.endpoint),count:Math.min(1000000,Math.max(1,Number(entry.count)||1))});};
 for(const entry of (snapshot.scriptDiagnostics||[]).slice(-30))add('script',entry);
 for(const entry of (snapshot.scriptResponses||[]).slice(-30))add('response',entry);
 for(const entry of (snapshot.reliability?.recent||[]).slice(-80))add('connection',entry);
 if(info.lastError)add('application',{message:info.lastError,kind:info.lastFailure?.kind||'error'});
 return entries;
}
export const logKey=entry=>JSON.stringify([entry.kind,entry.time,entry.status,entry.message,entry.detail,entry.url]);
export function logsMarkup(entries){return entries.length?`<ol class="log-entries">${entries.map(entry=>`<li data-level="${entry.level}"><div class="log-meta"><strong>${entry.level}</strong>${entry.time?`<time datetime="${entry.time}">${escapeHtml(new Date(entry.time).toLocaleTimeString())}</time>`:'<span>Time unavailable</span>'}</div><p>${escapeHtml(entry.message||entry.detail)}${entry.count>1?` · ${entry.count} events`:''}</p>${entry.message&&entry.detail?`<small>${escapeHtml(entry.detail)}</small>`:''}${entry.url?`<code>${escapeHtml(entry.url)}</code>`:''}</li>`).join('')}</ol>`:'<p class="logs-empty">No recent log entries.</p>';}
import {historyLog as log,developer,levels,report,reportBlob,summary,record} from '../diagnostics.js';
import {settings,updateSettings,subscribeSettings} from '../settings.js';
import {reducedMotion} from '../motion.js';
import {LogIndex,logJumpDuration,logViewport} from '../log-list.js';
import {paintLogEntry,paintLogDetail} from '../log-entry.js';
import {Dropdown} from './dropdown.js';
import {bindDeveloperPopover} from './developer-popover.js';

const options = values => values.map(item => typeof item === 'string' ? {value:item,label:item} : item);
const rowHeight = 26;
const rowPadding = 4;
const previewLimit = 500;

let toggle;
export function openLogs(options){toggle?.(options)}
export function setupLogs(config){
 if(developer){
  const dev=document.createElement('button');
  dev.id='dev-mode';dev.type='button';dev.textContent='DEV';
  bindDeveloperPopover(dev);
  document.querySelector('#request-activity').after(dev);
 }

 // Retention and the developer badge work before the first panel open.
 const retention=()=>log.resize(settings.logLimit);
 retention();
 subscribeSettings(retention);
 toggle=options=>{
  mountLogs(config);
  toggle(options);
 };
}
function mountLogs({toast,current,relay}){
 const root=document.createElement('aside');
 root.id='diagnostics';
 root.setAttribute('aria-label','Logs');
 root.setAttribute('aria-hidden','true');
 root.inert=true;
 root.innerHTML=`<button id="grip" aria-label="Resize Logs with arrow keys"></button>
 <div class="log-tools"><strong>Logs</strong><output></output><button id="copy-log">Copy</button><button id="export-log">Export</button><button id="clear-log">Clear</button><button id="close-log" aria-label="Close Logs">${icon('close')}</button></div>
 <input type="search" placeholder="Search logs" aria-label="Search logs">
 <div id="severity" role="group" aria-label="Log severity">${['All',...levels].map(value=>`<button type="button" data-severity="${value==='All'?'':value}" aria-pressed="${value==='All'}">${value}</button>`).join('')}</div>
 <div class="log-tools log-filter-options"><div data-log-scope></div><div data-log-transport></div><button id="inspect" ${developer?'':'hidden'}>Inspect transport</button></div>
 <div id="events" tabindex="0" aria-label="Log entries" data-scroll-area><div id="log-space"></div></div>
 <button id="jump" hidden></button><section id="inspection" hidden></section>`;
 document.body.append(root);
 const $=selector=>root.querySelector(selector);
 const list=$('#events'),space=$('#log-space'),detail=$('#inspection'),jump=$('#jump'),search=$('input'),count=$('output');
 const button=document.querySelector('#logs-button'),page=document.documentElement;
 button.setAttribute('aria-controls',root.id);
 const severityButtons=[...root.querySelectorAll('[data-severity]')];
 const scope=new Dropdown($('[data-log-scope]'),{label:'Log scope',value:'',
  options:options([{value:'',label:'All tabs'},{value:'Tab',label:'Current tab'},{value:'Site',label:'Current site'},'Application','Website','Network','Renderer','Transport','Socket','Navigation',...(developer?['Requests']:[])]),
  onChange:value=>{scope.setValue(value);reset()}
 });
 const protocol=new Dropdown($('[data-log-transport]'),{label:'Transport',value:'',
  options:options([{value:'',label:'All transports'},{value:'wisp',label:'Wisp'},{value:'bare-v3',label:'Bare v3'},{value:'hybrid',label:'Hybrid'}]),
  onChange:value=>{protocol.setValue(value);reset()}
 });
 const index=new LogIndex(log);
 const buttons=new Map();
 let open=false, level='', frame=0, dirty=true, follow=settings.logFollow, width=settings.logWidth;
 let lastSeen=0, previousTab, priorFollow=follow, jumpMotion=null, pendingFocus=null, viewport;
 function schedule(refresh=true){
  dirty ||= refresh;
  if(open&&!frame)frame=requestAnimationFrame(draw);
 }
 function setWidth(value){
  width=value;
  const pixels=value+'px';
  if(page.style.getPropertyValue('--log-width')!==pixels)page.style.setProperty('--log-width',pixels);
 }
 function configure(){
  if(!page.classList.contains('log-resizing'))setWidth(settings.logWidth);
  if(priorFollow!==settings.logFollow)follow=priorFollow=settings.logFollow;
  schedule(false);
 }
 subscribeSettings(configure);
 configure();
 log.changed=()=>schedule();

 function filter(){
  const active=current();
  let origin;
  try{origin=new URL(active.url).origin}catch{}
  if(previousTab!==active.id){detail.hidden=true;previousTab=active.id}
  index.update({tab:active.id,origin,q:search.value.trim(),scope:scope.value,transport:protocol.value,level});
  const total=index.size+'/'+log.size+(log.dropped?' · '+log.dropped+' lost':'');
  if(count.textContent!==total)count.textContent=total;
  dirty=false;
 }
 function draw(now){
  frame=0;
  if(!open)return;
  if(dirty)filter();
  const clientHeight=list.clientHeight;
  viewport=logViewport(index.size,rowHeight,clientHeight,rowPadding);
  const extent=viewport.height+'px';
  if(space.style.height!==extent)space.style.height=extent;
  if(jumpMotion){
   const progress=reducedMotion()?1:Math.min(1,(now-jumpMotion.start)/Math.max(1,jumpMotion.duration));
   const blend=1-Math.pow(1-Math.max(0,progress),3);
   list.scrollTop=jumpMotion.from*(1-blend)+viewport.bottom*blend;
   if(progress===1){
    releaseJump();
    follow=settings.logFollow;
    lastSeen=log.seq;
   }
  }else if(follow){
   list.scrollTop=viewport.bottom;
   lastSeen=log.seq;
  }
  if(pendingFocus){
   const i=index.firstAfter(pendingFocus)-1;
   const logical=viewport.toLogical(list.scrollTop);
   const top=i*rowHeight+rowPadding;
   if(top<logical||top+rowHeight>logical+clientHeight){
    list.scrollTop=viewport.toPhysical(top<logical?top:top+rowHeight-clientHeight);
   }
  }

  const scrollTop=Math.max(0,Math.min(viewport.bottom,list.scrollTop));
  const logical=viewport.toLogical(scrollTop);
  const start=Math.max(0,Math.floor((logical-rowPadding)/rowHeight)-4);
  const end=Math.min(index.size,Math.ceil((logical+clientHeight)/rowHeight)+5);
  const keep=new Set();
  let before=space.firstElementChild;
  for(let i=start;i<end;i++){
   const row=index.at(i);
   keep.add(row.id);
   let item=buttons.get(row.id);
   if(!item){
    const node=document.createElement('button');
    node.type='button';
    node.dataset.event=row.id;
    node.dataset.level=row.level;
    item={node,count:0};
    buttons.set(row.id,item);
   }
   const {node}=item;
   if(before!==node){
    // Insert only new rows. Already mounted rows are in chronological order.
    while(before&&Number(before.dataset.event)<row.id)before=before.nextElementSibling;
    if(before!==node)space.insertBefore(node,before);
   }
   before=node.nextElementSibling;
   const top=(i*rowHeight+rowPadding+scrollTop-logical)+'px';
   if(node.style.top!==top)node.style.top=top;
   if(item.count!==row.count){paintLogEntry(node,row);item.count=row.count}
  }
  if(pendingFocus){buttons.get(pendingFocus)?.node.focus({preventScroll:true});pendingFocus=null}
  for(const [id,{node}] of buttons)if(!keep.has(id)){
   if(document.activeElement===node)list.focus({preventScroll:true});
   node.remove();buttons.delete(id);
  }

  jump.hidden=!!jumpMotion||follow||!index.size||viewport.bottom-scrollTop<2;
  if(!jump.hidden){
   const newer=index.size-index.firstAfter(lastSeen);
   const label='Jump to Latest'+(newer?' · '+newer+' new':'');
   if(jump.textContent!==label)jump.textContent=label;
  }
  if(jumpMotion)schedule(false);
 }
 function releaseJump(){
  jumpMotion?.input.abort();
  jumpMotion=null;
 }
 function interrupt(){
  if(!jumpMotion)return;
  releaseJump();
  follow=false;
  schedule(false);
 }
 list.onscroll=()=>{
  if(!jumpMotion)follow=settings.logFollow&&(!viewport||viewport.bottom-list.scrollTop<2);
  schedule(false);
 };
 function interruptOnInput(event){
  if(!jumpMotion)return;
  if(event.type==='keydown'&&!['ArrowDown','ArrowUp','Home','End','PageUp','PageDown',' '].includes(event.key))return;
  const target=event.target;
  if(list.contains(target)||target.closest?.('[data-scroll-owner="events"]'))interrupt();
 }
 jump.onclick=()=>{
  releaseJump();
  list.focus({preventScroll:true});
  const from=list.scrollTop;
  const scale=reducedMotion()?0:Number(getComputedStyle(page).getPropertyValue('--speed'))||1;
  const input=new AbortController();
  jumpMotion={from,start:performance.now(),duration:logJumpDuration(Math.max(0,(viewport?.bottom||0)-from),scale),input};
  for(const type of ['wheel','pointerdown','touchstart','keydown']){
   document.addEventListener(type,interruptOnInput,{capture:true,passive:true,signal:input.signal});
  }
  follow=false;
  schedule(false);
 };
 new ResizeObserver(()=>schedule(false)).observe(list);

 function reset(){
  interrupt();
  follow=settings.logFollow;
  lastSeen=log.seq;
  if(!follow)list.scrollTop=0;
  detail.hidden=true;
  schedule();
 }
 search.oninput=reset;
 $('#severity').onclick=event=>{
  const selected=event.target.closest('[data-severity]');
  if(!selected)return;
  level=selected.dataset.severity;
  for(const filterButton of severityButtons)filterButton.setAttribute('aria-pressed',String(filterButton===selected));
  reset();
 };
 function rowFromEvent(event){
  const row=event.target.closest('[data-event]');
  return row&&log.byId(Number(row.dataset.event));
 }
 space.onclick=event=>{
  const row=rowFromEvent(event),selection=getSelection();
  if(row&&(selection.isCollapsed||!space.contains(selection.anchorNode)))inspect(row);
 };
 space.oncontextmenu=event=>{
  const row=rowFromEvent(event);
  if(row){event.preventDefault();inspect(row)}
 };
 space.onkeydown=event=>{
  if(!['ArrowUp','ArrowDown'].includes(event.key))return;
  const row=rowFromEvent(event);
  if(!row)return;
  event.preventDefault();
  const next=index.at(index.firstAfter(row.id)-1+(event.key==='ArrowUp'?-1:1));
  if(next){pendingFocus=next.id;follow=false;schedule(false)}
 };

 async function copy(text){
  try{await navigator.clipboard.writeText(text);toast('Copied')}
  catch{toast('Clipboard unavailable. Select the preview text to copy.')}
 }
 function action(parent,title,fn){
  const control=document.createElement('button');
  control.type='button';
  control.textContent=title;
  control.className='quiet-button';
  control.onclick=fn;
  parent.append(control);
  return control;
 }
 function panel(value){
  detail.hidden=false;
  const bar=document.createElement('div'),pre=document.createElement('pre');
  bar.className='log-tools';
  pre.tabIndex=0;
  pre.dataset.scrollArea='';
  pre.setAttribute('aria-label','Diagnostic details');
  paintLogDetail(pre,JSON.stringify(value,null,2));
  detail.replaceChildren(bar);
  if(value.timing){
   const timing=document.createElement('dl');
   timing.className='log-timing';
   const fields={
    queueMs:'Scheduler wait',executionMs:'Execution',headersMs:'Response headers',
    firstByteMs:'First body byte',totalMs:'Total elapsed',retries:'Retries scheduled',retryWaitMs:'Retry delay',
    streamOpenMs:'Stream opened',streamMs:'Stream lifetime'
   };
   for(const [key,label] of Object.entries(fields)){
    if(key.startsWith('stream')&&value.timing.streamOpenMs===null)continue;
    if(key==='retryWaitMs'&&!value.timing.retries)continue;
    const term=document.createElement('dt'),measurement=document.createElement('dd');
    term.textContent=label;
    measurement.textContent=key==='retries'?String(value.timing.retries):value.timing[key]===null?'Unavailable':value.timing[key]+' ms';
    timing.append(term,measurement);
   }
   detail.append(timing);
  }
  detail.append(pre);
  action(bar,'Close',()=>{detail.hidden=true;list.focus({preventScroll:true})});
  return bar;
 }
 function inspect(row){
  const bar=panel(row);
  action(bar,'Copy entry',()=>copy(report([row])));
  if(row.level==='Err'){
   action(bar,'Copy Error',()=>copy(row.message));
   if(developer)action(bar,'Copy Error Summary',()=>copy(summary(row,settings.transport.mode,settings.relays.mode)));
  }
 }
 $('#inspect').onclick=()=>{
  const diagnostics=relay()||{};
  panel({mode:settings.transport.mode,connection:settings.relays.mode,state:diagnostics.state,
   capabilities:diagnostics.capabilities,active:diagnostics.activeRequests,pending:diagnostics.pendingRequests,
   limit:diagnostics.effective,heap:performance.memory?.usedJSHeapSize,used:log.size,capacity:log.limit,
   servers:diagnostics.pool?.map(({id,state,limit,active,cooldownUntil,latencyMs,websocket})=>({id,state,limit,active,cooldownUntil,latencyMs,websocket}))});
 };
 function preview(download){
  if(dirty)filter();
  const dialog=document.createElement('dialog');
  dialog.id='log-export';
  dialog.className='modal';
  dialog.setAttribute('aria-labelledby','log-export-title');
  dialog.innerHTML='<h2 id="log-export-title">Review diagnostics</h2><p>Includes redacted messages, site origins and request metadata. Check for personal information before sharing.</p><div class="log-export-options"><div data-report-entries></div><div data-report-format></div></div><p class="control-note" data-preview-note hidden></p><textarea readonly aria-label="Report preview"></textarea><div class="dialog-actions"></div>';
  const area=dialog.querySelector('textarea'),footer=dialog.querySelector('.dialog-actions'),note=dialog.querySelector('[data-preview-note]');
  let entries,evicted;
  const controller=new AbortController();
  const which=new Dropdown(dialog.querySelector('[data-report-entries]'),{label:'Entries',value:'All retained',options:options(['All retained','Filtered']),
   onChange:value=>{which.setValue(value);refresh(true)}
  });
  const format=new Dropdown(dialog.querySelector('[data-report-format]'),{label:'Format',value:'TXT',options:options(['TXT','JSON']),
   onChange:value=>{format.setValue(value);refresh(false)}
  });
  function refresh(reload){
   if(reload){
    if(dirty)filter();
    evicted=log.dropped;
    entries=Array.from(which.value==='Filtered'?index.entries():log.entries());
   }
   note.hidden=entries.length<=previewLimit;
   if(!note.hidden)note.textContent=`Previewing ${previewLimit} of ${entries.length.toLocaleString()} entries. The report includes the full selection.`;
   area.value=(note.hidden?'':'Preview only · Use the report button for the full selection.\n')+report(entries.slice(0,previewLimit),format.value==='JSON');
  }
  refresh(true);
  action(footer,'Cancel',()=>dialog.close());
  const save=action(footer,download?'Save report':'Copy report',async()=>{
   const json=format.value==='JSON';
   save.disabled=true;
   try{
    const blob=await reportBlob(entries,json,evicted,controller.signal);
    if(!dialog.open)return;
    if(download){
     const link=document.createElement('a');
     link.download='VOID-III-logs.'+(json?'json':'txt');
     link.href=URL.createObjectURL(blob);link.click();
     setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }else{
     await navigator.clipboard.writeText(await blob.text());toast('Copied');
    }
    dialog.close();
   }catch{
    if(dialog.open)toast(download?'Export failed. Please retry.':'Clipboard unavailable. Use Export to save the full report.');
   }finally{save.disabled=false}
  });
  dialog.addEventListener('close',()=>controller.abort(),{once:true});
  dialog.addEventListener('close',()=>{which.destroy();format.destroy();dialog.remove()},{once:true});
  document.body.append(dialog);
  animateDialog(dialog);
  dialog.showModal();
 }
 $('#copy-log').onclick=()=>preview(false);
 $('#export-log').onclick=()=>preview(true);
 $('#clear-log').onclick=()=>{
  log.clear();index.clear();buttons.clear();space.replaceChildren();detail.replaceChildren();reset();
 };
 const grip=$('#grip');
 grip.onpointerdown=event=>{
  if(event.button===0){page.classList.add('log-resizing');grip.setPointerCapture(event.pointerId)}
 };
 grip.onpointermove=event=>{
  if(grip.hasPointerCapture(event.pointerId))setWidth(Math.round(Math.max(310,Math.min(960,innerWidth-event.clientX))));
 };
 grip.onlostpointercapture=()=>{
  page.classList.remove('log-resizing');
  updateSettings({logWidth:width});
 };
 grip.onkeydown=event=>{
  if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();
  updateSettings({logWidth:width+(event.key==='ArrowLeft'?20:-20)});
 };
 function retire(){
  if(open)return;
  space.replaceChildren();buttons.clear();detail.replaceChildren();detail.hidden=true;
  space.style.height='0px';
 }
 function finishSlide(event){
  if(event.target===page&&event.propertyName==='--logs-progress'&&(event.type==='transitionend'||reducedMotion()))retire();
 }
 page.addEventListener('transitionend',finishSlide);
 page.addEventListener('transitioncancel',finishSlide);
 toggle=({error=false}={})=>{
  open=!open||error;
  page.classList.toggle('logs-open',open);
  button.setAttribute('aria-expanded',String(open));
  root.inert=!open;
  root.setAttribute('aria-hidden',String(!open));
  if(open){
   search.focus({preventScroll:true});
   schedule();
  }else{
   scope.close(false);protocol.close(false);
   button.focus({preventScroll:true});
   interrupt();cancelAnimationFrame(frame);frame=0;index.clear();pendingFocus=null;
   if(reducedMotion())retire();
  }
  if(error){
   search.value=level='';
   scope.setValue('Tab');protocol.setValue('');
   for(const control of severityButtons)control.setAttribute('aria-pressed',String(control.dataset.severity===''));
   filter();
   for(let i=index.size-1;i>=0;i--){
    const row=index.at(i);
    if(row.level==='Err'){follow=false;pendingFocus=row.id;inspect(row);break}
   }
   schedule(false);
  }
 };
 $('#close-log').onclick=()=>toggle();
 root.onkeydown=event=>{
  if(event.key!=='Escape')return;
  event.stopPropagation();
  if(!detail.hidden){detail.hidden=true;list.focus({preventScroll:true})}
  else toggle();
 };
 record('Info','Application','VOID III v'+VERSION+' initialized');
}

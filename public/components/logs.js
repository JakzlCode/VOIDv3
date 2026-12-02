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
export function openLogs({engineSnapshot,proxyInfo=()=>({}),toast=()=>{}}){
 const previous=document.activeElement,dialog=document.createElement('dialog');dialog.className='logs-dialog';dialog.setAttribute('aria-label','Logs');
 dialog.innerHTML=`<h2>Logs</h2><div class="logs-content" data-scroll-area aria-live="polite">Reading diagnostics…</div><p class="control-note">Recent engine diagnostics only. Website addresses are redacted. Clear Logs clears this view.</p><div class="dialog-actions"><button class="quiet-button" data-logs-refresh>${icon('reload')}Refresh</button><button class="quiet-button" data-logs-copy>${icon('copy')}Copy</button><button class="quiet-button" data-logs-clear>Clear Logs</button><button class="primary-button" data-logs-close>Close</button></div>`;
 const $=selector=>dialog.querySelector(selector);let generation=0,current=[];const hidden=new Set();
 const render=()=>{$('.logs-content').innerHTML=logsMarkup(current);$('[data-logs-copy]').disabled=!current.length;$('[data-logs-clear]').disabled=!current.length;};
 async function refresh(){const token=++generation;$('[data-logs-refresh]').disabled=true;try{const snapshot=await engineSnapshot();if(!dialog.isConnected||token!==generation)return;current=diagnosticEntries(snapshot,proxyInfo()).filter(entry=>!hidden.has(logKey(entry)));render();}catch{if(dialog.isConnected&&token===generation){$('.logs-content').textContent='Diagnostics are unavailable. Try refreshing after the proxy connects.';}}finally{if(dialog.isConnected&&token===generation)$('[data-logs-refresh]').disabled=false;}}
 $('[data-logs-clear]').onclick=()=>{for(const entry of current)hidden.add(logKey(entry));while(hidden.size>512)hidden.delete(hidden.values().next().value);current=[];render();};
 $('[data-logs-copy]').onclick=async()=>{try{await navigator.clipboard.writeText('VOID III v'+VERSION+'\n'+current.map(entry=>[entry.time||'Time unavailable',entry.level,entry.message,entry.detail,entry.url,entry.count>1?`×${entry.count}`:''].filter(Boolean).join(' · ')).join('\n'));toast('Logs copied.');}catch{toast('Clipboard access is unavailable.');}};
 $('[data-logs-refresh]').onclick=refresh;$('[data-logs-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{generation++;hidden.clear();dialog.remove();if(previous?.isConnected)previous.focus();},{once:true});document.body.append(dialog);animateDialog(dialog);dialog.showModal();void refresh();return dialog;
}

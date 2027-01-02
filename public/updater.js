import {VERSION,BUILD_REVISION,STABLE_BUILD} from './version.js';
import {releaseKeys} from './update-trust.js';
import {origins,readOfficial,verifyManifest,verifyArtifact,applicable,replaceFile,bytes,digest} from './update-protocol.js';
import {backup,recovery,restore,seal,unseal,snapshot} from './update-recovery.js';
import {settings,subscribeSettings} from './settings.js';
import {storage} from './persistence.js';
import {animateDialog} from './motion.js';
import {showModal} from './components/modal.js';
import {openChangelog} from './components/changelog.js';
import {escapeHtml as esc} from './utils.js';

const installed={version:VERSION,revision:BUILD_REVISION};
const identity=r=>r.version+'@'+r.sequence;
const key='updates:v1',configured=STABLE_BUILD&&Object.keys(releaseKeys).length>0;
const saved=()=>storage.read(key,{})||{};
const save=patch=>storage.write(key,{...saved(),...patch});
const direct=()=>location.protocol==='file:'&&typeof window.showOpenFilePicker==='function'&&window.isSecureContext;
let status=configured?'Not checked':'Updates disabled for this build',available,operation,dialog,toast;
const stamp=t=>Number.isFinite(t)?new Date(t).toLocaleString():'Never';
function paint(message=status){
 status=message;
 const panel=document.querySelector('#software-updates'),button=document.querySelector('#update-reminder');
 const quick=document.querySelector('[data-quick-updates]');
 if(quick){
  quick.querySelector('[data-check]').disabled=!!operation;
  quick.querySelector('[data-review]').hidden=!available;
  quick.querySelector('output').textContent=status;
 }
 if(panel){
  panel.querySelector('[data-update-status]').textContent=status;
  const state=saved();
  panel.querySelector('[data-last-check]').textContent=stamp(state.checked)+(state.attempt>(state.checked||0)?' · Attempted '+stamp(state.attempt):'');
  panel.querySelector('[data-check]').disabled=!!operation;
  panel.querySelector('[data-review]').hidden=!available;
 }
 if(button){
  button.hidden=!available;
  const label=available?'Update available · v'+available.version:'';
  button.lastElementChild.textContent=label;button.setAttribute('aria-label',label);button.dataset.tooltip=label;
 }
}
export function updateMarkup(row,toggle){
 return '<section class="settings-group" id="software-updates"><h2>Software Updates</h2>'+
 row('Automatically check for updates',toggle('autoUpdates','Automatically check for updates'),'Only checks release metadata. Installation always requires your approval.')+
 '<dl class="proxy-info"><div><dt>Installed version</dt><dd>v'+VERSION+'</dd></div><div><dt>Status</dt><dd role="status" data-update-status></dd></div><div><dt>Last checked</dt><dd data-last-check></dd></div></dl>'+
 '<div class="relay-actions"><button class="quiet-button" data-check>Check for Updates</button><button class="quiet-button" data-review hidden>Review update</button><button class="quiet-button" data-history>Changelog</button></div>'+
 '<details class="relay-diagnostics"><summary class="disclosure-heading"><span class="disclosure-label">Backup and recovery</span></summary><p class="control-note">Keep your encrypted backup private. It includes settings, custom fonts, saved tabs, bookmarks and private server configuration. Only restore your own files. Close other instances first.</p>'+
 '<div class="relay-actions"><button class="quiet-button" data-export-backup>Export encrypted backup</button><button class="quiet-button" data-import-backup>Import backup</button><input type="file" accept=".voidbackup" hidden data-recovery-file><button class="quiet-button" data-local>Restore pre-update settings</button><button class="quiet-button" data-undo>Undo restore</button><button class="quiet-button" data-previous>Save previous HTML</button></div></details></section>';
}
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
async function passphrase(importing){
 const answer=showModal({title:importing?'Unlock backup':'Encrypt backup',body:'<p>Use a unique passphrase of at least 12 characters. Lost passphrases cannot be recovered.</p><label class="url-setting">Passphrase<input id="backup-pass" type="password" minlength="12" required autocomplete="off"></label>',confirm:importing?'Unlock':'Export'});
 const field=document.getElementById('backup-pass');
 const ok=await answer,value=field.value;field.value='';return ok?value:null;
}
async function exportBackup(){
 const password=await passphrase(false);if(!password)return;
 let copy;
 try{copy=await snapshot();}catch{
  if(!await showModal({title:'Font storage unavailable',body:'<p>Export settings, saved tabs and bookmarks without font files?</p>',confirm:'Export without fonts'}))return;
  copy=await snapshot(true);
 }
 download(await seal(copy,password),'VOID-III-'+VERSION+'.voidbackup');
}
async function recover(value){
 if(await showModal({title:'Restore settings and reload?',body:'<p>Replace preferences, bookmarks and saved tabs from '+esc(stamp(value.time))+'. This may change trusted servers. Imported fonts will merge. Close other VOID III instances first.</p>',confirm:'Restore'})){
  await restore(value);location.reload();
 }
}
function guarded(fn){return async()=>{try{await fn();}catch(error){toast?.(error.message||'Recovery failed.');}};}
export function bindQuickUpdates(root){
 root.querySelector('[data-check]').onclick=()=>check(false);
 root.querySelector('[data-review]').onclick=()=>review();
 paint();
}
export function bindUpdates(root){
 const el=s=>root.querySelector(s);
 el('[data-check]').onclick=()=>check(false);
 el('[data-review]').onclick=()=>review();
 el('[data-history]').onclick=e=>openChangelog(e.currentTarget);
 el('[data-export-backup]').onclick=guarded(exportBackup);
 const file=el('[data-recovery-file]');
 el('[data-import-backup]').onclick=()=>file.click();
 file.onchange=guarded(async()=>{
  const input=file.files[0];file.value='';if(!input)return;
  const password=await passphrase(true);if(password)await recover(await unseal(input,password));
 });
 el('[data-local]').onclick=guarded(async()=>recover(await recovery()));
 el('[data-undo]').onclick=guarded(async()=>recover(await recovery('before-restore')));
 el('[data-previous]').onclick=guarded(async()=>{
  const copy=await recovery();
  if(!copy.original||await digest(copy.original)!==copy.hash)throw Error('No intact previous HTML in this browser location.');
  download(new Blob([copy.original],{type:'text/html'}),'VOID-III-previous.html');
 });
 paint();
}
async function cached(){
 if(!configured)return null;
 try{return await verifyManifest(saved().manifest,releaseKeys);}catch{return null;}
}
async function metadata(signal){
 if(!navigator.onLine)throw Error('Offline');
 if(!configured)throw Error('Updates disabled for this build');
 for(const origin of origins){
  let text;
  try{text=await readOfficial(origin+'/update.json',AbortSignal.any([signal,AbortSignal.timeout(6000)]));}
  catch{signal.throwIfAborted();continue;}
  try{
   const release=await verifyManifest(text,releaseKeys);
   const newer=applicable(release,installed,await cached());
   signal.throwIfAborted();if(newer||release.sequence===BUILD_REVISION&&release.version===VERSION)save({manifest:text,checked:Date.now()});
   else throw Error('Older or mismatched build');
   return newer?release:null;
  }catch{throw Error('Verification failed');}
 }
 throw Error(navigator.onLine?'Update service unavailable':'Offline');
}
async function check(automatic){
 if(operation||dialog||automatic&&!settings.autoUpdates)return;
 const job=operation={automatic,control:new AbortController()};save({attempt:Date.now()});paint('Checking…');
 let prompt=false;
 try{
  const release=await metadata(job.control.signal);
  if(job.control.signal.aborted)return;
  available=release;prompt=release&&(!automatic||saved().deferred!==identity(release));
  paint(release?'Update available':'Up to date');
 }catch(e){paint(job.control.signal.aborted?'Cancelled':e.message);}
 finally{operation=null;paint();}
 if(prompt)review();
}
export function startUpdates(notify){
 toast=notify;
 document.querySelector('#update-reminder').onclick=()=>review();
 subscribeSettings(()=>{if(!settings.autoUpdates&&operation?.automatic)operation.control.abort();});
 setTimeout(async()=>{
  if(!configured||operation||dialog)return;
  const previous=await cached();
  if(operation||dialog)return;
  if(previous&&applicable(previous,installed)){available=previous;paint('Update available');}
  const elapsed=Date.now()-saved().attempt;
  if(configured&&settings.autoUpdates&&!(elapsed>=0&&elapsed<6*3600000))void check(true);
  else if(settings.autoUpdates&&available&&saved().deferred!==identity(available))review();
 },1200);
}
function review(){
 if(!available||dialog||operation)return;
 if(document.querySelector('dialog[open]')){
  document.querySelector('dialog[open]').addEventListener('close',()=>{if(settings.autoUpdates&&available&&saved().deferred!==identity(available))review();},{once:true});return;
 }
 const release=available,previous=document.activeElement,d=dialog=document.createElement('dialog');
 d.className='modal update-dialog';d.setAttribute('aria-labelledby','release-title');
 d.innerHTML='<div><h2 id="release-title">Update available · v'+esc(release.version)+'</h2><div class="modal-body" data-scroll-area tabindex="0" aria-label="Release information"><p>Installed v'+VERSION+' · '+esc(release.published.slice(0,10))+' · '+(release.size/1048576).toFixed(2)+' MiB</p><p class="control-note">Release signature verified</p><ul></ul><progress hidden></progress><p role="status"></p></div><div class="dialog-actions"></div></div>';
 const el=s=>d.querySelector(s),list=el('ul'),progress=el('progress'),actions=el('.dialog-actions');
 for(const text of release.changes){const li=document.createElement('li');li.textContent=text;list.append(li);}
 const message=text=>{el('[role=status]').textContent=text;};
 const controls=(...pairs)=>{
  actions.replaceChildren();
  for(const [title,fn,primary] of pairs){
   const b=document.createElement('button');b.className=primary?'primary-button':'quiet-button';b.textContent=title;b.onclick=fn;actions.append(b);
  }
 };
 let payload,critical=false,complete=false;
 const close=()=>d.close('skip');
 const backupButton=['Export backup',guarded(exportBackup)];
 const ready=()=>{
  progress.hidden=true;list.hidden=true;
  controls(backupButton,['Cancel',close],['Download',fallback,!direct()],...(direct()?[['Replace file',install,true]]:[]));
 };
 const initial=()=>{
  progress.hidden=true;list.hidden=false;
  [...list.children].forEach((item,i)=>item.hidden=i>1);
  controls(['Changelog',e=>openChangelog(e.currentTarget,release)],['Skip',close],['Update',prepare,true]);
 };
 async function prepare(){
  if(operation)return;
  const control=new AbortController(),signal=control.signal;
  operation={control};list.hidden=true;controls(['Cancel',()=>control.abort()]);
  message('Preparing · Rechecking the signed release…');
  try{
   const fresh=await metadata(signal);
   if(JSON.stringify(fresh)!==JSON.stringify(release)){available=fresh;throw Error('Release changed. Close and check again.');}
   signal.throwIfAborted();message('Downloading…');progress.hidden=false;progress.max=release.size;progress.value=0;
   const data=await readOfficial(release.url,AbortSignal.any([signal,AbortSignal.timeout(120000)]),release.size,n=>{
    progress.value=n;message('Downloading · '+n.toLocaleString()+' / '+release.size.toLocaleString()+' bytes');
   });
   message('Verifying…');
   await verifyArtifact(data,release,installed);signal.throwIfAborted();
   if(!d.open||dialog!==d||d.inert)return;
   payload=data;paint('Download verified');ready();
   message('Verified. Export a backup before changing paths. '+(direct()?'Replace file requires selecting the original HTML. Save your work first.':'Use Download and keep the old file until the new one works.'));
  }catch(e){
   if(dialog===d){initial();paint(signal.aborted?'Cancelled':'Update failed');message(signal.aborted?'Cancelled':e.message.startsWith('Release changed')?e.message:'Failed · Download or verification failed. Your file is unchanged.');}
  }finally{operation=null;paint();}
 }
 async function fallback(){
  if(!payload||operation)return;
  operation={};critical=true;controls();message('Creating backup…');
  try{
   await backup(bytes(globalThis.__VOID_DOCUMENT__));
   download(new Blob([payload],{type:'text/html'}),'VOID-III-'+release.version+'.html');
   payload=null;paint('Download requested');message('Download requested. Installation is still manual. Keep the previous HTML, then replace it at the same path. Import your encrypted backup if storage differs.');
   controls(['Close',close]);
  }catch{
   message('Local backup unavailable. Export an encrypted backup first. Keep the original HTML until you have confirmed the download works.');
   controls(backupButton,['Cancel',close],['Download copy',()=>{
    download(new Blob([payload],{type:'text/html'}),'VOID-III-'+release.version+'.html');
    payload=null;message('Download requested. Replace manually only after backing up.');controls(['Close',close]);
   },true]);
  }
  finally{critical=false;operation=null;paint();}
 }
 async function install(){
  if(!payload||operation)return;
  operation={};controls();message('Waiting for file permission…');
  try{
   const [handle]=await window.showOpenFilePicker({multiple:false,types:[{description:'Current VOID III application',accept:{'text/html':['.html']}}]});
   if(!d.open||dialog!==d||d.inert)return;
   if(await handle.requestPermission({mode:'readwrite'})!=='granted')throw Error('Permission denied.');
   if(!d.open||dialog!==d||d.inert)return;
   critical=true;
   applicable(release,installed,await cached());
   await replaceFile(handle,bytes(globalThis.__VOID_DOCUMENT__),payload,release,installed,backup,message);
   payload=null;complete=true;save({installed:identity(release)});available=null;paint('Complete');
   message('Complete · Selected file verified. Reload if you selected this file, or open the updated copy.');
   controls(['Close',close],['Reload',()=>location.reload(),true]);
  }catch(e){
   ready();message(e.name==='AbortError'?'Cancelled':e.name==='NotAllowedError'?'Permission denied. Use Download.':'Failed · Check file identity, permission and free space. If needed, use Backup and recovery → Save previous HTML.');
  }finally{critical=false;operation=null;paint();}
 }
 initial();message(direct()?'After verification, select your current HTML to replace it or download a copy.':'This browser will offer a verified download. Keep your original file and export a backup.');
 document.body.append(d);animateDialog(d);
 const dismiss=d.close.bind(d);d.close=value=>{if(!critical)dismiss(value);};
 d.addEventListener('void-dialog-close',()=>{operation?.control?.abort();if(!complete)save({deferred:identity(release)});});
 d.onclose=()=>{payload=null;dialog=null;d.remove();paint();if(previous?.isConnected)previous.focus({preventScroll:true});};
 d.showModal();
}

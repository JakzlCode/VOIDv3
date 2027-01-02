import {compare} from '../update-protocol.js';
import {VERSION,BUILD_REVISION} from '../version.js';
import {changelogHistory,changelogVersionLabel,upcomingRelease} from '../changelog-history.js';
import {settings} from '../settings.js';
import {logoPath} from '../branding.js';
import {escapeHtml} from '../utils.js';
import {icon} from '../icons.js';
import {animateDialog} from '../motion.js';
import {initializeScrolling} from '../scrolling.js';
import {registerPopupWindow} from './popovers.js';
import scrollbarStyles from './changelog-scroll-source.js';

const dateFormat=new Intl.DateTimeFormat('en',{dateStyle:'long',timeZone:'UTC'});
let popup,fallback;

export const changelogTrigger=()=>`<button type="button" class="icon-button version-info" aria-label="Open changelog" data-tooltip="VOID III v${VERSION} · Open changelog">${icon('info')}</button>`;

function historyMarkup(entries){
 return entries.map(entry=>{
  const {title,kind,version,date,changes,sources}=entry;
  const number=changelogHistory.length-changelogHistory.indexOf(entry);
  return `
   <article class="changelog-release">
    <h3>${escapeHtml(title)}</h3>
    <p class="changelog-meta"><strong>Entry ${number} · ${changelogVersionLabel(number)}</strong> · ${escapeHtml(kind)}${date?` · <time datetime="${escapeHtml(date)}">${dateFormat.format(new Date(date))}</time>`:''}</p>
    <ul>${changes.map(change=>`<li>${escapeHtml(change)}</li>`).join('')}</ul>
    <details class="changelog-sources"><summary>Project records</summary>
     ${version?`<p>Verified application version v${escapeHtml(version)}</p>`:''}
     <ul>${sources.map(source=>`<li><code>${escapeHtml(source)}</code></li>`).join('')}</ul>
    </details>
   </article>`;}).join('');
}
// Only use notes from the verified manifest. Keep every note plain text.
function updateRange(release){
 const groups=new Map();
 for(const item of [release,...release.history]){
  if(item.sequence<=BUILD_REVISION||compare(item.version,VERSION)<0)continue;
  if(!groups.has(item.version))groups.set(item.version,new Set());
  for(const note of item.changes)groups.get(item.version).add(note);
 }
 return '<section aria-label="Available changes"><h2>Available update: v'+escapeHtml(release.version)+'</h2>'+
  [...groups].map(([version,notes])=>'<article class="changelog-release"><h3>v'+escapeHtml(version)+(version===VERSION?' · New changes':'')+'</h3><ul>'+
   [...notes].map(note=>'<li>'+escapeHtml(note)+'</li>').join('')+'</ul></article>').join('')+
  '</section><section style="border-top:1px solid var(--border);padding-top:1em"><h2>Your installed version · v'+VERSION+'</h2>'+
  '<ul>'+upcomingRelease.changes.map(note=>'<li>'+escapeHtml(note)+'</li>').join('')+'</ul></section>';
}
export function changelogMarkup(release){
 return `<header class="changelog-hero"><img data-brand="main" src="${escapeHtml(logoPath())}" alt="" draggable="false" width="54" height="54">
  <div><p class="changelog-brand">VOID III</p><h1>Changelog</h1><p class="changelog-meta" data-current-version>Current version ${VERSION}</p></div></header>
  ${release?updateRange(release):''}
  <section aria-label="Installed history">
  ${historyMarkup(release?changelogHistory.slice(1):changelogHistory.slice(0,1))}
  </section>
  ${release?'':`<section aria-labelledby="version-history"><h2 id="version-history">Version history</h2>
  <p class="changelog-meta">Earlier entry labels show development order. Verified application versions appear under Project records.</p>
  ${historyMarkup(changelogHistory.slice(1))}</section>`}`;

}

// Only the window's layout is local to this component. Colors, radius and
// focus colors are copied from the live application, where they are resolved.
const viewerStyles=`
 *{box-sizing:border-box}
 html,body{height:100%;margin:0;overflow:hidden}
 body{background:var(--bg);color:var(--text);font:var(--font-size)/1.6 system-ui,sans-serif;padding:clamp(6px,2vw,16px)}
 .changelog-frame{height:100%;overflow:hidden;border:1px solid var(--border);border-radius:var(--menu-radius)}
 .changelog-frame:has(main:focus-visible){border-color:var(--accent-ink)}
 main{height:100%;overflow:auto;border-radius:inherit}
 .changelog-content{width:min(100%,660px);margin-inline:auto;padding:clamp(18px,5vw,38px);padding-inline-end:max(22px,clamp(18px,5vw,38px))}
 .changelog-hero{display:flex;align-items:center;gap:16px;margin-bottom:24px}
 .changelog-hero img{object-fit:contain;flex:none}
 h1,h2,h3,p{margin:0}
 h1{font-size:clamp(24px,5vw,32px);line-height:1.22;font-weight:650}
 h2{font-size:1.22em;margin-bottom:4px}
 h3{font-size:1.08em;line-height:1.45}
 .changelog-brand{color:var(--accent-ink);letter-spacing:.16em;font-size:.82em;font-weight:650}
 .changelog-meta,.changelog-sources{color:var(--muted);font-size:.9em}
 .changelog-release{padding-block:17px;border-top:1px solid var(--border)}
 section>.changelog-meta{margin-bottom:12px}
 ul{margin:6px 0;padding-inline-start:20px}
 li+li{margin-top:3px}
 .changelog-sources{overflow-wrap:anywhere;margin-top:9px}
 .changelog-sources summary{cursor:pointer}
 .changelog-sources code{font-size:.9em}
 a{color:var(--link-color)}
 :focus-visible{outline:1px solid var(--accent-ink);outline-offset:-2px;border-radius:var(--radius)}
 main:focus-visible{outline:none;border-radius:inherit}
`;

function themeWindow(doc){
 const resolved=getComputedStyle(document.documentElement),root=doc.documentElement;
 for(const token of ['bg','text','muted','faint','border','accent','accent-ink','link-color','font-size','radius','menu-radius','hover-time','ease']){
  root.style.setProperty('--'+token,resolved.getPropertyValue('--'+token).trim());
 }
 root.style.colorScheme=resolved.colorScheme;
 const image=doc.querySelector('.changelog-hero img');
 const logo=logoPath();
 if(image&&image.getAttribute('src')!==logo)image.src=logo;
}
export function syncChangelogAppearance(){
 if(!popup)return;
 try{
  if(!popup.child.closed&&popup.child.document===popup.doc){
   themeWindow(popup.doc);popup.scrolling.update();return;
  }
 }catch{}
 popup=null;
}
function populate(child,release){
 const doc=child.document;
 doc.title='VOID III Changelog';
 doc.documentElement.lang='en';
 const viewport=doc.createElement('meta');viewport.name='viewport';viewport.content='width=device-width,initial-scale=1';
 const css=doc.createElement('style');css.textContent=viewerStyles+scrollbarStyles();doc.head.append(viewport,css);
 doc.body.innerHTML=`<div class="changelog-frame"><main id="changelog-history" data-scroll-area aria-label="Changelog history" tabindex="0"><div class="changelog-content">${changelogMarkup(release)}</div></main></div>`;
 themeWindow(doc);
 const scrolling=initializeScrolling(()=>settings.appearance,{win:child,immediate:true});
 const view={child,doc,scrolling};
 // Follow any operating-system color change the parent theme responds to.
 const colorScheme=window.matchMedia('(prefers-color-scheme: dark)');
 colorScheme.addEventListener('change',syncChangelogAppearance);
 child.addEventListener('pagehide',()=>{
  colorScheme.removeEventListener('change',syncChangelogAppearance);
  scrolling.destroy();
  if(popup===view)popup=null;
 },{once:true});
 child.opener=null;
 doc.querySelector('main').focus({preventScroll:true});
 return view;
}
function showFallback(button,release){
 const dialog=document.createElement('dialog');fallback=dialog;dialog.className='modal changelog-dialog';
 dialog.setAttribute('aria-label','VOID III Changelog');
 dialog.innerHTML=`<div class="changelog-content" data-scroll-area role="region" aria-label="Changelog history" tabindex="0">${changelogMarkup(release)}</div><div class="dialog-actions"><button type="button" class="quiet-button">Close</button></div>`;
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{
  fallback=null;dialog.remove();
  if(button.isConnected)button.focus({preventScroll:true});
 },{once:true});
 document.body.append(dialog);animateDialog(dialog);dialog.showModal();
 dialog.querySelector('.changelog-content').focus({preventScroll:true});
}
function showRange(doc,release){
 const content=doc.querySelector('.changelog-content');
 content.innerHTML=changelogMarkup(release);
 content.closest('[data-scroll-area]').scrollTop=0;
}
export function openChangelog(button,release){
 if(fallback?.open){showRange(fallback,release);fallback.querySelector('.changelog-content').focus();return;}
 let child;
 try{
  syncChangelogAppearance();
  if(popup){
   showRange(popup.doc,release);popup.scrolling.update();popup.child.focus();return;
  }
 }catch{}
 try{
  child=window.open('about:blank','_blank','popup,width=760,height=740');
  if(child&&!child.closed){popup=populate(child,release);registerPopupWindow(child,button);return;}
 }catch{try{child?.close();}catch{}}
 showFallback(button,release);
}

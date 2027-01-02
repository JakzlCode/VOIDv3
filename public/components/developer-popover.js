import {icon} from '../icons.js';
import {dismiss,enterPopup} from '../motion.js';
import {registerPopover} from './popovers.js';

export function bindDeveloperPopover(button){
 const id='developer-popover';
 button.title='Developer Mode';
 button.setAttribute('aria-label','Developer Mode');
 button.setAttribute('aria-expanded','false');
 button.setAttribute('aria-haspopup','dialog');
 button.setAttribute('aria-controls',id);
 let panel,release;

 function position(){
  const anchor=button.getBoundingClientRect();
  panel.style.left=`${Math.max(8,Math.min(anchor.left,innerWidth-panel.offsetWidth-8))}px`;
  panel.style.bottom=`${innerHeight-anchor.top+6}px`;
  panel.style.maxHeight=`${Math.max(0,anchor.top-14)}px`;
 }
 function close(restore=true){
  if(!panel)return;
  const current=panel;
  panel=null;
  release?.();
  release=null;
  window.removeEventListener('resize',position);
  button.setAttribute('aria-expanded','false');
  dismiss(current);
  if(restore)button.focus({preventScroll:true});
 }
 button.onclick=()=>{
  if(panel){close();return;}
  panel=document.createElement('section');
  panel.id=id;
  panel.className='developer-popover';
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-labelledby','developer-popover-title');
  panel.setAttribute('data-scroll-area','');
  panel.innerHTML=`<header><h2 id="developer-popover-title">Developer Mode</h2>
   <button type="button" class="icon-button" aria-label="Close Developer Mode">${icon('close')}</button></header>
   <p>Developer Mode adds verbose Logs, request timings, and transport diagnostics.</p>
   <button type="button" class="quiet-button">Leave Developer Mode</button>`;
  const [closeButton,leave]=panel.querySelectorAll('button');
  closeButton.onclick=()=>close();
  leave.onclick=()=>{
   const url=new URL(location.href);
   for(const key of ['dev','developer'])url.searchParams.delete(key);
   location.replace(url);
  };
  document.body.append(panel);
  position();
  window.addEventListener('resize',position);
  button.setAttribute('aria-expanded','true');
  release=registerPopover(panel,button,close);
  enterPopup(panel);
  closeButton.focus({preventScroll:true});
 };
}

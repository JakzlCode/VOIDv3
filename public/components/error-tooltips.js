import {holdPopupSize} from './popup-size.js';
import {escapeHtml} from '../utils.js';
import {enterPopup,dismiss} from '../motion.js';

export function initializeErrorTooltips(){
 let target,tip,timer,hideTimer,sequence=0;const abort=new AbortController(),options={signal:abort.signal};
 const hide=()=>{clearTimeout(timer);clearTimeout(hideTimer);if(target){delete target.dataset.tipTapped;target.removeAttribute('aria-describedby');target.setAttribute('aria-expanded','false');}if(tip){const previous=tip;dismiss(previous);}target=tip=null;};
 const position=()=>{
  if(!target?.isConnected||!tip){hide();return;}
  const anchor=target.getBoundingClientRect(),rect=tip.getBoundingClientRect(),below=innerHeight-anchor.bottom-12,above=anchor.top-12;
  const top=below>=rect.height||below>=above?anchor.bottom+12:anchor.top-rect.height-12;
  tip.style.left=`${Math.max(8,Math.min(anchor.left+anchor.width/2-rect.width/2,innerWidth-rect.width-8))}px`;
  tip.style.top=`${Math.max(8,Math.min(top,innerHeight-rect.height-8))}px`;
 };
 const show=anchor=>{
  if(target===anchor&&tip)return;
  hide();let data;try{data=JSON.parse(anchor.dataset.errorTooltip);}catch{return;}
  target=anchor;tip=document.createElement('div');tip.className='error-tooltip';tip.setAttribute('data-scroll-area','');tip.role='tooltip';tip.id=`error-explanation-${++sequence}`;
  tip.innerHTML=`<strong>${escapeHtml(data.label)}</strong><p>${escapeHtml(data.explanation)}</p><p>${escapeHtml(data.suggestion)}</p>${data.details?`<small>${escapeHtml(data.details)}</small>`:''}`;
  // Manual popovers keep the explanation above dialogs without changing document layout.
  if(typeof tip.showPopover==='function')tip.setAttribute('popover','manual');
  (anchor.closest('dialog')||document.body).append(tip);if(tip.hasAttribute('popover'))tip.showPopover();
  anchor.setAttribute('aria-describedby',tip.id);anchor.setAttribute('aria-expanded','true');holdPopupSize(tip);position();enterPopup(tip);
  tip.onpointerenter=()=>clearTimeout(hideTimer);tip.onpointerleave=()=>{hideTimer=setTimeout(hide,100);};
 };
 document.addEventListener('pointerover',event=>{const anchor=event.target.closest('[data-error-tooltip]');if(!anchor||anchor.contains(event.relatedTarget))return;clearTimeout(hideTimer);clearTimeout(timer);timer=setTimeout(()=>show(anchor),200);},options);
 document.addEventListener('pointerout',event=>{const anchor=event.target.closest('[data-error-tooltip]');if(!anchor||anchor.contains(event.relatedTarget))return;clearTimeout(timer);if(!tip?.contains(event.relatedTarget)&&document.activeElement!==anchor)hideTimer=setTimeout(hide,120);},options);
 document.addEventListener('focusin',event=>{const anchor=event.target.closest('[data-error-tooltip]');if(anchor)show(anchor);},options);
 document.addEventListener('focusout',event=>{if(event.target===target&&!tip?.contains(event.relatedTarget))hide();},options);
 document.addEventListener('click',event=>{const anchor=event.target.closest('[data-error-tooltip]');if(!anchor)return;event.preventDefault();event.stopPropagation();if(target===anchor&&tip&&anchor.dataset.tipTapped==='true'){delete anchor.dataset.tipTapped;hide();}else{show(anchor);anchor.dataset.tipTapped='true';}},options);
 document.addEventListener('pointerdown',event=>{if(!event.target.closest('[data-error-tooltip]')&&!tip?.contains(event.target))hide();},options);
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&tip){event.preventDefault();event.stopPropagation();hide();}},options);
 window.addEventListener('resize',position,options);window.addEventListener('blur',hide,options);
 window.addEventListener('scroll',event=>{if(!tip?.contains(event.target))hide();},{...options,capture:true,passive:true});
 document.addEventListener('void-scroll-visual',hide,options);
 const observer=new MutationObserver(()=>{if(target&&!target.isConnected)hide();});observer.observe(document.body,{subtree:true,childList:true});
 return ()=>{hide();abort.abort();observer.disconnect();};
}

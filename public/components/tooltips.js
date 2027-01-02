import { enterPopup,dismiss } from '../motion.js';
export function initializeTooltips(){
  let tip,timer;
  const hide=()=>{clearTimeout(timer);dismiss(tip);tip=null;};
  const show=target=>{hide();const label=target?.dataset?.tooltip;if(!label)return;timer=setTimeout(()=>{tip=document.createElement('div');tip.className='tooltip';tip.role='tooltip';tip.textContent=label;document.body.append(tip);const a=target.getBoundingClientRect(),r=tip.getBoundingClientRect();tip.style.left=`${Math.max(6,Math.min(a.left+a.width/2-r.width/2,innerWidth-r.width-6))}px`;tip.style.top=`${a.bottom+r.height+8<innerHeight?a.bottom+7:a.top-r.height-7}px`;enterPopup(tip);},280);};
  document.addEventListener('pointerover',event=>{const target=event.target.closest('[data-tooltip]');if(target&&!target.contains(event.relatedTarget))show(target);});document.addEventListener('pointerout',event=>{if(event.target.closest('[data-tooltip]'))hide();});document.addEventListener('focusin',event=>show(event.target));document.addEventListener('focusout',hide);document.addEventListener('pointerdown',hide);window.addEventListener('blur',hide);
}

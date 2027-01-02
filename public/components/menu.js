import {registerPopover} from './popovers.js';
import { escapeHtml } from '../utils.js';
import { icon } from '../icons.js';
import { enterPopup,dismiss } from '../motion.js';
let active;
export function closeMenu(){active?.(false);}
export function openMenu({x,y,items,label='Browser menu',anchor=document.activeElement,restoreFocus,onClose}) {
  closeMenu();
  const menu=document.createElement('div');menu.className='context-menu';menu.role='menu';menu.tabIndex=-1;menu.setAttribute('aria-label',label);
  menu.innerHTML=items.map((item,index)=>item.separator?'<div class="menu-divider" role="separator"></div>':`<button role="menuitem" tabindex="-1" data-menu-item="${index}" ${item.disabled?'disabled':''}>${icon(item.icon||'arrow')}<span>${escapeHtml(item.label)}</span></button>`).join('');
  document.body.append(menu);const r=menu.getBoundingClientRect();menu.style.left=`${Math.max(8,Math.min(x,innerWidth-r.width-8))}px`;menu.style.top=`${Math.max(8,Math.min(y,innerHeight-r.height-8))}px`;
  const buttons=[...menu.querySelectorAll('button:not(:disabled)')];let index=-1;menu.focus();enterPopup(menu);
  const close=(restore=true)=>{if(active!==close)return;active=null;release();window.removeEventListener('resize',resized);dismiss(menu);onClose?.();if(restore){if(restoreFocus)restoreFocus();else if(anchor?.isConnected)anchor.focus();}};
  const resized=()=>close(false);
  active=close;const release=registerPopover(menu,null,close,{parentAnchor:anchor});window.addEventListener('resize',resized);
  menu.onclick=event=>{const button=event.target.closest('[data-menu-item]');if(!button||button.disabled)return;const item=items[Number(button.dataset.menuItem)];close();Promise.resolve(item.action?.()).catch(()=>{});};
  menu.onkeydown=event=>{if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();index=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index<0?(event.key==='ArrowDown'?0:buttons.length-1):(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length);buttons[index]?.focus();}if(event.key==='Escape'||event.key==='Tab'){if(event.key==='Escape')event.preventDefault();close();}};
  return close;
}

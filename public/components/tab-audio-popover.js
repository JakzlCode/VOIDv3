import {registerPopover} from './popovers.js';
import {icon} from '../icons.js';
import {enterPopup,dismiss} from '../motion.js';
export function openTabAudio(anchor,tab,{change,subscribe,onClose}={}){
 const panel=document.createElement('section');panel.className='tab-audio-popover';panel.setAttribute('data-scroll-area','');panel.tabIndex=-1;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Tab audio');
 panel.innerHTML=`<div class="quick-heading"><h2>Tab audio</h2><button class="icon-button" data-close aria-label="Close audio controls">${icon('close')}</button></div><label class="tab-volume-label">Volume <output></output></label><input type="range" min="0" max="200" step="1" aria-label="Tab volume"><button class="quiet-button" data-mute></button><p class="control-note" data-audio-limit hidden>Boost is currently limited by this media or the browser.</p>`;
 document.body.append(panel);const rect=anchor.getBoundingClientRect();panel.style.left=`${Math.max(8,Math.min(rect.left,innerWidth-316))}px`;panel.style.top=`${Math.max(8,Math.min(rect.bottom+8,innerHeight-panel.offsetHeight-8))}px`;
 const sync=()=>{const input=panel.querySelector('input'),out=panel.querySelector('output');input.value=tab.audio.volume;out.textContent=`${tab.audio.volume}%`;panel.querySelector('[data-mute]').textContent=tab.audio.muted?'Unmute tab':'Mute tab';panel.querySelector('[data-audio-limit]').hidden=!tab.audioLimited;};
 panel.querySelector('input').oninput=e=>{change(tab.id,{volume:Number(e.target.value)});sync();};panel.querySelector('[data-mute]').onclick=()=>{change(tab.id,{muted:!tab.audio.muted});sync();};
 let closed=false;const close=(restore=true)=>{if(closed)return;closed=true;release();unsubscribe?.();onClose?.();dismiss(panel,'popup');if(restore&&anchor.isConnected)anchor.focus();};
 const key=e=>{if(e.key==='Escape'){e.preventDefault();close();}if(e.key==='Tab'){const items=[...panel.querySelectorAll('button,input')],index=items.indexOf(document.activeElement);if(e.shiftKey&&index===0){e.preventDefault();items.at(-1).focus();}else if(!e.shiftKey&&index===items.length-1){e.preventDefault();items[0].focus();}}};
 const unsubscribe=subscribe?.(()=>{if(!tab.closed)sync();else close();});panel.querySelector('[data-close]').onclick=close;const release=registerPopover(panel,anchor,close);panel.addEventListener('keydown',key);sync();enterPopup(panel,'popup');panel.querySelector('input').focus();return close;
}

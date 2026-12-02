import {registerPopover} from './popovers.js';
import { escapeHtml } from '../utils.js';
import { icon } from '../icons.js';
import { enter,dismiss } from '../motion.js';
let openDropdown;
let sequence=0;
const textCanvas=document.createElement('canvas');
function textWidth(text,style){const context=textCanvas.getContext('2d');context.font=style.font||`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;return context.measureText(text).width+Math.max(0,text.length-1)*(parseFloat(style.letterSpacing)||0);}
export function paintOptionIcon(host,option){
  host.innerHTML=icon(option.glyph||'search');
  if(!option.icon)return;
  const image=new Image(16,16);image.alt='';image.decoding='async';image.src=option.icon;
  image.onerror=()=>{if(image.parentNode!==host)return;image.remove();host.innerHTML=icon(option.glyph||'search');};
  host.replaceChildren(image);
}
export class Dropdown {
  constructor(host,{options,value,label,onChange,fontPreview=false,onOpen}) {
    Object.assign(this,{host,options,value,label,onChange,fontPreview,onOpen});
    this.fitContent=options.some(option=>option.engine);
    host.classList.toggle('search-dropdown',this.fitContent);
    this.id=`dropdown-${++sequence}`;
    host.innerHTML=`<button type="button" class="dropdown-trigger" role="combobox" aria-label="${escapeHtml(label)}" aria-haspopup="listbox" aria-expanded="false" aria-controls="${this.id}">${this.fitContent?'<span class="dropdown-icon" aria-hidden="true"></span>':''}<span class="dropdown-label"></span>${icon('chevron')}</button>`;
    this.trigger=host.querySelector('button');
    this.trigger.addEventListener('click',()=>this.popup?this.close():this.open());
    this.trigger.addEventListener('keydown',event=>{
      if(['ArrowDown','ArrowUp','Enter',' '].includes(event.key)){event.preventDefault();this.open(event.key==='ArrowUp'?-1:0);}
    });
    this.setValue(value);
  }
  setValue(value) {
    const item=this.options.find(option=>option.value===value)||this.options[0];
    if(this.value===value && this.renderedOption===item)return;
    this.value=value;this.renderedOption=item;
    this.trigger.querySelector('.dropdown-label').textContent=item.label;
    if(this.fitContent)paintOptionIcon(this.trigger.querySelector('.dropdown-icon'),item);
    if(this.fontPreview){this.trigger.dataset.fontPreview=item.value;this.trigger.style.fontFamily=item.family||'';}
    if(this.fitContent){this.trigger.title=item.label;this.trigger.setAttribute('aria-description',item.label);}
    if(this.popup)this.position();
  }
  setOptions(options) {
    if(!Array.isArray(options)||!options.length)return;
    if(JSON.stringify(this.options)===JSON.stringify(options))return;
    const value=this.options[this.active]?.value;
    this.options=options;
    this.setValue(this.value);
    if(this.popup){
      this.renderOptions(this.popup);
      this.active=Math.max(0,options.findIndex(option=>option.value===value));
      this.highlight();
    }
  }
  renderOptions(popup){
    popup.innerHTML=this.options.map((option,index)=>`<div class="dropdown-option" role="option" id="${this.id}-${index}" aria-selected="${option.value===this.value}" data-option-index="${index}" ${this.fontPreview?`data-font-preview="${escapeHtml(option.value)}"`:''}>${this.fitContent?'<span class="dropdown-icon" aria-hidden="true"></span>':''}<span class="option-label">${escapeHtml(option.label)}</span><span class="option-check">${icon('check')}</span></div>`).join('');
    if(this.fontPreview)for(const [index,option] of this.options.entries())popup.children[index].style.fontFamily=option.family||'';
    if(this.fitContent)popup.querySelectorAll('.dropdown-icon').forEach((host,index)=>paintOptionIcon(host,this.options[index]));
  }
  open(direction=0) {
    if(this.popup)return;
    openDropdown?.close(false);openDropdown=this;
    this.onOpen?.();
    const popup=document.createElement('div');
    popup.id=this.id;popup.className=`dropdown-menu${this.fitContent?' search-dropdown-menu':''}`;popup.role='listbox';popup.tabIndex=-1;
    popup.setAttribute('aria-label',this.label);
    this.renderOptions(popup);
    const modal=this.host.closest?.('dialog[open]:modal');
    if(modal&&popup.showPopover)popup.setAttribute('popover','manual');
    this.popup=popup;(modal||document.body).append(popup);
    this.openWidth=null;
    if(popup.hasAttribute('popover'))popup.showPopover();
    enter(popup);
    this.active=Math.max(0,this.options.findIndex(option=>option.value===this.value));
    if(direction<0&&this.active===0)this.active=this.options.length-1;
    this.position();if(!this.popup)return;this.highlight();this.trigger.setAttribute('aria-expanded','true');popup.focus();
    popup.addEventListener('click',event=>{const option=event.target.closest('[data-option-index]');if(option)this.pick(Number(option.dataset.optionIndex));});
    popup.addEventListener('pointermove',event=>{const option=event.target.closest('[data-option-index]');if(option){this.active=Number(option.dataset.optionIndex);this.highlight(false);}});
    popup.addEventListener('keydown',event=>this.key(event));
    this.releasePopover=registerPopover(popup,this.trigger,restore=>this.close(restore));
    this.reposition=()=>this.host.isConnected?this.position():this.close(false);
    this.popupResize=new ResizeObserver(this.reposition);this.popupResize.observe(this.trigger);
    window.addEventListener('resize',this.reposition);
    window.addEventListener('scroll',this.reposition,true);
  }
  position() {
    if(!this.popup)return;
    const rect=this.trigger.getBoundingClientRect();
    if(!this.host.isConnected||rect.width<=0||rect.height<=0){this.close(false);return;}
    if(this.openWidth===null){
      const style=getComputedStyle(this.popup.querySelector('.dropdown-option'));
      const menuWidth=this.fitContent?Math.ceil(Math.max(...this.options.map(option=>textWidth(option.label,style)))+16+16+24+20+12+(document.documentElement.dataset.scrollbars==='on'?14:0)):this.fontPreview?240:190;
      this.openWidth=Math.max(rect.width,menuWidth);
    }
    const width=Math.min(innerWidth-24,this.openWidth);
    const below=innerHeight-rect.bottom-12,above=rect.top-12,up=below<180&&above>below;
    const available=this.popup.dataset.popupSized===undefined?(up?above:below):innerHeight-24;
    this.popup.style.width=`${width}px`;
    this.popup.style.left=`${Math.max(12,Math.min(rect.left,innerWidth-width-12))}px`;
    this.popup.style.maxHeight=`${Math.max(24,Math.min(340,available))}px`;
    const height=this.popup.offsetHeight;
    const top=up?rect.top-height-6:rect.bottom+6;
    this.popup.style.top=`${Math.max(8,Math.min(top,innerHeight-height-8))}px`;
  }
  highlight(scroll=true) {
    this.popup.querySelectorAll('[role="option"]').forEach((option,index)=>option.classList.toggle('highlighted',index===this.active));
    this.popup.setAttribute('aria-activedescendant',`${this.id}-${this.active}`);
    if(scroll)this.popup.querySelectorAll('[role=option]')[this.active]?.scrollIntoView({block:'nearest'});
  }
  key(event) {
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
      event.preventDefault();this.active=event.key==='Home'?0:event.key==='End'?this.options.length-1:(this.active+(event.key==='ArrowDown'?1:-1)+this.options.length)%this.options.length;this.highlight();
    } else if(event.key==='Enter'||event.key===' '){event.preventDefault();this.pick(this.active);}
    else if(event.key==='Escape'){event.preventDefault();event.stopPropagation();this.close();}
    else if(event.key==='Tab')this.close();
    else if(event.key.length===1&&!event.metaKey&&!event.ctrlKey){
      event.preventDefault();clearTimeout(this.typeTimer);this.typed=(this.typed||'')+event.key.toLowerCase();
      const index=this.options.findIndex(option=>option.label.toLowerCase().startsWith(this.typed));
      if(index>=0){this.active=index;this.highlight();}this.typeTimer=setTimeout(()=>{this.typed='';},650);
    }
  }
  pick(index) {
    const option=this.options[index];this.close();
    if(option.value!==this.value)Promise.resolve(this.onChange(option.value,this.trigger)).catch(()=>{});
  }
  close(focus=true) {
    if(!this.popup)return;
    this.popupResize?.disconnect();this.popupResize=null;
    dismiss(this.popup);this.popup=null;this.trigger.setAttribute('aria-expanded','false');
    this.releasePopover?.();this.releasePopover=null;window.removeEventListener('resize',this.reposition);window.removeEventListener('scroll',this.reposition,true);
    clearTimeout(this.typeTimer);this.typed='';if(openDropdown===this)openDropdown=null;
    if(focus&&this.trigger.isConnected)this.trigger.focus();
  }
  destroy(){this.destroyed=true;this.close(false);this.host.innerHTML='';}
}

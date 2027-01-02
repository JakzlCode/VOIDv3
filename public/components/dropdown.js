import {registerPopover} from './popovers.js';
import { escapeHtml } from '../utils.js';
import { icon } from '../icons.js';
import { enterPopup,dismiss } from '../motion.js';
let openDropdown;
let sequence=0;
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
    this.trigger.title=item.label;
    this.trigger.setAttribute('aria-description',item.label);
    if(this.popup){
      this.rows.forEach((row,index)=>row.setAttribute('aria-selected',String(this.options[index]?.value===value)));
      this.position();
    }
  }
  setOptions(options) {
    if(!Array.isArray(options)||!options.length)return;
    if(JSON.stringify(this.options)===JSON.stringify(options))return;
    const value=this.options[this.active]?.value;
    this.options=options;
    this.setValue(this.value);
    if(this.popup){
      this.renderOptions(this.popup);
      this.active=this.enabledIndex(Math.max(0,options.findIndex(option=>option.value===value)));
      this.highlight();
    }
  }
  renderOptions(popup){
    this.rows?.forEach(row=>row.remove());
    popup.insertAdjacentHTML('beforeend',this.options.map((option,index)=>`<div class="dropdown-option" role="option" id="${this.id}-${index}" aria-selected="${option.value===this.value}"${option.disabled?' aria-disabled="true"':''} data-option-index="${index}" ${this.fontPreview?`data-font-preview="${escapeHtml(option.value)}"`:''}>${this.fitContent?'<span class="dropdown-icon" aria-hidden="true"></span>':''}<span class="option-label">${escapeHtml(option.label)}</span><span class="option-check">${icon('check')}</span></div>`).join(''));
    // Scrollbar overlays are inserted into the listbox separately from its options.
    this.rows=[...popup.querySelectorAll('.dropdown-option')];
    if(this.fontPreview)for(const [index,option] of this.options.entries())this.rows[index].style.fontFamily=option.family||'';
    if(this.fitContent)popup.querySelectorAll('.dropdown-icon').forEach((host,index)=>paintOptionIcon(host,this.options[index]));
  }
  open(direction) {
    if(this.popup||this.trigger.disabled)return;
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
    const selected=this.options.findIndex(option=>option.value===this.value&&!option.disabled);
    const last=direction<0&&(selected<=0);
    this.active=this.enabledIndex(last?this.options.length-1:Math.max(0,selected),last?-1:1);
    this.keyboard=direction!==undefined;
    this.position();if(!this.popup)return;enterPopup(popup);this.highlight();this.trigger.setAttribute('aria-expanded','true');popup.focus();
    popup.addEventListener('click',event=>{const option=event.target.closest('[data-option-index]');if(option)this.pick(Number(option.dataset.optionIndex));});
    popup.addEventListener('pointermove',event=>{
      const row=event.target.closest('.dropdown-option');
      const index=Number(row?.dataset.optionIndex);
      if(!this.options[index]||this.options[index].disabled||index===this.active&&!this.keyboard)return;
      this.keyboard=false;
      this.active=index;
      this.highlight(false);
    });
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
      // Measure the actual menu, including icons, fonts, wrapped text and padding.
      this.popup.style.width='max-content';
      this.popup.style.maxWidth='calc(100vw - 24px)';
      const desired=Math.max(rect.width,this.popup.offsetWidth,this.fontPreview?240:145);
      this.openWidth=desired;
    }
    const width=Math.max(0,Math.min(innerWidth-24,this.openWidth));
    const below=innerHeight-rect.bottom-12,above=rect.top-12,up=below<180&&above>below;
    const available=this.popup.dataset.popupSized===undefined?(up?above:below):innerHeight-24;
    this.popup.style.width=`${width}px`;
    this.popup.style.left=`${Math.max(12,Math.min(rect.left,innerWidth-width-12))}px`;
    this.popup.style.transformOrigin=up?'bottom left':'top left';
    this.popup.style.maxHeight=`${Math.max(24,Math.min(340,available))}px`;
    const height=this.popup.offsetHeight;
    const top=up?rect.top-height-6:rect.bottom+6;
    this.popup.style.top=`${Math.max(8,Math.min(top,innerHeight-height-8))}px`;
  }
  enabledIndex(start,step=1) {
    const length=this.options.length;
    for(let offset=0;offset<length;offset++){
      const index=((start+offset*step)%length+length)%length;
      if(!this.options[index].disabled)return index;
    }
    return -1;
  }
  highlight(scroll=true) {
    const row=this.rows[this.active];
    this.highlighted?.removeAttribute('data-keyboard-active');
    this.highlighted=this.keyboard?row:null;
    this.highlighted?.setAttribute('data-keyboard-active','');
    if(row)this.popup.setAttribute('aria-activedescendant',row.id);
    else this.popup.removeAttribute('aria-activedescendant');
    if(scroll)row?.scrollIntoView({block:'nearest'});
  }
  key(event) {
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
      event.preventDefault();
      const step=['ArrowUp','End'].includes(event.key)?-1:1;
      const start=event.key==='Home'?0:event.key==='End'?this.options.length-1:this.active+step;
      this.active=this.enabledIndex(start,step);
      this.keyboard=true;
      this.highlight();
    } else if(event.key==='Enter'||event.key===' '){event.preventDefault();this.pick(this.active);}
    else if(event.key==='Escape'){event.preventDefault();event.stopPropagation();this.close();}
    else if(event.key==='Tab')this.close();
    else if(event.key.length===1&&!event.metaKey&&!event.ctrlKey){
      event.preventDefault();clearTimeout(this.typeTimer);this.typed=(this.typed||'')+event.key.toLowerCase();
      const index=this.options.findIndex(option=>!option.disabled&&option.label.toLowerCase().startsWith(this.typed));
      if(index>=0){this.active=index;this.keyboard=true;this.highlight();}this.typeTimer=setTimeout(()=>{this.typed='';},650);
    }
  }
  pick(index) {
    const option=this.options[index];if(!option||option.disabled)return;this.close();
    if(option.value!==this.value)Promise.resolve(this.onChange(option.value,this.trigger)).catch(()=>{});
  }
  close(focus=true) {
    if(!this.popup)return;
    this.popupResize?.disconnect();this.popupResize=null;
    dismiss(this.popup);this.popup=null;this.rows=null;this.highlighted=null;this.trigger.setAttribute('aria-expanded','false');
    this.releasePopover?.();this.releasePopover=null;window.removeEventListener('resize',this.reposition);window.removeEventListener('scroll',this.reposition,true);
    clearTimeout(this.typeTimer);this.typed='';if(openDropdown===this)openDropdown=null;
    if(focus&&this.trigger.isConnected)this.trigger.focus();
  }
  destroy(){this.destroyed=true;this.close(false);this.host.innerHTML='';}
}

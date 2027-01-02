import {bindAccents} from './accent-picker.js';
import {registerPopover} from './popovers.js';
import {accentPresets} from '../accent-presets.js';
import { settings,updateSettings } from '../settings.js';
import { Dropdown } from './dropdown.js';
import { searchEngineOptions } from '../search.js';
import { icon } from '../icons.js';
import { enterPopup,dismiss } from '../motion.js';
export class QuickSettings {
  constructor(button,{searchEngine,openSettings}){Object.assign(this,{button,searchEngine,openSettings});button.onclick=()=>this.panel?this.close():this.open();}
  open(){
    const panel=document.createElement('section');panel.className='quick-settings';panel.setAttribute('aria-label','Quick Settings');panel.tabIndex=-1;
    panel.innerHTML=`<div class="quick-heading"><h2>Quick Settings</h2><button class="icon-button" data-quick-close aria-label="Close Quick Settings">${icon('close')}</button></div><div class="quick-row"><label>Theme</label><div data-quick="theme"></div></div><div class="quick-row"><label>Accent</label><div class="quick-accent-palette">${accentPresets.map(({color,label})=>`<button class="accent-swatch" data-accent="${color}" aria-label="${label} accent" aria-pressed="false"><span class="swatch-check">${icon('check')}</span></button>`).join('')}<span data-custom-accents></span><button id="quick-accent" data-add-accent class="accent-swatch custom-swatch" aria-label="Add accent color">${icon('plus')}</button></div></div><div class="quick-row"><label>Search engine</label><div data-quick="searchEngine"></div></div><div class="quick-row"><label>Bookmarks bar</label><label class="switch"><input type="checkbox" data-quick-toggle="showBookmarks" aria-label="Show bookmarks bar"><span></span></label></div><div class="quick-row"><label>Tabs</label><div data-quick="tabsOrientation"></div></div><div class="quick-row"><label>Density</label><div data-quick="density"></div></div><div class="quick-row"><label>Reduce motion</label><label class="switch"><input type="checkbox" data-quick-toggle="motion" aria-label="Reduce motion"><span></span></label></div><button class="quiet-button" id="full-settings">Open full Settings</button>`;
    document.body.append(panel);this.panel=panel;this.button.setAttribute('aria-expanded','true');this.dropdowns=[];
    const choice=(key,options,onChange)=>{const dropdown=new Dropdown(panel.querySelector(`[data-quick="${key}"]`),{label:`Quick ${key==='tabsOrientation'?'tab orientation':key==='searchEngine'?'search engine':key}`,options,value:key==='theme'||key==='density'?settings.appearance[key]:settings[key],onChange});dropdown.setting=key;this.dropdowns.push(dropdown);};
    const options=items=>items.map(([value,label])=>({value,label}));
    choice('theme',options([['purple','Void'],['midnight','Midnight'],['light','Paper']]),theme=>updateSettings({appearance:{theme}}));
    choice('searchEngine',searchEngineOptions(settings.customSearchEngines,true,settings.searchEngineOverrides),value=>this.searchEngine(value));choice('tabsOrientation',options([['vertical','Vertical'],['horizontal','Horizontal']]),tabsOrientation=>updateSettings({tabsOrientation}));
    choice('density',options([[85,'Compact'],[100,'Default'],[115,'Spacious']]),density=>updateSettings({appearance:{density}}));
    this.syncAccents=bindAccents(panel.querySelector('.quick-accent-palette'));
    panel.querySelectorAll('[data-quick-toggle]').forEach(input=>input.onchange=()=>input.dataset.quickToggle==='motion'?updateSettings({appearance:{motion:!input.checked}}):updateSettings({showBookmarks:input.checked}));
    panel.querySelector('[data-quick-close]').onclick=()=>this.close();panel.querySelector('#full-settings').onclick=()=>{this.close();this.openSettings();};
    this.resize=()=>this.position();window.addEventListener('resize',this.resize);this.position();this.sync();
    this.releasePopover=registerPopover(panel,this.button,restore=>this.close(restore));
    enterPopup(panel,'panel');panel.focus();
  }
  position(){const r=this.button.getBoundingClientRect(),width=this.panel.getBoundingClientRect().width;this.panel.style.top=`${r.bottom+8}px`;this.panel.style.right='auto';this.panel.style.left=`${Math.max(8,Math.min(r.right-width,innerWidth-width-8))}px`;this.panel.style.maxHeight=`${Math.max(80,innerHeight-r.bottom-20)}px`;}

  sync(){if(!this.panel)return;for(const widget of this.dropdowns){const key=widget.setting;if(key==='searchEngine')widget.setOptions(searchEngineOptions(settings.customSearchEngines,true,settings.searchEngineOverrides));widget.setValue(key==='theme'||key==='density'?settings.appearance[key]:settings[key]);if(key==='density'&&!widget.options.some(option=>option.value===settings.appearance.density))widget.trigger.querySelector('.dropdown-label').textContent=`${settings.appearance.density}%`;}
    this.panel.querySelector('[data-quick-toggle=showBookmarks]').checked=settings.showBookmarks;this.panel.querySelector('[data-quick-toggle=motion]').checked=!settings.appearance.motion;this.syncAccents();
  }
  close(focus=true) {
    if(!this.panel)return;
    const panel=this.panel,widgets=this.dropdowns;
    for(const widget of widgets)widget.close(false);
    this.syncAccents=null;
    this.releasePopover?.();this.releasePopover=null;
    window.removeEventListener('resize',this.resize);
    this.panel=null;this.dropdowns=[];this.resize=null;
    const animation=dismiss(panel,'panel'),clean=()=>widgets.forEach(widget=>widget.destroy());
    if(animation)animation.finished.then(clean,clean);else clean();
    this.button.setAttribute('aria-expanded','false');
    if(focus)this.button.focus();
  }
}

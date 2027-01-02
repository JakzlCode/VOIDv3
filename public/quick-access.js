import {logLimitChoices,unlimitedLogLimit,unlimitedLogWarning} from './log-retention.js';
import {RelaySettings,quickRelayControl} from './relay-settings.js';
import {accentChange} from './accent-colors.js';
import {bindReorder,insertAt} from './components/reorder-list.js';
import {fontEvents} from './font-library.js';
import {LogoSelector} from './components/logo-selector.js';
import {syncSliderControl,resetSliderRange} from './slider-control.js';
import {settings,updateSettings,isMac,safeUrl,saveStartupUrl} from './settings.js';
import {definitionsFor,isFavoritableSetting} from './setting-definitions.js';
import {starMarkup,syncStars} from './settings-search.js';
import {Dropdown} from './components/dropdown.js';
import {openColorPicker} from './components/color-picker.js';
import {previewAccent,applyAppearance} from './appearance.js';
import {fontDefaults,fontOptions} from './fonts.js';
import {searchEngineOptions,allSearchEngines} from './search.js';
import {setSearchEngineEnabled} from './settings.js';
import {setPanicEnabled,setPanicAction} from './privacy.js';
import {recordShortcut,resetShortcut} from './shortcuts.js';
import {formatBinding} from './keys.js';
import {escapeHtml} from './utils.js';
import {icon} from './icons.js';
import {reconcileChildren} from './motion.js';
import {quickTabControl,TabCloakingSettings} from './tab-cloaking.js';
import {panicDestination} from './panic-destination.js';
import {panicActionOptions} from './privacy-settings.js';
import {openCustomSearchEngine} from './components/custom-search.js';
const groupOf=def=>['appearance.tabPreset','appearance.tabIcon','appearance.tabIconUpload'].includes(def.id)?'cloak':null;
const prefixOf=def=>`quick-${def.id.replace(/[^\w-]/g,'-')}-`;
export const quickAccessMarkup=()=>'<section class="settings-group quick-access" id="quick-access"><h2>Quick Access</h2><div id="quick-access-list"></div></section>';
function valueOf(def){if(def.kind==='panic'||def.kind==='panicEnabled')return settings.panic.enabled;if(def.kind==='panicAction')return settings.panic.action;if(def.kind==='engine')return allSearchEngines(settings.customSearchEngines,settings.searchEngineOverrides).find(engine=>engine.value===def.engineId)?.enabled;const value=def.path?.reduce((value,key)=>value?.[key],settings);return def.invert?!value:value;}
export function setSettingValue(def,value){
 if(def.kind==='panic'||def.kind==='panicEnabled')return setPanicEnabled(value);
 if(def.kind==='panicAction')return setPanicAction(value);
 if(def.kind==='engine')return setSearchEngineEnabled(def.engineId,value);
 if(def.invert)value=!value;
 const [root,key]=def.path||[];if(!root)return;
 const change=key?{[root]:{[key]:value}}:{[root]:value};if(root==='tabAppearance')change.tabAppearance.preset='custom';return updateSettings(change);
}
export class QuickAccess {
 constructor(host,callbacks){Object.assign(this,{host,callbacks,dropdowns:[],groups:[],signature:''});this.releaseReorder=bindReorder(host,host,(id,to,from)=>{if(from>=0)this.move(id,to);});
  this.keydown=event=>{
   const label=event.target.matches?.('.quick-access-label[data-reorder-source]')?event.target:null;
   if(!label||!['ArrowUp','ArrowDown'].includes(event.key))return;
   event.preventDefault();
   const id=label.dataset.reorderSource,index=this.visibleOrder.indexOf(id);
   this.move(id,index+(event.key==='ArrowUp'?-1:2));
   label.focus({preventScroll:true});
  };
  this.dragSurface=event=>{
   const row=event.target.closest('[data-quick-row]');
   if(row)row.draggable=event.type==='pointerdown'&&!event.target.closest('button,input,select,textarea,a,.quick-access-label');
  };
  host.addEventListener('pointerdown',this.dragSurface);
  host.addEventListener('pointerup',this.dragSurface);
  host.addEventListener('dragend',this.dragSurface);
  host.addEventListener('keydown',this.keydown);
  this.fontChange=()=>this.sync();fontEvents.addEventListener('change',this.fontChange);this.sync();}
 move(id,to){
  const order=settings.starredSettings;
  const from=order.indexOf(id),neighbor=this.visibleOrder[to];
  if(from<0)return;
  const next=insertAt(order,id,neighbor?order.indexOf(neighbor):order.length,from);
  if(next.some((value,index)=>value!==order[index]))updateSettings({starredSettings:next});
 }

 control(def){
  const group=groupOf(def),prefix=prefixOf(def);
  if(group==='cloak')return quickTabControl(def.id,prefix);
  if(def.kind==='panic')return this.control({...def,kind:'shortcut',action:'panic'});
  if(def.kind==='panicAction')return this.control({...def,kind:'choice'});
  if(def.kind==='panicEnabled')return this.control({...def,kind:'toggle'});
  if(def.id==='general.contextMenuLayout')return '<button class="quiet-button" data-quick-editor>Customize</button>';
  if(def.id==='advanced.updates')return '<div data-quick-updates><button class="quiet-button" data-check>Check for Updates</button><button class="quiet-button" data-review hidden>Review update</button><output role="status"></output></div>';
  if(def.section==='advanced'&&def.kind==='link')return quickRelayControl(def.id.split('.')[1]);
  if(def.id==='advanced.logLimit')return '<div data-quick-choice="advanced.logLimit"></div><span class="control-note" data-log-limit-warning hidden>'+unlimitedLogWarning+'</span>';
  if(def.id==='general.startup')return `<div data-quick-choice="${def.id}"></div><form data-quick-startup-url novalidate><input aria-label="Quick Access Startup URL" type="url" spellcheck="false"><button class="quiet-button">Save</button></form>`;
  if(['toggle','engine'].includes(def.kind))return `${def.experimental?'<span class="setting-tag">Experimental</span>':''}<label class="switch"><input type="checkbox" data-quick-setting="${def.id}" aria-label="Quick Access ${escapeHtml(def.label)}"><span></span></label>${def.kind==='engine'?`<button class="quiet-button" data-quick-edit-engine="${def.engineId}">Edit search engine</button>`:''}`;
  if(['choice','font','theme','search'].includes(def.kind))return `<div data-quick-choice="${def.id}"></div>${def.kind==='font'?`<span class="font-default" data-quick-font-default="${def.id}">Default</span><button class="icon-button" data-quick-font-reset="${def.id}" aria-label="Reset Quick Access ${escapeHtml(def.label)}">${icon('reload')}</button>`:''}`;
  if(def.kind==='logo')return `<div data-quick-logo="${def.id}"></div>`;
  if(def.kind==='accent')return `<button class="accent-swatch custom-swatch" data-quick-accent="${def.id}" aria-label="Quick Access Accent Color">${icon('plus')}</button>`;
  if(def.kind==='slider'){const item=def.slider;return `<div class="quick-range-track"><input type="range" data-quick-slider="${def.id}" aria-label="Quick Access ${escapeHtml(def.label)}" min="${item.min}" max="${item.max}" step="${item.step}"><i style="left:${(item.default-item.min)/(item.max-item.min)*100}%" aria-hidden="true"></i></div><output data-quick-output="${def.id}"></output><button class="icon-button" data-quick-reset="${def.id}" aria-label="Reset Quick Access ${escapeHtml(def.label)}">${icon('reload')}</button>`;}
  if(def.kind==='shortcut')return `<button class="key-button" data-quick-key="${def.action}" aria-label="Quick Access ${escapeHtml(def.label)}"></button><button class="icon-button" data-quick-reset-key="${def.action}" aria-label="Reset Quick Access ${escapeHtml(def.label)}">${icon('reload')}</button>`;
  if(def.kind==='url'||def.kind==='text')return `<form data-quick-form="${def.id}" novalidate><input aria-label="Quick Access ${escapeHtml(def.label)}" maxlength="${def.kind==='text'?120:2048}" type="${def.kind==='url'&&def.id!=='privacy.panic.url'?'url':'text'}">${def.kind==='url'?'<button class="quiet-button">Save</button>':''}</form>`;
  if(def.id==='privacy.profile')return `<button class="quiet-button" data-quick-profile="export-profile">Export</button><button class="quiet-button" data-quick-profile="import-profile">Import</button><input type="file" accept="application/json,.json" data-quick-profile-file hidden>`;
  return `<button class="quiet-button" data-quick-action="${def.action}">${({ "clear-history":"Clear history","clear-data":"Clear data","reset-settings":"Reset settings","open-blank":"Open","sync-appearance":"Sync now" })[def.action]}</button>`;
 }
 sync(){
  this.definitions=definitionsFor(settings);const selected=settings.starredSettings.map(id=>this.definitions.find(def=>def.id===id)).filter(isFavoritableSetting),signature=JSON.stringify(selected.map(def=>[def.id,def.label,def.kind]));
  this.visibleOrder=selected.map(def=>def.id);
  if(signature!==this.signature){const hadFocus=this.host.contains(document.activeElement),focusId=document.activeElement?.dataset.starSetting;this.signature=signature;this.dropdowns.forEach(widget=>widget.destroy());this.groups.forEach(group=>group.destroy());this.relay?.destroy();this.relay=null;this.closeEditor?.();this.closeEditor=null;this.dropdowns=[];this.groups=[];reconcileChildren(this.host,selected.length?selected.map(def=>`<div class="quick-access-row" data-quick-row="${def.id}" data-reorder-source="${def.id}" data-reorder-row><div class="quick-access-label" data-reorder-source="${def.id}" draggable="true" tabindex="0" aria-description="Use Up and Down to reorder"><span class="setting-name"><span class="setting-name-text">${escapeHtml(def.label)}</span>${starMarkup(def,true)}</span><small>${escapeHtml(def.sectionLabel)}</small></div><div class="quick-access-control">${this.control(def)}</div><p class="field-error" role="status"></p></div>`).join(''):'<p class="control-note quick-access-empty">Star settings to access them quickly here.</p>','data-quick-row');this.bind(selected);if(hadFocus){const next=focusId&&this.host.querySelector(`[data-star-setting="${focusId}"]`);(next||this.host.querySelector('button,input'))?.focus({preventScroll:true});}}
  for(const def of selected){if(groupOf(def))continue;const value=valueOf(def),row=this.host.querySelector(`[data-quick-row="${def.id}"]`),toggle=row.querySelector('[data-quick-setting]'),input=row.querySelector('[data-quick-form] input'),slider=row.querySelector('[data-quick-slider]');if(toggle){toggle.checked=!!value;if(def.kind==='engine')toggle.disabled=!!value&&allSearchEngines(settings.customSearchEngines,settings.searchEngineOverrides).filter(engine=>engine.enabled).length===1;}if(input&&document.activeElement!==input)input.value=value??'';if(slider){syncSliderControl(slider,row.querySelector('output'),def.slider,value);if(def.slider.key==='blurIntensity')slider.disabled=row.querySelector('[data-quick-reset]').disabled=!settings.appearance.popupBlur;}const accent=row.querySelector('[data-quick-accent]');if(accent)accent.style.background=settings.appearance.accent;const defaultLabel=row.querySelector('[data-quick-font-default]');if(defaultLabel)defaultLabel.hidden=value!==fontDefaults[def.path[1]];}
  const logWarning=this.host.querySelector('[data-log-limit-warning]');
  if(logWarning)logWarning.hidden=settings.logLimit!==unlimitedLogLimit;
  this.relay?.sync();
  for(const group of this.groups)group.sync();
  const startup=this.host.querySelector('[data-quick-startup-url]');if(startup){startup.hidden=settings.startup!=='home';const input=startup.querySelector('input');if(input!==document.activeElement)input.value=settings.homeUrl;}
  for(const widget of this.dropdowns){const def=selected.find(def=>def.id===widget.setting);if(!def)continue;if(def.kind==='font')widget.setOptions(fontOptions([settings.appearance.font,settings.appearance.addressFont]));if(def.id==='advanced.logLimit')widget.setOptions(logLimitChoices(settings.logLimit).map(([value,label])=>({value,label})));if(def.kind==='search')widget.setOptions(searchEngineOptions(settings.customSearchEngines,true,settings.searchEngineOverrides));widget.setValue(valueOf(def));}
  this.host.querySelectorAll('[data-quick-key]').forEach(button=>button.textContent=formatBinding(settings.shortcuts[button.dataset.quickKey],isMac));syncStars(this.host,this.definitions,settings.starredSettings);
 }
 bind(definitions){
  const editor=definitions.some(d=>d.id==='general.contextMenuLayout')&&this.host.querySelector('[data-quick-editor]');
  if(editor)this.closeEditor=this.callbacks.bindContextMenuEditor(editor);
  const updates=definitions.some(d=>d.id==='advanced.updates')&&this.host.querySelector('[data-quick-updates]');
  if(updates)this.callbacks.bindQuickUpdates(updates);
  if(definitions.some(d=>d.section==='advanced'&&d.kind==='link'&&d.id!=='advanced.updates')){
   this.relay=new RelaySettings(this.host,{quick:true,snapshot:()=>this.callbacks.proxyInfo().relays,action:this.callbacks.relayAction,toast:this.callbacks.toast});
  }
  for(const def of definitions){const row=this.host.querySelector(`[data-quick-row="${def.id}"]`),error=row.querySelector('.field-error'),safe=fn=>{try{error.textContent='';fn();}catch(cause){error.textContent=cause.message;this.sync();}};
   const group=groupOf(def);if(group){this.groups.push(new TabCloakingSettings(row.querySelector('.quick-access-control'),this.callbacks,{prefix:prefixOf(def)}));continue;}
   const logo=row.querySelector('[data-quick-logo]');if(logo){const widget=new LogoSelector(logo,{value:valueOf(def),label:'Quick Access Logo',onChange:value=>safe(()=>setSettingValue(def,value))});widget.setting=def.id;this.dropdowns.push(widget);}
   const toggle=row.querySelector('[data-quick-setting]');if(toggle)toggle.onchange=()=>safe(()=>setSettingValue(def,toggle.checked));
   const choice=row.querySelector('[data-quick-choice]');if(choice){const options=def.kind==='font'?fontOptions([settings.appearance.font,settings.appearance.addressFont]):def.kind==='theme'?[['purple','Void'],['midnight','Midnight'],['light','Paper']].map(([value,label])=>({value,label})):def.kind==='search'?searchEngineOptions(settings.customSearchEngines,true,settings.searchEngineOverrides):(def.kind==='panicAction'?panicActionOptions:def.options).map(([value,label])=>({value,label}));const widget=new Dropdown(choice,{options,value:valueOf(def),label:`Quick Access ${def.label}`,fontPreview:def.kind==='font',onChange:value=>def.kind==='search'?this.callbacks.searchEngine(value):safe(()=>setSettingValue(def,value))});widget.setting=def.id;this.dropdowns.push(widget);}
   const slider=row.querySelector('[data-quick-slider]');if(slider)slider.oninput=()=>setSettingValue(def,Number(slider.value));const reset=row.querySelector('[data-quick-reset]');if(reset){reset.dataset.tooltip=`Reset ${def.label} to ${def.slider.default}${def.slider.unit}`;reset.onclick=()=>{resetSliderRange(slider,def.slider);setSettingValue(def,def.slider.default);};}
   const fontReset=row.querySelector('[data-quick-font-reset]');if(fontReset)fontReset.onclick=()=>setSettingValue(def,fontDefaults[def.path[1]]);
   const accent=row.querySelector('[data-quick-accent]');if(accent)accent.onclick=()=>openColorPicker({color:settings.appearance.accent,anchor:accent,onPreview:previewAccent,onApply:accent=>updateSettings({appearance:accentChange(settings.appearance,accent,'add')}),onCancel:()=>applyAppearance()});
   row.querySelectorAll('[data-quick-key]').forEach(button=>button.onclick=()=>recordShortcut(button.dataset.quickKey,reserved=>{if(reserved)this.callbacks.toast('Saved. This shortcut may be reserved by the host browser.');}));
   const resetKey=row.querySelector('[data-quick-reset-key]');if(resetKey)resetKey.onclick=()=>resetShortcut(resetKey.dataset.quickResetKey);
   const startup=row.querySelector('[data-quick-startup-url]');if(startup)startup.onsubmit=event=>{event.preventDefault();safe(()=>saveStartupUrl(startup.querySelector('input').value));};
   const form=row.querySelector('[data-quick-form]');if(form){const input=form.querySelector('input');form.onsubmit=event=>{event.preventDefault();safe(()=>{const value=def.id==='privacy.panic.url'?panicDestination(input.value):def.kind==='url'?safeUrl(input.value.trim()):input.value;if(def.id==='privacy.panic.url'&&!value)throw new Error('Enter an HTTP or HTTPS address or an absolute local file path.');if(def.kind==='url'&&!value)throw new Error('Enter a full HTTP or HTTPS URL without credentials.');setSettingValue(def,value);});};if(def.kind==='text')input.oninput=()=>setSettingValue(def,input.value);}
   const edit=row.querySelector('[data-quick-edit-engine]');if(edit)edit.onclick=()=>openCustomSearchEngine({engine:allSearchEngines(settings.customSearchEngines,settings.searchEngineOverrides).find(engine=>engine.value===def.engineId),anchor:edit});
   const action=row.querySelector('[data-quick-action]');if(action)action.onclick=()=>this.callbacks.dataAction(action.dataset.quickAction);
   const file=row.querySelector('[data-quick-profile-file]');if(file){file.onchange=()=>{const selected=file.files[0];file.value='';if(selected)this.callbacks.dataAction('import-profile',selected);};row.querySelectorAll('[data-quick-profile]').forEach(button=>button.onclick=()=>button.dataset.quickProfile==='import-profile'?file.click():this.callbacks.dataAction('export-profile'));}
  }
 }
 destroy(){this.releaseReorder();for(const type of ['pointerdown','pointerup','dragend'])this.host.removeEventListener(type,this.dragSurface);this.host.removeEventListener('keydown',this.keydown);fontEvents.removeEventListener('change',this.fontChange);this.dropdowns.forEach(widget=>widget.destroy());this.groups.forEach(group=>group.destroy());this.relay?.destroy();this.relay=null;this.closeEditor?.();this.closeEditor=null;}
}

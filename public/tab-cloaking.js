import {settings,updateSettings} from './settings.js';
import {tabPresets,defaultTabAppearance,loadTabIcon} from './tab-identity.js';
import {Dropdown} from './components/dropdown.js';
import {scopeMarkup,scopeSelector} from './setting-scope.js';
const row=(label,control,title=label)=>`<div class="setting-row" data-search-title="${title}"><div class="setting-label"><h2>${label}</h2></div><div class="setting-control">${control}</div></div>`;
export function quickTabControl(id,prefix){
 if(id==='appearance.tabPreset')return scopeMarkup('<div id="tab-preset"></div>',prefix);
 const choice=id==='appearance.tabIcon'?'<div id="tab-icon"></div>':'<button class="quiet-button" id="upload-tab-icon">Upload icon</button>';
 return scopeMarkup(choice+'<input id="tab-icon-file" type="file" accept=".png,.jpg,.jpeg,.svg,.ico" hidden><span class="field-error" id="tab-icon-error" role="status"></span>',prefix);
}
export function tabCloakingControls({prefix='',heading=true}={}){return scopeMarkup(`<section class="settings-group privacy-tools" id="tab-cloaking">${heading?'<h2 class="privacy-heading">Tab Cloaking</h2>':''}
${row('Preset','<div id="tab-preset"></div>','Tab appearance preset')}
<div class="url-setting"><label for="host-tab-title">Custom tab title</label><div><input id="host-tab-title" maxlength="120" type="text" spellcheck="false" autocomplete="off"></div></div>
${row('Tab icon','<div id="tab-icon"></div>','Tab icon')}
<div class="tab-identity-actions"><button class="quiet-button" id="upload-tab-icon">Upload icon</button><input id="tab-icon-file" type="file" accept=".png,.jpg,.jpeg,.svg,.ico,image/png,image/jpeg,image/svg+xml,image/x-icon" hidden><button class="quiet-button" id="reset-tab-appearance">Restore default</button></div>
<p class="field-error" id="tab-icon-error" role="status"></p></section>`,prefix);}
export class TabCloakingSettings {
 constructor(panel,callbacks,{prefix=''}={}){this.panel=panel;this.callbacks=callbacks;this.dropdowns=[];const $=selector=>panel.querySelector(scopeSelector(selector,prefix));this.$=$;
  const dropdown=(id,label,options,value,onChange)=>{if(!$('#'+id))return;const widget=new Dropdown($('#'+id),{label,options,value,onChange});this.dropdowns.push(widget);return widget;};
  this.preset=dropdown('tab-preset','Tab appearance preset',[...tabPresets,{value:'custom',label:'Custom'}],settings.tabAppearance.preset,preset=>{if(preset==='custom'){updateSettings({tabAppearance:{preset}});return;}const option=tabPresets.find(p=>p.value===preset);updateSettings({tabAppearance:{preset,title:option.title,icon:preset}});});
  this.icon=dropdown('tab-icon','Custom tab icon',[...tabPresets,{value:'upload',label:'Uploaded image'}],settings.tabAppearance.icon,icon=>{if(icon==='upload'&&!settings.tabAppearance.upload){$('#tab-icon-file').click();return;}updateSettings({tabAppearance:{preset:'custom',icon}});});
  if($('#host-tab-title'))$('#host-tab-title').oninput=event=>updateSettings({tabAppearance:{preset:'custom',title:event.target.value}});
  if($('#upload-tab-icon'))$('#upload-tab-icon').onclick=()=>$('#tab-icon-file').click();
  if($('#tab-icon-file'))$('#tab-icon-file').onchange=async event=>{const file=event.target.files[0];event.target.value='';if(!file)return;$('#tab-icon-error').textContent='';try{const upload=await loadTabIcon(file);const persisted=updateSettings({tabAppearance:{preset:'custom',icon:'upload',upload}});if(!persisted)callbacks.toast('Icon applied for this session. Browser storage is unavailable.');}catch(error){$('#tab-icon-error').textContent=error.message;}};
  if($('#reset-tab-appearance'))$('#reset-tab-appearance').onclick=()=>updateSettings({tabAppearance:defaultTabAppearance()});
 this.sync();}
 sync(){const $=this.$,look=settings.tabAppearance;
  this.preset?.setValue(look.preset);this.icon?.setValue(look.icon);if(!$('#host-tab-title'))return;if(document.activeElement!==$('#host-tab-title'))$('#host-tab-title').value=look.title;
 }
 destroy(){this.dropdowns.forEach(widget=>widget.destroy());}
}

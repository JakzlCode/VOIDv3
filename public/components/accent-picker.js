import {settings,updateSettings} from '../settings.js';
import {accentChange} from '../accent-colors.js';
import {applyAppearance,previewAccent} from '../appearance.js';
import {openColorPicker} from './color-picker.js';
import {icon} from '../icons.js';

export function bindAccents(host){
 const saved=host.querySelector('[data-custom-accents]');
 let signature;
 host.onclick=event=>{
  const button=event.target.closest('button');
  if(!button)return;
  if(button.matches('[data-add-accent]')){
   openColorPicker({color:settings.appearance.accent,anchor:button,onPreview:previewAccent,
    onApply:color=>change(color,'add'),onCancel:()=>applyAppearance()});
  }else if(button.dataset.removeAccent){
   change(button.dataset.removeAccent,'remove');
   if(!button.isConnected)host.querySelector('[data-add-accent]').focus({preventScroll:true});
  }else if(button.dataset.accent)change(button.dataset.accent,'select');
 };
 function change(color,action){updateSettings({appearance:accentChange(settings.appearance,color,action)});}
 return ()=>{
  const {accent,customAccents}=settings.appearance;
  const key=customAccents.slice().sort().join(',');
  if(key!==signature){
   signature=key;
   saved.innerHTML=customAccents.slice().sort().map(color=>`<span class="custom-accent-item"><button type="button" class="accent-swatch" data-accent="${color}" aria-label="Custom accent ${color}"><span class="swatch-check">${icon('check')}</span></button><button type="button" class="remove-custom-accent" data-remove-accent="${color}" aria-label="Remove custom accent ${color}">${icon('close')}</button></span>`).join('');
  }
  for(const swatch of host.querySelectorAll('[data-accent]')){
   swatch.style.backgroundColor=swatch.dataset.accent;
   swatch.setAttribute('aria-pressed',String(swatch.dataset.accent===accent));
  }
 };
}

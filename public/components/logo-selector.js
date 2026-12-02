import {logoOptions,normalizeLogoChoice} from '../logo-variants.js';
import {logoPath,updateBranding} from '../branding.js';
import {escapeHtml} from '../utils.js';
import {icon} from '../icons.js';

export class LogoSelector {
 constructor(host,{value='auto',onChange,label='Logo'}={}){
  Object.assign(this,{host,onChange});host.classList.add('logo-selector');host.setAttribute('role','group');host.setAttribute('aria-label',label);
  host.innerHTML=`<div class="logo-options">${logoOptions.map(option=>`<button type="button" class="logo-option" data-logo-choice="${option.value}" aria-pressed="false"><span class="logo-sample" data-logo-surface="${option.sample||'auto'}"><img data-brand="main" data-brand-logo="${option.value}" src="${logoPath(undefined,'main',option.value)}" width="42" height="34" alt=""></span><span class="logo-option-label">${escapeHtml(option.label)}</span><span class="logo-option-check" aria-hidden="true">${icon('check')}</span></button>`).join('')}</div>`;
  host.onclick=event=>{const choice=event.target.closest('[data-logo-choice]');if(choice)this.onChange?.(choice.dataset.logoChoice);};
  this.setValue(value);
 }
 setValue(value){
  this.value=normalizeLogoChoice(value);
  this.host.querySelectorAll('[data-logo-choice]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.logoChoice===this.value)));
  updateBranding(this.host);
 }
 destroy(){this.host.onclick=null;}
}

import {panicDestination} from './panic-destination.js';
import {setExpanded} from './motion.js';
import {icon} from './icons.js';
import {settings,updateSettings,safeUrl,isMac} from './settings.js';
import {formatBinding} from './keys.js';
import {recordShortcut,resetShortcut} from './shortcuts.js';
import {Dropdown} from './components/dropdown.js';
import {panicConfigurationError,setPanicEnabled,setPanicAction} from './privacy.js';
import {scopeMarkup,scopeSelector} from './setting-scope.js';
export const panicActionOptions=[['navigate','Navigate to URL'],['newTab','Open URL in New Tab'],['close','Close VOID III Tab'],['home','Return Home'],['internal','Switch to internal page']];
const row=(label,control,title=label)=>`<div class="setting-row" data-search-title="${title}"><div class="setting-label"><h2>${label}</h2></div><div class="setting-control">${control}</div></div>`;
export function privacyControls(){return `<section class="settings-group privacy-tools"><div class="data-action"><div><h2>Open in about:blank</h2><p>The original tab stays open. Browser restrictions may block the new tab; reloading a blank tab may clear it.</p></div><button class="quiet-button" id="open-blank">Open in about:blank</button></div></section>${panicControls()}`;}
export function panicControls({prefix='',heading=true}={}){return scopeMarkup(`<section class="settings-group privacy-tools panic-controls">
${heading?'<h2 class="privacy-heading" id="panic-settings-heading">Panic Key</h2>':''}
${row('Enable Panic Key','<label class="switch"><input type="checkbox" id="panic-enabled" aria-label="Enable Panic Key"><span></span></label>')}
${row('Keyboard shortcut','<div class="panic-key-controls"><button class="key-button" id="privacy-panic-key" aria-label="Change Panic key shortcut"></button><button class="icon-button" id="panic-clear-key" aria-label="Reset Panic Key" data-tooltip="Reset Panic Key to Not set"></button></div>')}
${row('Panic action','<div id="panic-action"></div>')}
${row('Internal page','<div id="panic-page"></div>')}
<form class="url-setting" id="panic-form" novalidate><label for="panic-url">Destination URL</label><div><input id="panic-url" type="text" placeholder="https://example.com" spellcheck="false"><button class="quiet-button">Save</button></div><p class="field-error" role="status"></p></form>
${row('Close other VOID III tabs','<label class="switch"><input type="checkbox" id="panic-close-others" aria-label="Close other VOID III tabs when panic key is used"><span></span></label>')}
<p class="control-note" id="panic-action-note"></p><div class="panic-close-help" id="panic-close-help" hidden><button type="button" class="disclosure-heading" id="panic-close-disclosure" aria-expanded="false" aria-controls="panic-close-explanation"><span class="disclosure-label">${icon('chevron')}<span>Why might the browser block this?</span></span></button><div id="panic-close-explanation" hidden><p>Browsers typically restrict scripts from closing manually opened tabs. Tabs opened by a script are generally closable by script. Chromium, Chrome, and Opera GX have no supported setting that lets websites reliably close manually opened tabs. To close the current browser tab yourself, press <kbd>Command + W</kbd> on macOS or <kbd>Ctrl + W</kbd> on Windows or Linux.</p></div></div><p class="field-error" id="panic-config-error" role="status"></p><div class="setting-actions"><button class="quiet-button" id="test-panic">Test Panic Key</button></div>

</section>`,prefix);}
export class PrivacySettings {
 constructor(panel,callbacks,{prefix=''}={}){this.panel=panel;this.callbacks=callbacks;this.dropdowns=[];const $=selector=>panel.querySelector(scopeSelector(selector,prefix));this.$=$;
  const dropdown=(id,label,options,value,onChange)=>{const widget=new Dropdown($('#'+id),{label,options,value,onChange});this.dropdowns.push(widget);return widget;};
  if($('#open-blank'))$('#open-blank').onclick=()=>callbacks.dataAction('open-blank');
  $('#panic-enabled').onchange=event=>{const error=event.target.checked?panicConfigurationError(settings.panic,settings.shortcuts.panic):'';$('#panic-config-error').textContent=error;if(error){event.target.checked=false;return;}setPanicEnabled(event.target.checked);};
  $('#privacy-panic-key').onclick=()=>recordShortcut('panic',reserved=>{if(reserved)callbacks.toast('Saved. This shortcut may be reserved by the host browser.');});
  this.action=dropdown('panic-action','Panic action',panicActionOptions.map(([value,label])=>({value,label})),settings.panic.action,action=>setPanicAction(action));
  this.internal=dropdown('panic-page','Panic internal page',[['void://home','Home'],['void://settings/general','General Settings'],['void://settings/appearance','Appearance'],['void://settings/browsing','Browsing']].map(([value,label])=>({value,label})),settings.panic.internalPage,internalPage=>updateSettings({panic:{internalPage}}));
  $('#panic-clear-key').innerHTML=icon('reload');
  $('#panic-clear-key').onclick=()=>resetShortcut('panic');
  $('#panic-form').onsubmit=event=>{event.preventDefault();const feedback=$('#panic-form .field-error'),url=panicDestination($('#panic-url').value);feedback.dataset.success=String(!!url);if(!url){feedback.textContent='Enter an HTTP or HTTPS address or an absolute local file path.';return;}updateSettings({panic:{url}});$('#panic-url').value=url;feedback.textContent='Saved.';};
  $('#panic-close-others').onchange=event=>updateSettings({panic:{closeOthers:event.target.checked}});
  setExpanded($('#panic-close-explanation'),false);
  $('#panic-close-disclosure').onclick=event=>{
   const button=event.currentTarget,expanded=button.getAttribute('aria-expanded')!=='true';
   button.setAttribute('aria-expanded',String(expanded));setExpanded($('#panic-close-explanation'),expanded);
  };
  $('#test-panic').onclick=()=>callbacks.dataAction('test-panic');

  this.sync();
 }
 sync(){const $=this.$,panic=settings.panic;
  $('#panic-enabled').checked=panic.enabled;$('#panic-config-error').textContent=panic.enabled?panicConfigurationError(panic,settings.shortcuts.panic):'';$('#panic-close-others').checked=panic.closeOthers;$('#privacy-panic-key').textContent=formatBinding(settings.shortcuts.panic,isMac);this.action.setValue(panic.action);$('#test-panic').disabled=!panic.enabled||!!panicConfigurationError(panic,settings.shortcuts.panic);
  this.internal.setValue(panic.internalPage);setExpanded($('#panic-page').closest('.setting-row'),panic.action==='internal');
  setExpanded($('#panic-form'),['navigate','newTab'].includes(panic.action));if(document.activeElement!==$('#panic-url'))$('#panic-url').value=panic.url;
  setExpanded($('#panic-close-others').closest('.setting-row'),panic.action!=='close');
  $('#panic-close-help').hidden=panic.action!=='close';
  $('#panic-action-note').hidden=panic.action==='close';
  $('#panic-action-note').textContent={navigate:'Navigates the host tab directly, outside the proxy, without confirmation.',newTab:'Popup blockers may prevent this action, especially when a proxied page has focus.',close:'',home:'Returns to VOID III Home without leaving the application.',internal:'Switches to the selected VOID III page.'}[panic.action];

 }
 destroy(){this.dropdowns.forEach(widget=>widget.destroy());}
}

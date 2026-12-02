import { animateDialog } from './motion.js';
import { settings,setShortcut,isMac,updateSettings } from './settings.js';
import { shortcutActions,shortcutDefaults,presetShortcuts,shortcutPresetLabel,shortcutPresetPlan,keyBinding,formatBinding,reservedBinding,preserveTextEditing,editingEvent,typingBinding,shortcutConflict,validBinding } from './keys.js';
import { escapeHtml } from './utils.js';
import { showModal } from './components/modal.js';
let recorder;
export function isRecording(){return !!recorder;}
export function recordShortcut(action,onSaved=()=>{}) {
  const label=shortcutActions.find(([id])=>id===action)?.[1];if(!label||recorder)return;
  const previous=document.activeElement,dialog=document.createElement('dialog');dialog.className='modal shortcut-recorder';
  dialog.setAttribute('aria-label',`Change ${label} shortcut`);
  dialog.innerHTML=`<h2>${escapeHtml(label)}</h2><p>${action==='panic'?'Press a key or key combination.':'Press a key combination.'}</p><div class="recorded-key" aria-live="polite">Waiting for keys</div><p class="field-error" role="alert"></p><p class="control-note">Tab moves between controls. The host browser or operating system may intercept reserved keys.</p><div class="dialog-actions"><button class="primary-button" id="record-use-key" hidden>Use this key</button>${action==='panic'?'<button type="button" class="quiet-button" id="record-use-escape">Use Escape</button>':''}<button class="quiet-button" id="record-cancel">Cancel</button></div>`;
  document.body.append(dialog);animateDialog(dialog);dialog.showModal();recorder=dialog;
  let candidate,closing=false;const close=dialog.close.bind(dialog);dialog.close=value=>{closing=true;close(value);};
  const commit=binding=>{const conflict=setShortcut(action,binding);if(conflict)throw new Error(`Already used by ${shortcutActions.find(([id])=>id===conflict)?.[1]}. Choose another key.`);onSaved(reservedBinding(binding));dialog.close();};
  const confirm=binding=>{try{commit(binding);}catch(error){dialog.querySelector('.field-error').textContent=error.message;}};
  dialog.querySelector('#record-use-key').onclick=()=>confirm(candidate);
  const useEscape=dialog.querySelector('#record-use-escape');
  if(useEscape)useEscape.onclick=()=>confirm('Escape');
  const capture=event=>{
    if(closing)return;
    if(event.key==='Tab'&&!event.ctrlKey&&!event.altKey&&!event.metaKey)return;
    if(['Enter',' '].includes(event.key)&&event.target?.matches?.('button')&&!event.ctrlKey&&!event.altKey&&!event.metaKey)return;
    if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();dialog.close();return;}
    const binding=keyBinding(event);if(!binding)return;
    event.preventDefault();event.stopImmediatePropagation();
    dialog.querySelector('.recorded-key').textContent=formatBinding(binding,isMac);
    try {
      dialog.querySelector('#record-use-key').hidden=true;
      const conflict=shortcutConflict(settings.shortcuts,action,binding);if(conflict)throw new Error(`Already used by ${shortcutActions.find(([id])=>id===conflict)?.[1]}. Choose another key.`);
      if(!validBinding(binding,action==='panic'))throw new Error('Use a modifier with a key, or a function key.');
      if(action==='panic'&&typingBinding(binding)){candidate=binding;dialog.querySelector('.field-error').textContent='This key is also used for typing or navigation. Panic runs only outside editable fields and dialogs.';dialog.querySelector('#record-use-key').hidden=false;return;}
      commit(binding);
    }catch(error){dialog.querySelector('.field-error').textContent=error.message;}
  };
  window.addEventListener('keydown',capture,true);
  dialog.querySelector('.recorded-key').tabIndex=0;dialog.querySelector('.recorded-key').focus();
  dialog.querySelector('#record-cancel').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{window.removeEventListener('keydown',capture,true);recorder=null;dialog.remove();if(previous?.isConnected)previous.focus();},{once:true});
}
export function resetShortcut(action) {
  return setShortcut(action,null);
}
export async function applyShortcutPreset(){
 const preset=presetShortcuts(),plan=shortcutPresetPlan(settings.shortcuts,preset),label=id=>shortcutActions.find(([key])=>key===id)?.[1]||id;
 if(plan.conflicts.length){await showModal({title:'Shortcut conflicts',body:`<p>The preset conflicts with an existing shortcut. Change it before applying.</p><ul>${plan.conflicts.map(([a,b])=>`<li>${escapeHtml(label(a))} / ${escapeHtml(label(b))}</li>`).join('')}</ul>`,confirm:'OK',cancel:null});return false;}
 if(!await showModal({title:shortcutPresetLabel(isMac)+'?',body:`<p>Replace ${plan.changed.length} shortcut assignments? Focus Address Bar, Open Home and the Panic Key keep their current assignments. Some combinations may be intercepted by your browser or operating system.</p><div class="shortcut-preset-preview" data-scroll-area><dl class="shortcut-preset-content">${Object.entries(preset).map(([id,binding])=>`<div><dt>${escapeHtml(label(id))}</dt><dd>${escapeHtml(formatBinding(binding,isMac))}</dd></div>`).join('')}</dl></div>`,confirm:'Apply shortcuts'}))return false;
 // A remote update may arrive while the confirmation is open. Recheck conflicts.
 const latest=shortcutPresetPlan(settings.shortcuts,preset);if(latest.conflicts.length)return applyShortcutPreset();
 updateSettings({shortcuts:latest.next,shortcutPreset:'alt',shortcutCustomizations:[...new Set([...settings.shortcutCustomizations,...Object.keys(preset)])]});return true;
}
export async function resetAllShortcuts() {
  if(await showModal({title:'Reset keyboard shortcuts?',body:'<p>Restore the Duplicate Tab default and clear other assignments, including the Panic Key.</p>',confirm:'Reset shortcuts'})) {
    updateSettings({shortcuts:shortcutDefaults(isMac),shortcutPreset:null});
  }
}
export function dispatchKey(event,run) {
  if(recorder||event.defaultPrevented||event.repeat||preserveTextEditing(event)||document.querySelector('dialog[open]'))return;
  const binding=keyBinding(event);if(!binding)return;
  const action=Object.entries(settings.shortcuts).find(([,value])=>value===binding)?.[0];
  if(!action||action==='panic'&&(!settings.panic.enabled||editingEvent(event))||action==='duplicateTab'&&editingEvent(event))return;
  event.preventDefault();run(action);
}

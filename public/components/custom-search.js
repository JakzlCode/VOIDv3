import {saveSearchEngine} from '../settings.js';
import {searchEngines} from '../search.js';
import {loadTabIcon} from '../tab-identity.js';
import {escapeHtml} from '../utils.js';
import {animateDialog} from '../motion.js';
import {paintOptionIcon} from './dropdown.js';
import {icon} from '../icons.js';

let currentDialog;
export function openCustomSearchEngine({engine=null,anchor=document.activeElement}={}){
  if(currentDialog?.open){currentDialog.querySelector('input')?.focus();return Promise.resolve(null);}
  const dialog=document.createElement('dialog');dialog.className='modal custom-search-dialog';currentDialog=dialog;
  dialog.setAttribute('aria-labelledby','custom-search-heading');
  dialog.innerHTML=`<form class="custom-search-form" novalidate><h2 id="custom-search-heading">${engine?'Edit':'Add'} Search Engine</h2><div class="modal-body"><label class="custom-search-field" for="custom-search-name">Search engine name<input id="custom-search-name" name="name" maxlength="48" autocomplete="off" value="${escapeHtml(engine?.label||'')}" required></label><label class="custom-search-field" for="custom-search-url">Search URL<input id="custom-search-url" name="template" type="url" maxlength="2048" spellcheck="false" autocomplete="off" placeholder="https://example.com/search?q=[query]" value="${escapeHtml(engine?.template||'')}" required></label><div class="custom-search-help" id="custom-search-help"><p>Use [query] where the encoded search terms belong.</p><code>https://example.com/search?q=[query]</code></div>${!engine?.builtin?`<label class="custom-search-field" for="custom-search-shortcut">Optional shortcut<input id="custom-search-shortcut" name="shortcut" maxlength="12" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="my" value="${escapeHtml(engine?.shortcut||'')}"></label><p class="control-note">Type @my followed by a search to use the shortcut.</p>`:''}<label class="custom-search-field" for="custom-search-icon">Logo URL (optional)<input id="custom-search-icon" name="iconUrl" type="url" maxlength="2048" autocomplete="off" spellcheck="false" placeholder="https://example.com/favicon.ico" value="${escapeHtml(engine?.iconUrl||'')}"></label><div class="engine-logo-actions"><button type="button" class="quiet-button" id="upload-search-icon">${icon('image')}Upload image</button><button type="button" class="quiet-button" id="reset-search-icon">${icon('close')}Remove custom logo</button><input id="search-icon-file" type="file" accept="image/png,image/jpeg,image/svg+xml,image/x-icon,.ico" hidden></div><div class="engine-preview" aria-label="Search engine preview"><span class="dropdown-icon" aria-hidden="true"></span><div><strong id="engine-preview-name"></strong><code id="engine-preview-url"></code></div></div><p class="field-error" id="custom-search-error" role="alert" aria-live="polite"></p></div><div class="dialog-actions"><button class="quiet-button" type="button" data-custom-search-cancel>Cancel</button><button class="primary-button" type="submit">${engine?'Save':'Add'}</button></div></form>`;
  const $=selector=>dialog.querySelector(selector),error=$('#custom-search-error'),submit=$('[type=submit]'),urlInput=$('#custom-search-icon'),fileInput=$('#search-icon-file');
  let saved=null,iconData=engine?.iconData||null,uploadGeneration=0,previewTimer;
  const defaultIcon=searchEngines.find(item=>item.value===engine?.value)?.icon||null;
  function preview(){
    $('#engine-preview-name').textContent=$('#custom-search-name').value.trim()||'Search engine';$('#engine-preview-url').textContent=$('#custom-search-url').value.trim()||'https://example.com/search?q=[query]';
    let url;try{const parsed=new URL(urlInput.value.trim());if(['http:','https:'].includes(parsed.protocol)&&!parsed.username&&!parsed.password)url=parsed.href;}catch{}
    paintOptionIcon($('.engine-preview .dropdown-icon'),{icon:iconData||url||defaultIcon,glyph:'search'});
    $('#reset-search-icon').disabled=!iconData&&!urlInput.value;
  }
  $('#custom-search-url').setAttribute('aria-describedby','custom-search-help custom-search-error');
  $('#upload-search-icon').onclick=()=>fileInput.click();
  fileInput.onchange=async()=>{
    const file=fileInput.files[0];fileInput.value='';if(!file)return;const generation=++uploadGeneration;submit.disabled=true;error.textContent='';
    try{const data=await loadTabIcon(file);if(generation!==uploadGeneration||!dialog.open)return;iconData=data;urlInput.value='';preview();}catch(cause){if(generation===uploadGeneration&&dialog.open)error.textContent=cause.message;}finally{if(generation===uploadGeneration)submit.disabled=false;}
  };
  urlInput.oninput=()=>{uploadGeneration++;submit.disabled=false;iconData=null;clearTimeout(previewTimer);previewTimer=setTimeout(preview,400);};
  $('#reset-search-icon').onclick=()=>{uploadGeneration++;submit.disabled=false;iconData=null;urlInput.value='';preview();};
  $('form').onsubmit=event=>{
    event.preventDefault();if(submit.disabled)return;
    try{saved=saveSearchEngine({label:$('#custom-search-name').value,template:$('#custom-search-url').value,shortcut:$('#custom-search-shortcut')?.value||engine?.shortcut||'',iconUrl:urlInput.value,iconData},engine?.value);dialog.close('saved');}
    catch(cause){error.textContent=cause.message;}
  };
  $('[data-custom-search-cancel]').onclick=()=>dialog.close();
  dialog.addEventListener('input',event=>{error.textContent='';if(event.target!==urlInput){$('#engine-preview-name').textContent=$('#custom-search-name').value.trim()||'Search engine';$('#engine-preview-url').textContent=$('#custom-search-url').value;}});
  dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();}});
  const result=new Promise(resolve=>dialog.addEventListener('close',()=>{uploadGeneration++;clearTimeout(previewTimer);dialog.querySelectorAll('img').forEach(image=>{image.onerror=null;image.removeAttribute('src');});dialog.remove();if(currentDialog===dialog)currentDialog=null;const target=anchor?.isConnected?anchor:document.querySelector('#add-custom-search-engine,#search-engine .dropdown-trigger');target?.focus();resolve(saved);},{once:true}));
  document.body.append(dialog);preview();animateDialog(dialog);dialog.showModal();$('#custom-search-name').focus();return result;
}

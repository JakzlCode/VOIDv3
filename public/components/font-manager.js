import {fontOptions,fontDefaults} from '../fonts.js';
import {fontEvents,importedFontId,importFont,listImportedFonts,loadImportedFont,deleteImportedFont} from '../font-library.js';
import {settings,updateSettings} from '../settings.js';
import {escapeHtml} from '../utils.js';
import {showModal} from './modal.js';
import {openGoogleFontBrowser} from './google-font-browser.js';
export const fontManagerMarkup=()=>'<div id="font-manager" class="font-manager"><div class="font-manager-heading"><h3>Font Manager</h3><button type="button" class="quiet-button" data-browse-fonts aria-haspopup="dialog">Browse Fonts</button><button type="button" class="quiet-button" data-import-font>Import Font</button><input type="file" data-font-file accept=".woff2,.woff,.ttf,.otf" hidden><button type="button" class="quiet-button" data-default-font>Restore Default Font</button></div><div class="font-manager-list" data-scroll-area role="list" aria-label="Available fonts"></div><p class="field-error" data-font-error role="status"></p><p class="control-note">Installed and imported fonts are saved on this browser and origin. Other copies of this HTML file may have separate font storage.</p></div>';
export class FontManager {
 constructor(root){
  this.root=root;this.previews=new Set();this.signature='';this.alive=true;
  this.listen=()=>this.sync();fontEvents.addEventListener('change',this.listen);
  this.click=event=>this.action(event);root.addEventListener('click',this.click);
  root.querySelector('[data-font-file]').onchange=async event=>{
   const file=event.target.files[0];event.target.value='';if(!file)return;
   const button=root.querySelector('[data-import-font]');button.disabled=true;
   try{const font=await importFont(file);if(this.alive)this.status('Imported '+font.label+'.');}catch(error){if(this.alive)this.status(error.message);}finally{button.disabled=false;}
  };
  this.sync();listImportedFonts().catch(error=>{if(this.alive)this.status(error.message);});
 }
 status(message){this.root.querySelector('[data-font-error]').textContent=message;}
 sync(){
  if(!this.alive)return;const options=fontOptions(),signature=JSON.stringify(options.map(f=>[f.value,f.label,f.source,f.weight]));
  const rebuilt=signature!==this.signature;
  if(rebuilt){this.signature=signature;this.root.querySelector('.font-manager-list').innerHTML=options.map(font=>`<div class="font-manager-row" role="listitem" data-font-id="${font.value}"><div><strong>${escapeHtml(font.label)}</strong>${font.source==='google-fonts'?' <small class="font-browser-meta">Google Fonts · '+escapeHtml(font.weight.replace(' ','–'))+'</small>':''}<span class="font-sample" data-sample>Aa Bb 0123</span></div><div class="font-manager-actions">${font.imported?'<button class="quiet-button" data-font-action="preview">Preview</button>':''}<button class="quiet-button" data-font-action="select">Use Font</button>${font.imported?'<button class="quiet-button" data-font-action="delete">Delete</button>':''}</div></div>`).join('');}
  for(const [i,row] of this.root.querySelectorAll('[data-font-id]').entries()){
   const font=options[i],button=row.querySelector('[data-font-action=select]');
   if(rebuilt)row.querySelector('[data-sample]').style.fontFamily=font.imported&&!this.previews.has(font.value)?'system-ui':font.family;
   const selected=settings.appearance.font===font.value;
   if(button.disabled!==selected)button.disabled=selected;
   const label=selected?'Selected':'Use Font';
   if(button.textContent!==label)button.textContent=label;
  }
 }
 async action(event){
  const button=event.target.closest('button');if(!button)return;
  if(button.matches('[data-browse-fonts]')){this.closeBrowser=openGoogleFontBrowser();return;}
  if(button.matches('[data-import-font]')){this.root.querySelector('[data-font-file]').click();return;}
  if(button.matches('[data-default-font]')){updateSettings({appearance:{font:fontDefaults.font}});return;}
  const row=button.closest('[data-font-id]');if(!row)return;const id=row.dataset.fontId;
  button.disabled=true;
  try{
   if(button.dataset.fontAction==='delete'){
    if(!importedFontId(id))return;
    if(!await showModal({title:'Delete imported font?',body:'<p>Remove this font from this browser’s VOID III font storage? Other copies using the same storage may need to choose another font.</p>',confirm:'Delete',danger:true}))return;
    await deleteImportedFont(id);
    const look={};for(const key of ['font','addressFont'])if(settings.appearance[key]===id)look[key]=fontDefaults[key];
    if(Object.keys(look).length)updateSettings({appearance:look});
   }else{
    if(importedFontId(id)&&!await loadImportedFont(id))throw new Error('This font is unavailable in this browser’s storage. Import the original file again.');
    if(!this.alive)return;
    if(button.dataset.fontAction==='preview'){
     this.previews.add(id);row.querySelector('[data-sample]').style.fontFamily=fontOptions().find(font=>font.value===id).family;
    }else updateSettings({appearance:{font:id}});
   }
   if(this.alive)this.status('');
  }catch(error){if(this.alive)this.status(error.message);}
  finally{if(this.alive){button.disabled=false;this.sync();if(button.isConnected&&document.activeElement===document.body)button.focus({preventScroll:true});}}
 }
 destroy(){this.closeBrowser?.();this.alive=false;fontEvents.removeEventListener('change',this.listen);this.root.removeEventListener('click',this.click);}
}

import {Dropdown} from './dropdown.js';
import {inlineFontPreviews} from './inline-font-previews.js';
import {syncSliderControl} from '../slider-control.js';
import {animateDialog} from '../motion.js';
import {fontFamily,fonts} from '../fonts.js';
import {fontEvents,installCatalogFont,installedCatalogFont,listImportedFonts,loadImportedFont} from '../font-library.js';
import {filterGoogleFonts,googleFontCategories,getGoogleFonts,googleFontsRevision} from '../google-fonts-catalog.js';
import {downloadGoogleFont} from '../google-font-download.js';
import {settings,updateSettings} from '../settings.js';
import {escapeHtml} from '../utils.js';

const builtInFont=font=>fonts.find(entry=>entry.label===font.name);
const previewFamily='VOID-Google-Preview';
const previewSize={min:12,max:42,step:1,default:18,unit:'px',displayDefaultValue:true};
const previewStyle='"'+previewFamily+'", system-ui, sans-serif';

export function openGoogleFontBrowser(){
 const previous=document.activeElement;
 const dialog=document.createElement('dialog');
 const heading='font-browser-'+crypto.randomUUID();
 dialog.className='modal font-browser';
 dialog.setAttribute('aria-labelledby',heading);
 dialog.innerHTML=`<h2 id="${heading}">Browse Google Fonts</h2>
  <div class="font-browser-filters">
   <input type="search" placeholder="Find a font family" aria-label="Search font families" autofocus>
   <div data-font-category></div><div data-font-sort></div>
  </div>
  <div class="font-browser-filters font-preview-controls">
   <input type="text" maxlength="90" value="Aa Bb 0123" aria-label="Preview text">
   <div class="font-preview-size">
    <label for="${heading}-size">Preview size</label>
    <div class="slider-track"><input id="${heading}-size" type="range" min="${previewSize.min}" max="${previewSize.max}" step="${previewSize.step}" value="${previewSize.default}"></div>
    <output for="${heading}-size" data-preview-size></output>
   </div>
  </div>
  <div class="font-browser-list" tabindex="0" data-scroll-area role="list" aria-label="Google Fonts families"></div>
  <p class="font-browser-status control-note" role="status"></p>
  <div class="font-browser-pagination"><button type="button" class="quiet-button" data-font-prev>Previous</button><span role="status" data-font-page></span><button type="button" class="quiet-button" data-font-next>Next</button></div>
  <div class="dialog-actions"><button type="button" class="quiet-button" data-font-retry hidden>Reload Catalog</button><button type="button" class="quiet-button" data-font-revert hidden>Revert Preview</button><button type="button" class="quiet-button" data-font-done>Close</button></div>`;
 const search=dialog.querySelector('input[type=search]'),sampleText=dialog.querySelector('[aria-label="Preview text"]');
 const size=dialog.querySelector('input[type=range]'),output=dialog.querySelector('[data-preview-size]');
 let category='',sort='name';
 const filterChanged=()=>{page=0;render();};
 const categoryMenu=new Dropdown(dialog.querySelector('[data-font-category]'),{
  label:'Font category',value:category,options:[{value:'',label:'All categories'},...Object.entries(googleFontCategories).map(([value,label])=>({value,label}))],
  onChange:value=>{category=value;categoryMenu.setValue(value);filterChanged();},
 });
 const sortMenu=new Dropdown(dialog.querySelector('[data-font-sort]'),{
  label:'Sort fonts',value:sort,options:[{value:'name',label:'A to Z'},{value:'reverse',label:'Z to A'},{value:'installed',label:'Installed first'}],
  onChange:value=>{sort=value;sortMenu.setValue(value);filterChanged();},
 });
 const previousPage=dialog.querySelector('[data-font-prev]'),nextPage=dialog.querySelector('[data-font-next]'),pageLabel=dialog.querySelector('[data-font-page]'),retry=dialog.querySelector('[data-font-retry]');
 const list=dialog.querySelector('.font-browser-list'),status=dialog.querySelector('.font-browser-status');
 const revert=dialog.querySelector('[data-font-revert]');
 let preview,request,installing,installDownload,closed=false;
 let fontsById=new Map(),catalog=[],page=0;
 const pageSize=30;
 const registered=font=>builtInFont(font)||installedCatalogFont(font.id);
 const inline=inlineFontPreviews(list,{sampleText:()=>sampleText.value||'Aa Bb 0123',registered});
 function visiblePreview(){
  if(preview?.face)document.fonts.delete(preview.face);
  preview=null;
  document.documentElement.style.removeProperty('--preview-ui');
  revert.hidden=true;
 }
 function stopPreview(){
  request?.controller.abort();
  request=null;
  visiblePreview();
 }
 function syncRows(){
  for(const row of list.querySelectorAll('[data-google-font]')){
   const font=fontsById.get(row.dataset.googleFont),entry=registered(font),isPreviewing=preview?.font===font;
   const selected=!!entry&&settings.appearance.font===entry.value;
   row.querySelector('[data-font-installed]').textContent=builtInFont(font)?'Built in':entry?'Installed':'';
   const previewButton=row.querySelector('[data-font-online=preview]');
   previewButton.setAttribute('aria-pressed',String(isPreviewing));
   const action=row.querySelector('[data-font-online=install]');
   action.textContent=installing===font?'Installing…':selected?'Selected':entry?'Apply':'Install';
   action.disabled=!!installing||request?.font===font;
   action.setAttribute('aria-label',action.textContent+' '+font.name);
   action.setAttribute('aria-disabled',String(selected||action.disabled));
  }
 }
 function render(){
  const matches=filterGoogleFonts(catalog,search.value,category);
  if(sort==='reverse')matches.reverse();
  if(sort==='installed')matches.sort((a,b)=>Number(!!registered(b))-Number(!!registered(a)));
  const pages=Math.ceil(matches.length/pageSize);
  page=Math.max(0,Math.min(page,pages-1));
  previousPage.disabled=page===0;nextPage.disabled=page+1>=pages;
  pageLabel.textContent=pages?`Page ${page+1} of ${pages} · ${matches.length} families`:'';
  list.innerHTML=matches.length?matches.slice(page*pageSize,(page+1)*pageSize).map(font=>`<div class="font-browser-row" role="listitem" data-google-font="${font.id}">
   <div><strong>${escapeHtml(font.name)}</strong> <small data-font-installed></small>
    <div class="font-browser-meta">${font.categories.map(c=>googleFontCategories[c]).filter(Boolean).join(", ")} · ${font.weightLabel}${font.variable?" · Variable":""}${font.italic?" · Italic available":""} · <a href="${font.license}" target="_blank" rel="noopener noreferrer">${font.licenseLabel}</a></div>
    <span class="font-browser-sample" data-font-sample></span>
   </div>
   <div class="font-manager-actions"><button class="quiet-button" type="button" data-font-online="preview" aria-label="Preview ${escapeHtml(font.name)}">Preview</button><button class="quiet-button" type="button" data-font-online="install"></button></div>
  </div>`).join(''):'<p class="control-note">No fonts match this search.</p>';
  list.scrollTop=0;
  inline.observe([...list.querySelectorAll('[data-google-font]')].map(row=>({row,font:fontsById.get(row.dataset.googleFont),sample:row.querySelector('[data-font-sample]')})));
  syncRows();
 }
 function problem(error){
  return error instanceof TypeError?'Cannot reach Google Fonts. Check your connection and try again.':error.message;
 }
 async function getBytes(font,signal){
  return downloadGoogleFont(font,signal||AbortSignal.timeout(20000));
 }
 async function previewFont(font){
  request?.controller.abort();
  const active=new AbortController();
  const pending={font,controller:active};
  request=pending;
  syncRows();
  status.textContent='Loading '+font.name+' preview…';
  try{
   const entry=registered(font);
   let family,bytes,face;
   if(entry){
    if(entry.imported&&!await loadImportedFont(entry.value))throw new Error('The installed font is unavailable. Try installing it again.');
    family=fontFamily(entry.value);
   }else{
    bytes=preview?.font===font&&preview.bytes||await getBytes(font,AbortSignal.any([active.signal,AbortSignal.timeout(20000)]));
    if(active.signal.aborted)return;
    face=await new FontFace(previewFamily,bytes,{weight:font.weight}).load();
    family=previewStyle;
   }
   if(active.signal.aborted)return;
   visiblePreview();
   if(face)document.fonts.add(face);
   preview={font,family,bytes,face,installed:!!entry?.imported};
   document.documentElement.style.setProperty('--preview-ui',family);
   revert.hidden=false;
   status.textContent='Previewing '+font.name+'.';
   syncRows();
  }catch(error){
   if(!active.signal.aborted)status.textContent=problem(error);
  }finally{if(request===pending){request=null;syncRows();}}
 }
 async function installOrApply(font,button){
  let entry=registered(font);
  if(installing||entry?.value===settings.appearance.font)return;
  installing=font;
  syncRows();
  try{
   if(!entry){
    status.textContent='Installing '+font.name+'…';
    await listImportedFonts();
    entry=registered(font);
    if(!entry){
     installDownload=new AbortController();
     const bytes=preview?.font===font&&preview.bytes||await getBytes(font,AbortSignal.any([installDownload.signal,AbortSignal.timeout(20000)]));
     if(closed)return;
     await installCatalogFont(font,bytes);
    }
    if(!closed)status.textContent=font.name+' installed. Choose Apply to use it.';
   }else{
    if(entry.imported&&!await loadImportedFont(entry.value))throw new Error('The installed font is unavailable in this browser.');
    if(closed)return;
    stopPreview();
    updateSettings({appearance:{font:entry.value}});
    status.textContent='Using '+font.name+'.';
   }
  }catch(error){if(!closed)status.textContent=problem(error);}
  finally{installing=installDownload=null;if(!closed){syncRows();if(document.activeElement===document.body)button.focus({preventScroll:true});}}
 }
 async function loadCatalog(){
  retry.hidden=true;status.textContent='Loading Google Fonts catalog…';
  try{
   const families=await getGoogleFonts();
   if(closed)return;
   catalog=families;fontsById=new Map(families.map(font=>[font.id,font]));render();
   status.textContent=`Google Fonts snapshot · ${googleFontsRevision.slice(0,8)}. Font downloads require an internet connection.`;
  }catch{if(!closed){status.textContent='The bundled Google Fonts catalog is unavailable.';retry.hidden=false;}}
 }
 search.oninput=filterChanged;
 sampleText.oninput=inline.textChanged;
 size.oninput=()=>{
  syncSliderControl(size,output,previewSize,Number(size.value));
  list.style.setProperty('--font-preview-size',size.value+'px');
 };
 size.oninput();
 previousPage.onclick=()=>{page--;render();};
 nextPage.onclick=()=>{page++;render();};
 retry.onclick=loadCatalog;
 dialog.onclick=event=>{
  const button=event.target.closest('button');
  if(button===revert){stopPreview();status.textContent='Preview reverted.';syncRows();return;}
  if(button?.matches('[data-font-done]')){dialog.close();return;}
  const font=fontsById.get(button?.closest('[data-google-font]')?.dataset.googleFont);
  if(!font)return;
  if(button.dataset.fontOnline==='preview')void previewFont(font);
  if(button.dataset.fontOnline==='install')void installOrApply(font,button);
 };
 const catalogChanged=()=>{
  if(preview?.installed&&!registered(preview.font))stopPreview();
  inline.refresh();
  syncRows();
 };
 fontEvents.addEventListener('change',catalogChanged);
 const end=()=>{
  if(closed)return;closed=true;categoryMenu.destroy();sortMenu.destroy();inline.destroy();stopPreview();installDownload?.abort();fontEvents.removeEventListener('change',catalogChanged);
 };
 dialog.addEventListener('void-dialog-close',end,{once:true});
 dialog.addEventListener('close',()=>{end();dialog.remove();if(previous?.isConnected)previous.focus();},{once:true});
 document.body.append(dialog);
 animateDialog(dialog);
 dialog.showModal();void loadCatalog();
 listImportedFonts().catch(error=>{if(!closed)status.textContent=error.message;});
 return ()=>{if(dialog.open)dialog.close();};
}

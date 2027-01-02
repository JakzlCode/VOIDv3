import {releasePopupSize} from './components/popup-size.js';
import {registerPopover} from './components/popovers.js';
import {escapeHtml} from './utils.js';
import {icon} from './icons.js';
import {show,hide} from './motion.js';

import {settingDefinitions,isFavoritableSetting} from './setting-definitions.js';
export function starMarkup(definition,selected){return isFavoritableSetting(definition)?`<button type="button" class="icon-button setting-star" data-star-setting="${escapeHtml(definition.id)}" aria-pressed="${selected}" aria-label="${selected?'Unstar':'Star'} ${escapeHtml(definition.label)}" data-tooltip="${selected?'Remove from':'Add to'} Quick Access">${icon('star')}</button>`:'';}
export function syncStars(root,definitions,starred){for(const button of root.querySelectorAll('[data-star-setting]')){const def=definitions.find(item=>item.id===button.dataset.starSetting);if(!def)continue;const selected=starred.includes(def.id);button.setAttribute('aria-pressed',String(selected));button.setAttribute('aria-label',`${selected?'Unstar':'Star'} ${def.label}`);button.dataset.tooltip=`${selected?'Remove from':'Add to'} Quick Access`;}}
function placeSettingStar(node,control,definition,selected){
 if([...node.querySelectorAll('[data-star-setting]')].some(star=>star.dataset.starSetting===definition.id&&star.closest('.configurable-setting')===node))return;
 const label=node.querySelector(':scope > .setting-label > h2,:scope > h2,:scope > h3,:scope > label,:scope > div > h2,:scope > .custom-search-info > h3')||(node.matches('.shortcut-row')?node.querySelector(':scope > span'):null)||(node.matches('.tab-identity-actions')?control:null);
 if(!label)return;
 const badge=label.querySelector(':scope > .engine-default');badge?.remove();
 let name;
 if(label.matches('label,button')){name=document.createElement('span');label.before(name);name.append(label);}
 else{
  name=label;
  if(label.matches('h2,h3'))label.setAttribute('aria-label',label.textContent.trim());
  const text=document.createElement('span');text.className='setting-name-text';
  while(label.firstChild)text.append(label.firstChild);
  label.append(text);
 }
 name.classList.add('setting-name');name.dataset.settingName=definition.id;
 name.insertAdjacentHTML('beforeend',starMarkup(definition,selected));
 if(badge)name.append(badge);
}
function* settingTargets(root,section,definitions){
 for(const definition of definitions){
  const descriptors=[...(definition.section===section?[definition]:[]),...(definition.aliases||[]).filter(alias=>alias.section===section)];
  for(const descriptor of descriptors){
   const control=root.querySelector(descriptor.selector);
   if(!control)continue;
   const node=descriptor.self||definition.self?control:control.closest(descriptor.container||definition.container||'.setting-row,.url-setting,.data-action,.shortcut-row,.slider-row,.settings-group');
   if(node)yield {definition,control,node};
  }
 }
}
export function annotateSettings(root,section,definitions=settingDefinitions,starred=[]){
 for(const {definition,control,node} of settingTargets(root,section,definitions)){
  node.dataset.settingKey=definition.id;
  node.dataset.settingId=definition.id;
  node.classList.toggle('configurable-setting',isFavoritableSetting(definition));
  if(isFavoritableSetting(definition))placeSettingStar(node,control,definition,starred.includes(definition.id));
 }
 syncStars(root,definitions,starred);
}
export function describeSettings(sections,definitions,markup){
 const descriptions=new Map();
 const template=document.createElement('template');
 for(const [section] of sections){
  template.innerHTML=markup(section);
  for(const {definition,node} of settingTargets(template.content,section,definitions)){
   const notes=[...node.querySelectorAll(':scope > p,:scope > .setting-label > p,:scope > div > p')].map(note=>note.textContent);
   const description=[descriptions.get(definition.id),node.dataset.searchKeywords,...notes].filter(Boolean).join(' ');
   if(description)descriptions.set(definition.id,description);
  }
 }
 return descriptions;
}

const searchForms={
 animations:'animation',colors:'color',colours:'color',colour:'color',typeface:'font',typefaces:'font',
 fonts:'font',icons:'icon',tabs:'tab',bookmarks:'bookmark',settings:'setting',shortcuts:'shortcut',
 cookies:'cookie',rounding:'radius',requests:'request',speeds:'speed',styles:'style',popups:'popup',
 scrolling:'scroll',scrollbars:'scrollbar',menus:'menu',themes:'theme',buttons:'button',servers:'server',
};
export function searchWords(value){
 return String(value).replace(/\b[a-z][a-z\d]*(?:[A-Z][a-z\d]+)+\b/g,word=>word.replace(/([a-z\d])([A-Z])/g,'$1 $2')).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
  .match(/[\p{L}\p{N}]+/gu)?.map(word=>Object.hasOwn(searchForms,word)?searchForms[word]:word)||[];
}
const noise=new Set(['the','a','an','of','for','to','in','and']);
const words=value=>searchWords(value||'').filter(word=>!noise.has(word));
const phrase=terms=>terms.join(' ');
const indexes=new WeakMap();

function buildIndex(registry,details){
 return registry.map(entry=>{
  const title=words(entry.label);
  const aliases=(entry.searchAliases||'').split('|').map(words).filter(group=>group.length);
  const keywords=words(entry.keywords);
  const description=words([entry.description,details?.get(entry.id)].filter(Boolean).join(' '));
  return {entry,title,aliases:aliases.flat(),aliasPhrases:aliases.map(phrase),keywords,description,section:words(entry.sectionLabel)};
 });
}

function oneEdit(a,b){
 if(Math.abs(a.length-b.length)>1)return false;
 if(a.length>b.length)[a,b]=[b,a];
 let i=0;
 while(i<a.length&&a[i]===b[i])i++;
 if(a.length!==b.length)return a.slice(i)===b.slice(i+1);
 return a.slice(i+1)===b.slice(i+1)||
  (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
}
function matches(pool,term){
 return pool.includes(term)?2:term.length>=3&&pool.some(word=>word.startsWith(term))?1:0;
}
function relevance(item,terms,text){
 const {title,aliases,aliasPhrases,keywords,description,section}=item;
 if(phrase(title)===text)return 1000;
 if(terms.every(term=>matches(title,term)))return 500+terms.reduce((sum,term)=>sum+matches(title,term),0);
 if(aliasPhrases.includes(text))return 300;
 let score=0,fuzzy=0;
 for(const term of terms){
  const exact=Math.max(matches(title,term)*8,matches(aliases,term)*6,matches(keywords,term)*4,matches(description,term)*2,matches(section,term));
  if(exact){score+=exact;continue;}
  if(++fuzzy>1||term.length<4||![title,aliases,keywords].some(pool=>pool.some(word=>word.length>=4&&oneEdit(term,word))))return -1;
 }
 return fuzzy?Math.min(1,score/100+.1):score;
}
export function searchSettings(registry,query,details){
 const terms=words(String(query).slice(0,160)).slice(0,12);
 if(!terms.length)return [];
 let cached=indexes.get(registry);
 if(!cached||cached.details!==details){
  cached={details,items:buildIndex(registry,details)};
  indexes.set(registry,cached);
 }
 const text=phrase(terms);
 return cached.items.map(item=>({entry:item.entry,score:relevance(item,terms,text)}))
  .filter(item=>item.score>=0).sort((a,b)=>b.score-a.score).map(item=>item.entry);
}
export function settingsSearchMarkup(){return `<div class="settings-search" data-expanded="false"><div class="settings-search-field"><button type="button" id="toggle-settings-search" class="icon-button" aria-label="Open settings search" aria-expanded="false">${icon('search')}</button><input id="settings-search" tabindex="-1" type="search" role="combobox" aria-label="Search settings" aria-autocomplete="list" aria-haspopup="grid" aria-expanded="false" aria-controls="settings-search-results" autocomplete="off" spellcheck="false" placeholder="Search settings"><button type="button" id="clear-settings-search" class="icon-button" aria-label="Clear settings search" hidden>${icon('close')}</button></div><div id="settings-search-results" class="settings-search-results" role="grid" aria-label="Matching settings" hidden></div><span class="sr-only" id="settings-search-status" role="status" aria-live="polite"></span></div>`;}
export class SettingsSearch {
 constructor(header,registry,activate,{toggleStar=()=>{},starred=()=>[],describe}={}){
  this.host=header.querySelector('.settings-search');this.input=header.querySelector('#settings-search');this.toggle=header.querySelector('#toggle-settings-search');this.list=header.querySelector('#settings-search-results');this.clear=header.querySelector('#clear-settings-search');this.status=header.querySelector('#settings-search-status');Object.assign(this,{registry,activate,toggleStar,starred,describe,active:0,results:[]});
  this.toggle.onclick=()=>this.expand(true);this.toggle.onfocus=()=>{if(!this.suppressFocus)this.expand();};
  this.host.onpointerenter=event=>{this.hover=true;this.expand();if(event.pointerType==='mouse'&&document.activeElement===document.body){this.hoverFocused=true;this.input.focus({preventScroll:true});}};
  this.host.onpointerleave=()=>{this.hover=false;if(this.hoverFocused&&!this.input.value){this.input.blur();this.hoverFocused=false;}this.collapseIfIdle();};
  this.focusOut=event=>{if(!this.host.contains(event.relatedTarget))queueMicrotask(()=>this.collapseIfIdle());};this.host.addEventListener('focusout',this.focusOut);this.input.oninput=()=>{this.hoverFocused=false;this.update();};this.input.onfocus=()=>{this.expand();if(this.input.value.trim())this.update();};
  this.clear.onclick=()=>{this.input.value='';this.clear.hidden=true;this.dismiss();this.status.textContent='';this.input.focus();};
  this.host.onkeydown=event=>{
   if(event.isComposing)return;
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(this.input.getAttribute('aria-expanded')==='true'){this.dismiss();this.input.focus();}else{this.input.value='';this.clear.hidden=true;this.close();}return;}
   const row=event.target.closest('[data-result]');
   if(row&&['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();this.advance(event.key);const next=this.list.querySelectorAll('[data-result]')[this.active];(next?.querySelector(event.target.closest('[data-star-setting]')?'[data-star-setting]':'[data-search-open]')||next?.querySelector('[data-search-open]'))?.focus();return;}
   if(event.target!==this.input)return;
   if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)&&this.input.value.trim()){
    event.preventDefault();if(this.input.getAttribute('aria-expanded')!=='true')this.update();this.advance(event.key);
   }else if(event.key==='Enter'&&this.input.getAttribute('aria-expanded')==='true'){event.preventDefault();this.pick(this.active);}
  };
  this.list.onpointermove=event=>{if(event.target.closest('[data-star-setting]'))return;const row=event.target.closest('[data-result]');if(row){this.active=Number(row.dataset.result);this.highlight(false);}};
  this.list.onclick=event=>{const star=event.target.closest('[data-star-setting]');if(star){event.stopPropagation();this.toggleStar(star.dataset.starSetting);return;}const row=event.target.closest('[data-result]');if(row)this.pick(Number(row.dataset.result));};
 }
 expand(focus=false){this.host.dataset.expanded='true';this.toggle.setAttribute('aria-expanded','true');this.input.tabIndex=0;if(focus){this.hoverFocused=false;this.input.focus({preventScroll:true});}}
 close(){this.dismiss();this.host.dataset.expanded='false';this.toggle.setAttribute('aria-expanded','false');this.input.tabIndex=-1;this.suppressFocus=true;this.toggle.focus({preventScroll:true});this.suppressFocus=false;}
 collapseIfIdle(){if(!this.input.value&&!this.hover&&!this.host.contains(document.activeElement)){this.host.dataset.expanded='false';this.toggle.setAttribute('aria-expanded','false');this.input.tabIndex=-1;}}
 advance(key){if(!this.results.length)return;this.active=key==='Home'?0:key==='End'?this.results.length-1:(this.active+(key==='ArrowDown'?1:-1)+this.results.length)%this.results.length;this.highlight();}
 update(){
  this.clear.hidden=!this.input.value;this.active=0;
  if(!this.input.value.trim()){this.results=[];this.dismiss();this.status.textContent='';return;}
  this.results=searchSettings(this.registry,this.input.value,this.describe?.());
  this.expand();
  this.list.innerHTML=this.results.length?this.results.map((entry,index)=>`<div class="settings-search-option" role="row" id="setting-result-${index}" data-result="${index}" data-setting-id="${escapeHtml(entry.id)}" aria-selected="false"><div role="gridcell"><button type="button" data-search-open="${index}" aria-label="Open ${escapeHtml(entry.label)}"><span>${escapeHtml(entry.label)}</span></button></div><div role="gridcell">${starMarkup(entry,this.starred().includes(entry.id))}</div><div role="gridcell" class="settings-search-category"><small>${escapeHtml(entry.sectionLabel)}</small></div></div>`).join(''):'<p class="settings-search-empty">No settings found</p>';
  this.list.classList.toggle('settings-search-no-results',!this.results.length);
  if(this.list.hidden)releasePopupSize(this.list);
  show(this.list);this.releasePopover??=registerPopover(this.list,this.host,restore=>{this.dismiss();this.hoverFocused=false;if(restore)this.input.focus({preventScroll:true});this.collapseIfIdle();});this.input.setAttribute('aria-expanded','true');this.status.textContent=this.results.length?`${this.results.length} settings found`:'No settings found';this.highlight(false);
 }
 highlight(scroll=true){if(!this.results.length){this.input.removeAttribute('aria-activedescendant');return;}for(const row of this.list.querySelectorAll('[data-result]'))row.setAttribute('aria-selected',String(Number(row.dataset.result)===this.active));const current=this.list.querySelectorAll('[data-result]')[this.active];this.input.setAttribute('aria-activedescendant',current.id);if(scroll)current.scrollIntoView({block:'nearest'});}
 sync(registry){this.registry=registry;syncStars(this.list,registry,this.starred());}
 pick(index){const entry=this.results[index];if(!entry)return;this.input.value='';this.clear.hidden=true;this.dismiss();this.status.textContent='';this.activate(entry);this.collapseIfIdle();}
 dismiss(){this.releasePopover?.();this.releasePopover=null;hide(this.list);this.input.setAttribute('aria-expanded','false');this.input.removeAttribute('aria-activedescendant');}
 destroy(){this.dismiss();this.host.removeEventListener('focusout',this.focusOut);}
}

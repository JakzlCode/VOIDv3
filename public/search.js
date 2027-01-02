import {safeSiteIcon} from './site-icons.js';
const customIcons=new Map();
const customIconKey=engine=>`${new URL(engine.template.replaceAll('[query]','')).origin}\n${engine.iconUrl||''}`;
export const searchEngines = [
  {value:'bing',label:'Bing',icon:'/assets/search/bing.ico',url:'https://www.bing.com/search',parameter:'q'},
  {value:'duckduckgo',label:'DuckDuckGo',icon:'/assets/search/duckduckgo.ico',url:'https://duckduckgo.com/',parameter:'q'},
  {value:'duckduckgo-html',label:'DuckDuckGo HTML',icon:'/assets/search/duckduckgo.ico',url:'https://html.duckduckgo.com/html/',parameter:'q',note:'A lightweight alternative with fewer features that may load faster.'},
  {value:'google',label:'Google',icon:'/assets/tab-icons/google.png',url:'https://www.google.com/search',parameter:'q'},
  {value:'brave',label:'Brave',icon:'/assets/search/brave.png',url:'https://search.brave.com/search',parameter:'q'},
];
export const ADD_CUSTOM_SEARCH='__add-custom-search__';
export const MAX_CUSTOM_SEARCH_ENGINES=24;
const customId=/^custom-[a-z\d_-]{1,64}$/i;
export const defaultSearchTemplate=engine=>`${engine.url}?${engine.parameter}=[query]`;
export function validateSearchTemplate(value){
  const template=String(value??'').trim();
  if(!template)throw new Error('Enter a search URL.');
  if(template.length>2048||/[\u0000-\u0020\u007f]/.test(template))throw new Error('Enter a valid search URL without spaces.');
  if(!template.includes('[query]'))throw new Error('Include [query] where the search terms belong.');
  let url;try{url=new URL(template.replaceAll('[query]','VOIDSEARCHQUERY'));}catch{throw new Error('Enter a valid HTTP or HTTPS search URL.');}
  if(!['https:','http:'].includes(url.protocol)||!url.hostname||url.username||url.password)throw new Error('Use an HTTP or HTTPS search URL without credentials.');
  if(url.hostname.toLowerCase().includes('voidsearchquery'))throw new Error('Place [query] in the URL path, query, or fragment.');
  return template;
}
function validateEngineFields(value,others,editingId){
  const label=String(value?.label??value?.name??'').trim();
  if(!label)throw new Error('Enter a search engine name.');
  if(label.length>48||/[\u0000-\u001f\u007f]/.test(label))throw new Error('Use a name of 48 characters or fewer.');
  const remaining=others.filter(item=>item.value!==editingId);
  if(remaining.some(item=>String(item.label).toLocaleLowerCase()===label.toLocaleLowerCase()))throw new Error('A search engine already uses that name.');
  const template=validateSearchTemplate(value?.template),shortcut=String(value?.shortcut??'').trim().toLowerCase();
  if(shortcut&&!/^[a-z\d][a-z\d_-]{0,11}$/.test(shortcut))throw new Error('Use up to 12 letters, numbers, hyphens, or underscores for the shortcut.');
  if(shortcut&&remaining.some(item=>item.shortcut===shortcut))throw new Error('That search shortcut is already in use.');
  const iconUrl=String(value?.iconUrl??'').trim();
  if(iconUrl){let url;try{url=new URL(iconUrl);}catch{}if(iconUrl.length>2048||/[\u0000-\u0020\u007f]/.test(iconUrl)||!url||!['https:','http:'].includes(url.protocol)||url.username||url.password)throw new Error('Use an HTTP or HTTPS icon URL without credentials.');}
  const iconData=value?.iconData;if(iconData&&!safeSiteIcon(iconData))throw new Error('Choose a valid uploaded search engine image.');
  return {label,template,shortcut,...(iconUrl?{iconUrl}:{}),...(iconData?{iconData}:{}),...(value?.enabled===false?{enabled:false}:{})};
}
export function normalizeSearchEngineOverrides(value={}){
  const result={};if(!value||typeof value!=='object'||Array.isArray(value))return result;
  const requested=searchEngines.map(engine=>({value:engine.value,label:typeof value[engine.value]?.label==='string'?value[engine.value].label.trim():engine.label}));
  for(const engine of searchEngines){
    const saved=value[engine.value];if(!saved||typeof saved!=='object'||Array.isArray(saved))continue;
    const reserved=[...searchEngines,...requested].filter(item=>engine.value==='duckduckgo-html'||item.value!=='duckduckgo-html');
    try{const fields=validateEngineFields({...saved,label:saved.label??engine.label,template:engine.value==='duckduckgo'&&saved.template==='https://html.duckduckgo.com/html/?q=[query]'?defaultSearchTemplate(engine):saved.template??defaultSearchTemplate(engine)},reserved,engine.value);result[engine.value]=fields;}catch{if(saved.enabled===false)result[engine.value]={enabled:false};}
  }
  return result;
}
export function validateCustomSearchEngine(value,engines=[],editingId=null,overrides={}){
  const label=String(value?.label??value?.name??'').trim();
  const legacyLabel=editingId&&engines.some(engine=>engine.value===editingId&&engine.label===label);
  const reserved=legacyLabel?searchEngines.filter(engine=>engine.value!=='duckduckgo-html'):searchEngines;
  const renamed=reserved.map(engine=>({...engine,...overrides[engine.value]}));
  return validateEngineFields(value,[...reserved,...renamed,...engines],editingId);
}
export function normalizeCustomSearchEngines(value,overrides={}){
  const result=[];
  for(const item of Array.isArray(value)?value:[]){
    if(result.length>=MAX_CUSTOM_SEARCH_ENGINES)break;
    if(!item||!customId.test(item.value||'')||result.some(engine=>engine.value===item.value))continue;
    // Profiles could already contain a user-created HTML engine with this name.
    const reserved=searchEngines.filter(engine=>engine.value!=='duckduckgo-html');
    const renamed=reserved.map(engine=>({...engine,...overrides[engine.value]}));
    try{result.push({value:item.value,...validateEngineFields(item,[...reserved,...renamed,...result],null)});}catch{}
  }
  return result;
}
export function normalizeSearchConfiguration(custom=[],overrides={}){
  const searchEngineOverrides=normalizeSearchEngineOverrides(overrides),customSearchEngines=normalizeCustomSearchEngines(custom,searchEngineOverrides);
  // Imported or older profiles must always leave an enabled destination.
  if(!searchEngines.some(engine=>searchEngineOverrides[engine.value]?.enabled!==false)&&!customSearchEngines.some(engine=>engine.enabled!==false))delete searchEngineOverrides.bing.enabled;
  return {customSearchEngines,searchEngineOverrides};
}
export function allSearchEngines(custom=[],overrides={}){
  const normalized=normalizeSearchConfiguration(custom,overrides);
  return [...searchEngines.map(engine=>{
    const saved=normalized.searchEngineOverrides[engine.value]||{},resolved={...engine,template:defaultSearchTemplate(engine),...saved,builtin:true};
    return {...resolved,enabled:resolved.enabled!==false,icon:resolved.iconData||(!resolved.iconUrl?engine.icon:null)};
  }),...normalized.customSearchEngines.map(engine=>({...engine,builtin:false,enabled:engine.enabled!==false,icon:engine.iconData||null}))];
}
export const availableSearchEngines=(custom=[],overrides={})=>allSearchEngines(custom,overrides).filter(engine=>engine.enabled);
export function searchEnginePresentation(engine){
  const cached=customIcons.get(engine.value),customIcon=cached&&cached.key===customIconKey(engine)?cached.data:null;
  return {value:engine.value,label:engine.label,engine:true,icon:engine.icon||customIcon,glyph:'search'};
}
export function searchEngineOptions(custom=[],includeAdd=true,overrides={}){
  const options=availableSearchEngines(custom,overrides).map(searchEnginePresentation);
  if(includeAdd)options.push({value:ADD_CUSTOM_SEARCH,label:'Add Custom Search Engine…',action:true,glyph:'plus'});
  return options;
}
export function cacheSearchIcon(custom,id,value,overrides={}){
  const engines=availableSearchEngines(custom,overrides),engine=engines.find(engine=>engine.value===id),data=safeSiteIcon(value);if(!engine||engine.iconData||!data)return false;
  const key=customIconKey(engine),previous=customIcons.get(id);if(previous?.key===key&&previous.data===data)return false;
  customIcons.set(id,{key,data});for(const id of customIcons.keys())if(!engines.some(engine=>engine.value===id))customIcons.delete(id);return true;
}
export function searchIconRequests(custom=[],overrides={}){return availableSearchEngines(custom,overrides).filter(engine=>!engine.iconData&&(!engine.builtin||engine.iconUrl)).map(engine=>({id:engine.value,url:new URL(engine.template.replaceAll('[query]','')).origin+'/',iconUrl:engine.iconUrl||''}));}
export function searchUrl(query,engine='bing',custom=[],overrides={}){
  const engines=availableSearchEngines(custom,overrides),selected=engines.find(item=>item.value===engine)||engines[0];
  return selected.template.replaceAll('[query]',encodeURIComponent(query));
}
export function shortcutSearch(input,custom=[],overrides={}){
  const match=/^@([a-z\d][a-z\d_-]{0,11})\s+(.+)$/is.exec(String(input).trim());if(!match)return null;
  const engine=availableSearchEngines(custom,overrides).find(item=>item.shortcut===match[1].toLowerCase());return engine?{engine:engine.value,query:match[2]}:null;
}

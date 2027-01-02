import {defaultLogLimit,normalizeLogLimit} from './log-retention.js';
import {transportConfig} from './transport-config.js';
import {normalizeAccentColors} from './accent-colors.js';
import {panicDestination} from './panic-destination.js';
import {schedulingConfig} from './request-budget.js';
import {normalizeQuickSettingsOrder} from './quick-settings-order.js';
import {normalizeContextMenus} from './context-menu-settings.js';
import {defaultSidebar,normalizeSidebar} from './sidebar.js';
import {readInstanceAppearance,saveInstanceAppearance,mergeInstanceAppearance} from './instance-appearance.js';
import {defaultRelayConfig,normalizeRelayConfig} from './relay-config.js';
import {normalizeLogoChoice} from './logo-variants.js';
import {normalizeElasticity,normalizeBouncebackStrength} from './elasticity.js';
import {scrollingDefaults} from './scroll-geometry.js';
import {validFavoriteId,contextMenuOptions} from './setting-definitions.js';
import { defaultTabAppearance,normalizeTabAppearance } from './tab-identity.js';
import { storage } from './persistence.js';
import { fontDefaults,validFont } from './fonts.js';
import { availableSearchEngines,normalizeSearchConfiguration,allSearchEngines,searchEngines,validateCustomSearchEngine,MAX_CUSTOM_SEARCH_ENGINES } from './search.js';
import { shortcutDefaults, previousShortcutDefaults, legacyShortcuts, detectPlatform, validBinding, shortcutConflict } from './keys.js';
import { defaultTokens,normalizeTokens } from './design-tokens.js';
export const platform=detectPlatform();
export const isMac=platform==='mac';
const choices=(value,allowed,fallback)=>allowed.includes(value)?value:fallback;
const bool=(value,fallback)=>typeof value==='boolean'?value:fallback;
export function safeUrl(value) {
  try {const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:null;}catch{return null;}
}
export function saveStartupUrl(value){const url=safeUrl(value.trim());if(!url)throw new Error('Enter a full HTTP or HTTPS URL without credentials.');return updateSettings({homeUrl:url});}
export function defaultSettings(mac=isMac) {
  return {logFollow:true,logLimit:defaultLogLimit,logWidth:410,autoUpdates:true,extensions:{},transport:transportConfig(),version:5,sharedPreferencesVersion:1,autoSyncSettings:true,autoOpenBlank:false,showFullUrl:true,contextMenuLayout:{},quickSettingsOrder:normalizeQuickSettingsOrder(),shortcutPreset:null,relays:defaultRelayConfig(),requestScheduling:schedulingConfig(),starredSettings:[],shortcutCustomizations:[],startup:'homepage',homeUrl:'https://example.com/',newTab:'home',confirmClose:true,confirmBeforeLeaving:false,contextMenuBehavior:'interface',saveSession:false,scrollingWarningDismissed:false,
    sidebar:defaultSidebar(),addressToolsExpanded:true,lastSettingsSection:'general',tabsOrientation:'vertical',bookmarksOrientation:'horizontal',showBookmarks:true,
    newWindowTabs:true,searchEngine:'bing',customSearchEngines:[],searchEngineOverrides:{},addressSearch:true,searchNewTab:false,
    appearance:{holidayMode:false,pressFeedback:'highlight',popupBlur:true,theme:'purple',logo:'auto',accent:'#9b6dff',...fontDefaults,...scrollingDefaults,pageScrollbarsConfigured:false,pageScrollbarsReviewNeeded:false,motion:true,customAccent:null,customAccents:[],...defaultTokens()},shortcuts:shortcutDefaults(mac),panic:{enabled:false,action:'navigate',url:'',internalPage:'void://home',closeOthers:false},tabAppearance:defaultTabAppearance()};
}
export function migrateSettings(saved={},legacyAppearance={},mac=isMac) {
  if(!saved||typeof saved!=='object')saved={};
  const defaults=defaultSettings(mac), legacy=!saved.version, look=saved.appearance||legacyAppearance;
  const pageConfigured=look.pageScrollbarsConfigured===true,ambiguousPage=(saved.version||0)<5&&look.pageScrollbars===true&&!pageConfigured;
  const font=legacy?({system:'sf',mono:'jetbrains'}[look.font]||look.font):look.font;
  const bindings={...defaults.shortcuts};
  const oldBindings=legacyShortcuts(mac),previousDefaults=previousShortcutDefaults(mac);
  const inheritedDefaults=(saved.version||0)<3?oldBindings:previousDefaults,hasInheritedTable=Object.keys(inheritedDefaults).every(action=>Object.hasOwn(saved.shortcuts||{},action));
  const customized=new Set(),customizedIds=Array.isArray(saved.shortcutCustomizations)?saved.shortcutCustomizations:[];
  for(const [action,value] of Object.entries(saved.shortcuts||{})) if(action in bindings&&validBinding(value,action==='panic')) {
    if((saved.version||0)<4&&hasInheritedTable&&!customizedIds.includes(action)&&action!=='panic'&&value===inheritedDefaults[action])continue;
    bindings[action]=value;if(customizedIds.includes(action)||value!==null&&value!==defaults.shortcuts[action])customized.add(action);
  }
  const used=new Set();
  for(const action of [...customized,...Object.keys(bindings).filter(key=>!customized.has(key))]) {
    const value=bindings[action];
    if(value&&used.has(value)){
      bindings[action]=null;
    }
    if(bindings[action])used.add(bindings[action]);
  }
  const tokens=normalizeTokens(look),lastAnimationSpeed=Number(look.lastAnimationSpeed)>0?Math.max(10,Math.min(150,Math.round(Number(look.lastAnimationSpeed)/10)*10)):tokens.animationSpeed||defaults.appearance.animationSpeed;
  if(look.motion===false)tokens.animationSpeed=0;
  const startup=choices(saved.startup,['homepage','newtab','restore','home'],saved.restoreTabs===true?'restore':'homepage');
  const {customSearchEngines,searchEngineOverrides}=normalizeSearchConfiguration(saved.customSearchEngines,saved.searchEngineOverrides);
  const enabledEngines=availableSearchEngines(customSearchEngines,searchEngineOverrides);
  return {...defaults,logFollow:bool(saved.logFollow,true),logLimit:normalizeLogLimit(saved.logLimit),logWidth:Number.isInteger(saved.logWidth)?Math.max(310,Math.min(960,saved.logWidth)):410,autoUpdates:bool(saved.autoUpdates,true),extensions:saved.extensions&&typeof saved.extensions==='object'&&!Array.isArray(saved.extensions)?structuredClone(saved.extensions):{},transport:transportConfig(saved.transport),autoSyncSettings:bool(saved.autoSyncSettings,true),autoOpenBlank:bool(saved.autoOpenBlank,false),showFullUrl:bool(saved.showFullUrl,true),contextMenuLayout:normalizeContextMenus(saved.contextMenuLayout),quickSettingsOrder:normalizeQuickSettingsOrder(saved.quickSettingsOrder),shortcutPreset:choices(saved.shortcutPreset,['primary','alt'],null),relays:normalizeRelayConfig(saved.relays),requestScheduling:schedulingConfig(saved.requestScheduling),starredSettings:[...new Set((Array.isArray(saved.starredSettings)?saved.starredSettings:[]).filter(validFavoriteId))].slice(0,150),startup,homeUrl:safeUrl(saved.homeUrl)||defaults.homeUrl,newTab:saved.newTab==='blank'?'blank':'home',
    sidebar:normalizeSidebar(saved.sidebar),addressToolsExpanded:bool(saved.addressToolsExpanded,true),lastSettingsSection:choices(saved.lastSettingsSection,['general','appearance','browsing','shortcuts','privacy','advanced','about'],'general'),
    tabsOrientation:choices(saved.tabsOrientation,['vertical','horizontal'],'vertical'),bookmarksOrientation:choices(saved.bookmarksOrientation,['horizontal','vertical'],'horizontal'),showBookmarks:bool(saved.showBookmarks,true),
    confirmClose:bool(saved.confirmClose,true),confirmBeforeLeaving:bool(saved.confirmBeforeLeaving,defaults.confirmBeforeLeaving),contextMenuBehavior:choices(saved.contextMenuBehavior,contextMenuOptions.map(([value])=>value),defaults.contextMenuBehavior),saveSession:startup==='restore'||bool(saved.saveSession,saved.restoreTabs===true),scrollingWarningDismissed:bool(saved.scrollingWarningDismissed,false),
    newWindowTabs:bool(saved.newWindowTabs,true),customSearchEngines,searchEngineOverrides,searchEngine:choices(saved.searchEngine,enabledEngines.map(x=>x.value),saved.searchEngine==='startpage'?(enabledEngines.find(x=>x.value==='duckduckgo')||enabledEngines[0]).value:enabledEngines[0].value),
    addressSearch:bool(saved.addressSearch,true),searchNewTab:bool(saved.searchNewTab,false),
    appearance:{holidayMode:bool(look.holidayMode,false),pressFeedback:choices(look.pressFeedback,['highlight','scale'],'highlight'),popupBlur:bool(look.popupBlur,defaults.appearance.popupBlur),theme:choices(look.theme,['purple','midnight','light'],'purple'),logo:normalizeLogoChoice(look.logo),accent:/^#[\da-f]{6}$/i.test(look.accent||'')?look.accent.toLowerCase():defaults.appearance.accent,
      customAccents:normalizeAccentColors(look.customAccents,look.customAccent,look.accent),
      customAccent:normalizeAccentColors(look.customAccents,look.customAccent,look.accent).at(-1)||null,
      font:validFont(font)?font:fontDefaults.font,addressFont:validFont(look.addressFont)?look.addressFont:fontDefaults.addressFont,...tokens,lastAnimationSpeed,customScrollbars:bool(look.customScrollbars,true),elasticScrolling:bool(look.elasticScrolling,true),elasticity:normalizeElasticity(look.elasticity),bouncebackStrength:normalizeBouncebackStrength(look.bouncebackStrength),pageScrollbars:!ambiguousPage&&bool(look.pageScrollbars,false),pageScrollbarsConfigured:pageConfigured,pageScrollbarsReviewNeeded:!pageConfigured&&(ambiguousPage||look.pageScrollbarsReviewNeeded===true),motion:tokens.animationSpeed>0},
    shortcutCustomizations:[...customized],shortcuts:bindings,panic:{enabled:bool(saved.panic?.enabled,false)&&!!bindings.panic,action:choices(saved.panic?.action,['navigate','newTab','close','home','internal'],'navigate'),url:panicDestination(saved.panic?.url)||'',internalPage:choices(saved.panic?.internalPage,['void://home','void://settings/general','void://settings/appearance','void://settings/browsing'],'void://home'),closeOthers:bool(saved.panic?.closeOthers,false)},tabAppearance:normalizeTabAppearance(saved.tabAppearance)};
}
// sessionStorage belongs to this top-level browsing context and survives its reloads.
const privateKey='void-iii:private-settings:v1';
function privateSettings(){try{const value=JSON.parse(globalThis.sessionStorage?.getItem(privateKey)||'null');return value?.autoSyncSettings===false?value:null;}catch{return null;}}
function leavePrivateStore(){try{globalThis.sessionStorage?.removeItem(privateKey);}catch{}}
export function writeSettingsSnapshot(value){
 const old=value.autoSyncSettings===false?privateSettings():storage.read('settings',null);
 value={...preserveExtra(old,value),appearance:preserveExtra(old?.appearance,value.appearance)};
 if(value.autoSyncSettings!==false)return storage.write('settings',value);
 try{globalThis.sessionStorage.setItem(privateKey,JSON.stringify(value));return true;}catch{return false;}
}
const saved=privateSettings()||storage.read('settings',{});
// Keep fields introduced by later builds out of the active runtime and sync packets.
// They survive round trips on disk without acquiring control over this build.
function preserveExtra(saved,current){
 if(!saved||typeof saved!=='object'||Array.isArray(saved))return current;
 const extra=Object.entries(saved).filter(([k])=>!Object.hasOwn(current,k)&&!['__proto__','constructor','prototype','applicationVersion','restoreTabs'].includes(k));
 return {...Object.fromEntries(extra),...current};
}
export const settings=migrateSettings(mergeInstanceAppearance(saved,saved.sharedPreferencesVersion===1?null:readInstanceAppearance()),storage.read('appearance',{}));
saveInstanceAppearance(settings);
const listeners=new Set();
export function subscribeSettings(listener){listeners.add(listener);return()=>listeners.delete(listener);}
export function updateSettings(change,{source}={}) {
  const next={...settings,...change,sidebar:{...settings.sidebar,...change.sidebar},appearance:{...settings.appearance,...change.appearance},shortcuts:{...settings.shortcuts,...change.shortcuts},panic:{...settings.panic,...change.panic},tabAppearance:{...settings.tabAppearance,...change.tabAppearance}};
  if(change.appearance?.customAccent&&!Object.hasOwn(change.appearance,'customAccents')&&!String(source).startsWith('sync'))next.appearance.customAccents=normalizeAccentColors([...settings.appearance.customAccents,change.appearance.customAccent],null,null);
  const look=change.appearance||{};
  if(Object.hasOwn(look,'animationSpeed')){next.appearance.motion=Number(look.animationSpeed)>0;if(next.appearance.motion&&!Object.hasOwn(look,'lastAnimationSpeed'))next.appearance.lastAnimationSpeed=Number(look.animationSpeed);else if(!Object.hasOwn(look,'lastAnimationSpeed')&&settings.appearance.animationSpeed>0)next.appearance.lastAnimationSpeed=settings.appearance.animationSpeed;}
  else if(Object.hasOwn(look,'motion')){if(!look.motion){if(settings.appearance.animationSpeed>0)next.appearance.lastAnimationSpeed=settings.appearance.animationSpeed;next.appearance.animationSpeed=0;}else next.appearance.animationSpeed=settings.appearance.lastAnimationSpeed||defaultTokens().animationSpeed;}
  if(Object.hasOwn(change.appearance||{},'pageScrollbars')&&!Object.hasOwn(change.appearance||{},'pageScrollbarsConfigured')){next.appearance.pageScrollbarsConfigured=true;next.appearance.pageScrollbarsReviewNeeded=false;}
  if(change.startup==='restore')next.saveSession=true;
  if(change.saveSession===false&&next.startup==='restore')next.startup='newtab';
  const rejoining=settings.autoSyncSettings===false&&next.autoSyncSettings===true;
  Object.assign(settings,migrateSettings(next));
  // The synchronizer must read the current shared copy before any private values could replace it.
  const persisted=rejoining||source==='sync-rejoin'?true:writeSettingsSnapshot(settings);
  if(rejoining)leavePrivateStore();
  saveInstanceAppearance(settings);
  for(const listener of listeners)listener(settings,{source});
  return persisted;
}
export function setShortcut(action,binding) {
  if(!validBinding(binding,action==='panic')||!Object.hasOwn(settings.shortcuts,action))throw new Error(action==='panic'?'Choose a key or key combination.':'Use a modifier with a key, or a function key.');
  const conflict=shortcutConflict(settings.shortcuts,action,binding);
  if(conflict)return conflict;
  updateSettings({shortcuts:{[action]:binding},shortcutCustomizations:[...new Set([...settings.shortcutCustomizations,action])]});return null;
}
export function saveCustomSearchEngine(value,editingId=null){
  if(editingId&&!settings.customSearchEngines.some(item=>item.value===editingId))throw new Error('This custom search engine no longer exists.');
  if(!editingId&&settings.customSearchEngines.length>=MAX_CUSTOM_SEARCH_ENGINES)throw new Error(`Keep up to ${MAX_CUSTOM_SEARCH_ENGINES} custom search engines. Remove one before adding another.`);
  const engine={value:editingId||`custom-${crypto.randomUUID()}`,...validateCustomSearchEngine({...value,...(editingId?{enabled:settings.customSearchEngines.find(engine=>engine.value===editingId).enabled}:{})},settings.customSearchEngines,editingId,settings.searchEngineOverrides)};
  const customSearchEngines=editingId?settings.customSearchEngines.map(item=>item.value===editingId?engine:item):[...settings.customSearchEngines,engine];
  updateSettings({customSearchEngines,...(!editingId?{searchEngine:engine.value}:{})});return engine;
}
export function deleteCustomSearchEngine(value){
  const enabled=availableSearchEngines(settings.customSearchEngines,settings.searchEngineOverrides);if(enabled.length===1&&enabled[0].value===value)throw new Error('Keep at least one search engine enabled.');
  updateSettings({customSearchEngines:settings.customSearchEngines.filter(item=>item.value!==value),starredSettings:settings.starredSettings.filter(id=>id!==`browsing.engine.${value}`)});
}
export function saveSearchEngine(value,editingId=null){
  if(!searchEngines.some(engine=>engine.value===editingId))return saveCustomSearchEngine(value,editingId);
  const current=allSearchEngines(settings.customSearchEngines,settings.searchEngineOverrides).find(engine=>engine.value===editingId);
  const fields=validateCustomSearchEngine({...value,enabled:current.enabled},settings.customSearchEngines,editingId,settings.searchEngineOverrides);
  updateSettings({searchEngineOverrides:{...settings.searchEngineOverrides,[editingId]:fields}});return {value:editingId,...fields};
}
export function setSearchEngineEnabled(id,enabled){
  const engines=allSearchEngines(settings.customSearchEngines,settings.searchEngineOverrides),engine=engines.find(engine=>engine.value===id);if(!engine)throw new Error('This search engine no longer exists.');
  if(!enabled&&engine.enabled&&engines.filter(engine=>engine.enabled).length===1)throw new Error('Keep at least one search engine enabled.');
  if(engine.builtin)updateSettings({searchEngineOverrides:{...settings.searchEngineOverrides,[id]:{...settings.searchEngineOverrides[id],enabled}}});
  else updateSettings({customSearchEngines:settings.customSearchEngines.map(engine=>engine.value===id?{...engine,enabled}:engine)});
}
export function restoreSearchEngine(id){
  if(!searchEngines.some(engine=>engine.value===id))return;const overrides={...settings.searchEngineOverrides};delete overrides[id];updateSettings({searchEngineOverrides:overrides});
}
export function restoreBuiltInSearchEngines(){updateSettings({searchEngineOverrides:{}});}
export function resetSettings() {
  if(settings.autoSyncSettings)storage.remove('appearance');
  const autoSyncSettings=settings.autoSyncSettings;
  Object.assign(settings,defaultSettings(),{autoSyncSettings});writeSettingsSnapshot(settings);saveInstanceAppearance(settings);
  for(const listener of listeners)listener(settings);
}
if(writeSettingsSnapshot(settings)&&settings.autoSyncSettings&&saved.version!==4)storage.remove('appearance');

export function toggleStarredSetting(id){if(!validFavoriteId(id))return;updateSettings({starredSettings:settings.starredSettings.includes(id)?settings.starredSettings.filter(value=>value!==id):[...settings.starredSettings,id]});}

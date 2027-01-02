import {VERSION} from './version.js';
import {normalizeBookmarks} from './bookmarks.js';
import {storage} from './persistence.js';
import {migrateSettings,updateSettings,settings,writeSettingsSnapshot} from './settings.js';
import {safeUrl} from './settings.js';
export function exportProfile(settings,bookmarks,tabs){
 const value={application:'VOID III',version:1,applicationVersion:VERSION,settings:{...settings,transport:undefined,relays:undefined,extensions:undefined},bookmarks,tabs:{tabs:tabs.tabs.map(({url})=>({url})),activeIndex:tabs.tabs.findIndex(t=>t.id===tabs.activeId)}};
 const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='void-iii-profile.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function validateProfile(value){
 if(!['VOID III',atob('bmZtcw==')].includes(value?.application)||value.version!==1||!value.settings||!Array.isArray(value.bookmarks))throw new Error('Choose a VOID III profile export.');
 return {settings:migrateSettings(value.settings),bookmarks:normalizeBookmarks(value.bookmarks),tabs:{tabs:(Array.isArray(value.tabs?.tabs)?value.tabs.tabs:[]).slice(0,30).filter(item=>safeUrl(item?.url)||/^void:\/\/(home|newtab|settings(?:\/[a-z]+)?)$/.test(item?.url)).map(({url})=>({url})),activeIndex:Number.isInteger(value.tabs?.activeIndex)?value.tabs.activeIndex:0}};
}
export function saveProfile(profile){
 const keys=['bookmarks','tabs'],before=Object.fromEntries(keys.map(key=>[key,storage.read(key,null)]));
 // Import into the active preference store without changing this instance's sync choice.
 const imported={...profile.settings,relays:settings.relays,extensions:settings.extensions,transport:settings.transport,autoSyncSettings:settings.autoSyncSettings};
 if(!keys.every(key=>storage.write(key,profile[key]))||!writeSettingsSnapshot(imported)){
  for(const key of keys)before[key]===null?storage.remove(key):storage.write(key,before[key]);
  throw new Error('Browser storage is unavailable. The profile cannot be saved.');
 }
 updateSettings(imported,{source:'profile'});
}

import test from 'node:test';import assert from 'node:assert/strict';
import {defaultSettings,migrateSettings,settings,updateSettings,toggleStarredSetting,setShortcut} from '../public/settings.js';
import {previousShortcutDefaults,legacyShortcuts,validBinding,shortcutDefaults} from '../public/keys.js';
import {settingDefinitions,validSettingId,validFavoriteId,isFavoritableSetting} from '../public/setting-definitions.js';
import {Bookmarks,normalizeBookmarks} from '../public/bookmarks.js';
import {validateProfile} from '../public/profile.js';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQYQAAAAASUVORK5CYII=';
test('fresh shortcuts are empty and migrations preserve explicit custom bindings and all other preferences',()=>{
 for(const mac of [true,false])assert(Object.entries(defaultSettings(mac).shortcuts).every(([id,value])=>value===(id==='duplicateTab'?'Alt+KeyD':null)));
 const old=migrateSettings({version:3,shortcuts:{...previousShortcutDefaults(),reload:'Control+Shift+KeyY',panic:'F8'},panic:{enabled:true,action:'home'},tabAppearance:{preset:'word',icon:'word',title:'Word'},appearance:{theme:'midnight'}});assert.equal(old.shortcuts.newTab,null);assert.equal(old.shortcuts.reload,'Control+Shift+KeyY');assert.equal(old.shortcuts.panic,'F8');assert.equal(old.panic.enabled,true);assert.equal(old.tabAppearance.title,'Word');assert.equal(old.appearance.theme,'midnight');assert.deepEqual(migrateSettings(old),old);
 const explicit=migrateSettings({version:3,shortcuts:{newTab:'Alt+KeyT'},shortcutCustomizations:['newTab']});assert.equal(explicit.shortcuts.newTab,'Alt+KeyT');assert.equal(migrateSettings({version:3,shortcuts:{newTab:'Alt+KeyT'}}).shortcuts.newTab,'Alt+KeyT');assert(Object.entries(migrateSettings({shortcutCustomizations:12}).shortcuts).every(([id,value])=>value===(id==='duplicateTab'?'Alt+KeyD':null)));
 const legacy=migrateSettings({version:2,shortcuts:{...legacyShortcuts(true),reload:'Alt+KeyR'}},{},true);assert.equal(legacy.shortcuts.newTab,null);assert.equal(legacy.shortcuts.reload,'Alt+KeyR');assert.deepEqual(shortcutDefaults(),defaultSettings().shortcuts);
});
test('Panic accepts single keys, optional combinations and clearing without weakening ordinary shortcut validation',()=>{
 for(const binding of ['KeyP','F8','Escape','Backspace','Alt+KeyP','Control+Shift+KeyP'])assert(validBinding(binding,true),binding);
 assert.equal(validBinding('KeyP'),false);assert.equal(validBinding('Meta+Shift+KeyP',true),false);assert.equal(validBinding(null),true);
 const before=structuredClone(settings);try{assert.equal(setShortcut('panic','KeyP'),null);assert.equal(setShortcut('newTab','Alt+KeyP'),null);assert.equal(setShortcut('panic','Alt+KeyP'),'newTab');assert.equal(settings.shortcuts.panic,'KeyP');setShortcut('panic',null);assert.equal(settings.shortcuts.panic,null);}finally{updateSettings(before);}
});
test('stable setting IDs and favorites normalize corrupt data and survive profile exports',()=>{
 assert.equal(new Set(settingDefinitions.map(def=>def.id)).size,settingDefinitions.length);assert(settingDefinitions.every(def=>validSettingId(def.id)));
 const result=migrateSettings({starredSettings:['privacy.panic','privacy.panic','appearance.theme','invalid','<bad>']});assert.deepEqual(result.starredSettings,['privacy.panic','appearance.theme']);assert.deepEqual(validateProfile({application:'VOID III',version:1,settings:result,bookmarks:[]}).settings.starredSettings,result.starredSettings);
 const before=structuredClone(settings);try{updateSettings({starredSettings:[]});toggleStarredSetting('appearance.theme');assert.deepEqual(settings.starredSettings,['appearance.theme']);toggleStarredSetting('appearance.theme');assert.deepEqual(settings.starredSettings,[]);toggleStarredSetting('bad');assert.deepEqual(settings.starredSettings,[]);}finally{updateSettings(before);}
});
test('favorite eligibility excludes information and section headings while retaining configurable controls',()=>{
 const excluded=['advanced.proxy','advanced.diagnostics','about.credits','about.inspiration','about.typography','about.components','appearance.tabCloaking','browsing.searchEngines','browsing.bookmarks'];
 const retained=['appearance.theme','appearance.accent','browsing.searchEngine','appearance.showBookmarks','privacy.panic','privacy.panic.enabled','shortcut.panic','appearance.tabPreset','privacy.aboutBlank','privacy.profile','browsing.engine.google'];
 for(const id of excluded){assert(validSettingId(id));assert.equal(validFavoriteId(id),false,id);assert.equal(isFavoritableSetting(settingDefinitions.find(def=>def.id===id)),false,id);}
 for(const id of retained)assert(validFavoriteId(id),id);
 const saved={starredSettings:[...excluded,...retained],appearance:{theme:'midnight'},showBookmarks:false};
 const clean=migrateSettings(saved);assert.deepEqual(clean.starredSettings,retained);assert.equal(clean.appearance.theme,'midnight');assert.equal(clean.showBookmarks,false);
 assert.deepEqual(validateProfile({application:'VOID III',version:1,settings:saved,bookmarks:[]}).settings.starredSettings,retained);
 const before=structuredClone(settings);try{updateSettings({starredSettings:retained});for(const id of excluded)toggleStarredSetting(id);assert.deepEqual(settings.starredSettings,retained);}finally{updateSettings(before);}
});
test('bookmarks preserve IDs, order and safe icons while editing, reordering and exporting',()=>{
 const oldStorage=globalThis.localStorage,map=new Map();globalThis.localStorage={getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};
 try{const bookmarks=new Bookmarks();bookmarks.items=[];const first=bookmarks.add('https://example.com/','First',{iconData:png}),second=bookmarks.add('https://example.org/','Second');bookmarks.edit(first.id,{title:'Updated',url:'https://example.com/new'});assert.equal(bookmarks.items[0].id,first.id);assert.equal(bookmarks.items[0].iconData,png);bookmarks.move(second.id,0);assert.equal(bookmarks.items[0].id,second.id);assert.throws(()=>bookmarks.edit(first.id,{url:'javascript:alert(1)'}));const loaded=new Bookmarks();assert.deepEqual(loaded.items,bookmarks.items);const profile=validateProfile({application:'VOID III',version:1,settings:defaultSettings(),bookmarks:bookmarks.items});assert.deepEqual(profile.bookmarks,bookmarks.items);bookmarks.remove(first.id);assert.equal(bookmarks.items.length,1);
 const clean=normalizeBookmarks([{id:'same',url:'https://example.com/',iconData:'data:image/svg+xml,<svg/>'},{id:'same',url:'https://example.org/'}]);assert.notEqual(clean[0].id,clean[1].id);assert.equal(clean[0].iconData,undefined);}finally{if(oldStorage===undefined)delete globalThis.localStorage;else globalThis.localStorage=oldStorage;}
});

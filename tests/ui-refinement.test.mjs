import assert from 'node:assert/strict';
import test from 'node:test';
import {addressDisplay} from '../public/address-display.js';
import {TabManager} from '../public/tabs.js';
import {Navigation} from '../public/navigation.js';
import {normalizeContextMenus,arrangeContextMenu,menuAction} from '../public/context-menu-settings.js';
import {defaultSettings,migrateSettings} from '../public/settings.js';
import {automaticBlankLaunch} from '../public/privacy.js';
import {sharedPreferences} from '../public/appearance-sync.js';
import {tabHistory} from '../public/tab-history.js';

test('startup and URL defaults migrate independently and are shared preferences',()=>{
 const defaults=defaultSettings();
 assert.equal(defaults.autoOpenBlank,false);assert.equal(defaults.showFullUrl,true);
 const value=migrateSettings({autoOpenBlank:true,showFullUrl:false,contextMenuLayout:{tabs:{hidden:['duplicate']}}});
 assert.equal(value.autoOpenBlank,true);assert.equal(value.showFullUrl,false);
 assert.deepEqual(migrateSettings(JSON.parse(JSON.stringify(value))),value);
 for(const key of ['autoOpenBlank','showFullUrl','contextMenuLayout'])assert.deepEqual(sharedPreferences(value)[key],value[key]);
});

test('automatic popup launch runs only when enabled and outside about:blank, with a blocked fallback',()=>{
 let count=0,warning='';
 const hooks={href:'file:///VOID-III.html',open(){count++;throw new Error('Browser blocked the new tab');},blocked:message=>{warning=message;}};
 assert(!automaticBlankLaunch(false,hooks));
 assert(!automaticBlankLaunch(true,{...hooks,href:'about:blank'}));
 assert.equal(count,0);
 assert(!automaticBlankLaunch(true,hooks));assert.equal(count,1);assert.match(warning,/blocked/);
 assert(automaticBlankLaunch(true,{...hooks,open(){count++;}}));assert.equal(count,2);
 const memory=new Map(),session={getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)};
 assert(!automaticBlankLaunch(true,{...hooks,session}));assert.equal(count,3);
 assert(!automaticBlankLaunch(true,{...hooks,session}));assert.equal(count,3);
 assert(!automaticBlankLaunch(false,{...hooks,session}));
 assert(automaticBlankLaunch(true,{...hooks,session,open(){count++;}}));assert.equal(count,4);
});

test('URL preview separates components without modifying the editing value or hiding host distinctions',()=>{
 assert.deepEqual(addressDisplay('https://www.example.com:8443/a%20b?q=1#part'),{prefix:'https://',primary:'www.example.com:8443/a%20b',suffix:'?q=1#part'});
 assert.deepEqual(addressDisplay('https://example.com.evil.invalid/?q=x#part',false),{prefix:'',primary:'example.com.evil.invalid',suffix:''});
 assert.equal(addressDisplay('https://example.com/?#').suffix,'?#');
 assert.equal(addressDisplay('void://settings/general',false).primary,'settings/general');
 assert.equal(addressDisplay('void://appearance',false).primary,'settings/appearance');
 assert.equal(addressDisplay('void://home',false).primary,'home');
 assert.deepEqual(addressDisplay('void://settings/general'),{prefix:'void://',primary:'settings/general',suffix:''});
 assert.deepEqual(addressDisplay('void://appearance'),{prefix:'void://',primary:'appearance',suffix:''});
 assert.equal(addressDisplay('http://www.example.test:8080/a/?q=2#part',false).primary,'www.example.test:8080/a/');
 for(const value of ['about:blank','void://invalid','https://example.com@invalid.test/a','example?'])assert.equal(addressDisplay(value,false).primary,value);
});

test('website duplication and closed-tab restoration keep safe independent metadata and the intended index',()=>{
 const manager=new TabManager(),a=manager.create('https://example.com/a'),b=manager.create('https://example.com/b');
 a.history=['https://example.com/older',a.url,'https://example.com/forward'];a.index=1;a.title='Known title';
 const duplicate=manager.duplicate(a);
 assert.notEqual(a.id,duplicate.id);assert.equal(manager.tabs.indexOf(duplicate),manager.tabs.indexOf(a)+1);
 assert.equal(duplicate.title,a.title);assert.deepEqual(duplicate.restoreHistory,{addresses:a.history,index:1});
 duplicate.restoreHistory.addresses[0]='https://example.com/independent';assert.equal(a.history[0],'https://example.com/older');
 manager.close(a.id);manager.move(b.id,0);const reopened=manager.reopen();
 assert.equal(manager.tabs.indexOf(reopened),1);assert.equal(reopened.title,'Known title');
 assert.equal(tabHistory(['javascript:alert(1)',a.url],1,a.url),null);
});

test('all internal Settings routes and reopened instances use one tab identity',()=>{
 const manager=new TabManager(),navigation=new Navigation(manager,{send(){}},()=>{},()=>{});
 navigation.go('void://settings/appearance');
 const first=manager.active;
 navigation.go('void://settings/about',manager.tabs[0]);
 assert.equal(manager.active.id,first.id);assert.equal(first.url,'void://settings/about');
 assert.equal(manager.duplicate(first),null);
 assert.equal(manager.create('void://settings/advanced').id,first.id);
 manager.close(first.id);const next=manager.openSettings('void://settings/browsing');
 assert.notEqual(next.id,first.id);assert.equal(manager.reopen(),next);
 assert.equal(manager.tabs.filter(tab=>tab.url.startsWith('void://settings/')).length,1);
});

test('context menus reorder only available trusted callbacks, preserve required items and reset to defaults',()=>{
 const preferences=normalizeContextMenus({tabs:{order:['settings','newTab','duplicate','unknown','settings'],hidden:['newTab','duplicate','unknown']},bogus:{hidden:['newTab']}});
 assert(!preferences.bogus);
 const given=[menuAction('newTab',()=>{}),menuAction('duplicate',()=>{}),menuAction('settings',()=>{}),menuAction('openImage',()=>{})];
 const filtered=arrangeContextMenu('tabs',given,preferences).filter(item=>!item.separator);
 assert.deepEqual(filtered.map(item=>item.id),['settings','newTab']);
 assert.equal(filtered[0].action,given[2].action);
 assert.deepEqual(arrangeContextMenu('tabs',given,{}).filter(item=>!item.separator).map(item=>item.id),['newTab','duplicate','settings']);
});

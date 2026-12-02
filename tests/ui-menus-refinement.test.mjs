import test from 'node:test';
import assert from 'node:assert/strict';
import {arrangeContextMenu,menuSequence,menuDivider as line,normalizeContextMenus,menuCommands} from '../public/context-menu-settings.js';
import {insertAt} from '../public/components/reorder-list.js';
import {normalizeQuickSettingsOrder,quickSettingsOrder} from '../public/quick-settings-order.js';
import {defaultSettings,migrateSettings} from '../public/settings.js';
import {sharedPreferences} from '../public/appearance-sync.js';
import {searchEngines} from '../public/search.js';

test('tab defaults put New Tab immediately before Duplicate Tab and keep remaining groups in order',()=>{
 const defaults=['newTab','duplicate','mute','volume',line,'tabEarlier','tabLater',line,'back','forward','reload',line,'home','settings','copyPage',line,'bookmarkBar','bookmarkPage',line,'close','reopen','closeOthers','closeAll'];
 assert.deepEqual(menuSequence('tabs',defaultSettings().contextMenuLayout.tabs),defaults);
 assert.deepEqual(normalizeContextMenus({tabs:{sequence:defaults}}),{});
 const internal=menuCommands('tabs').filter(item=>item.id!=='duplicate');
 assert.deepEqual(arrangeContextMenu('tabs',internal,{}).map(item=>item.id||line),defaults.filter(id=>id!=='duplicate'));
});

test('legacy menu preferences migrate with their order, hidden items and separators',()=>{
 const legacy={tabs:{order:['settings','duplicate','back','newTab'],hidden:['duplicate','newTab']}};
 const migrated=normalizeContextMenus(legacy);
 assert.deepEqual(migrated.tabs.sequence,menuSequence('tabs',legacy.tabs));
 assert.equal(migrated.tabs.sequence[0],'settings');
 assert(!migrated.tabs.sequence.includes('duplicate'));
 assert(migrated.tabs.sequence.includes('newTab'));
 assert.deepEqual(normalizeContextMenus(migrated),migrated);
 const hiddenOnly=normalizeContextMenus({tabs:{hidden:['mute']}});
 assert.deepEqual(hiddenOnly.tabs.sequence.slice(0,12),['duplicate','volume',line,'tabEarlier','tabLater',line,'back','forward','reload',line,'newTab','home']);
});

test('custom dividers are reusable and normalized after runtime context filtering',()=>{
 const saved=normalizeContextMenus({tabs:{sequence:[line,'duplicate',line,line,'unknown','settings',line,'copyPage',line,'newTab',line,'duplicate']}});
 assert.deepEqual(saved.tabs.sequence,['duplicate',line,'settings',line,'copyPage',line,'newTab']);
 const commands=menuCommands('tabs').filter(item=>!['settings','copyPage'].includes(item.id));
 assert.deepEqual(arrangeContextMenu('tabs',commands,saved).map(item=>item.id||line),['duplicate',line,'newTab']);
 assert(menuSequence('tabs',{sequence:[]}).includes('newTab'));
});

test('keyboard and pointer insertions share before-drop indexing and settings migration fills new controls',()=>{
 assert.deepEqual(insertAt(['a','b','c'],'a',3,0),['b','c','a']);
 assert.deepEqual(insertAt(['a','c'],'b',1),['a','b','c']);
 const order=normalizeQuickSettingsOrder(['motion','motion','incorrect','theme']);
 assert.deepEqual(order,['motion',...quickSettingsOrder.filter(id=>id!=='motion')]);
 assert.deepEqual(defaultSettings().quickSettingsOrder,quickSettingsOrder);
 assert.deepEqual(sharedPreferences(migrateSettings({quickSettingsOrder:order})).quickSettingsOrder,order);
 const brave=searchEngines.find(item=>item.value==='brave');
 assert.equal(brave.label,'Brave');assert.equal(brave.url,'https://search.brave.com/search');
});

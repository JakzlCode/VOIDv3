import test from 'node:test';
import assert from 'node:assert/strict';
import {pageScrollLifecycle} from '../standalone/page-scroll-lifecycle.js';
import {migrateSettings,defaultSettings,settings,updateSettings} from '../public/settings.js';
import {pageScrollingPreferences} from '../public/page-scrolling-preferences.js';

test('disabled websites neither compile nor install scrolling code; opt-in installs once and disabling cleans up',()=>{
 let compiled=0,created=0,updated=0,destroyed=0,reported=0;
 const bridge=pageScrollLifecycle(undefined,source=>{assert.equal(source,'trusted host source');compiled++;return config=>{assert.equal(config.enabled,true);created++;return{update(){updated++;},destroy(){destroyed++;}}};},()=>reported++);
 assert.equal(bridge.update(undefined),false);assert.equal(bridge.update({enabled:false},'trusted host source'),false);assert.equal(compiled,0);assert.equal(created,0);
 assert(bridge.update({enabled:true},'trusted host source'));assert.equal(compiled,1);assert.equal(created,1);assert(bridge.update({enabled:true}));assert.equal(updated,1);
 assert.equal(bridge.update({enabled:false}),false);assert.equal(destroyed,1);assert(bridge.update({enabled:true}));assert.equal(created,2);assert.equal(compiled,1);bridge.destroy();assert.equal(destroyed,2);assert.equal(reported,3);
});
test('a browser that rejects late installation retains original scrolling without throwing',()=>{
 const bridge=pageScrollLifecycle(undefined,()=>{throw new Error('Browser policy blocked compilation');});assert.equal(bridge.update({enabled:true},'source'),false);assert.equal(bridge.update({enabled:false}),false);bridge.destroy();
});
test('website defaults migrate ambiguous old enablement safely while preserving explicit and unrelated preferences',()=>{
 assert.equal(defaultSettings().appearance.customScrollbars,true);assert.equal(defaultSettings().appearance.pageScrollbars,false);assert.equal(pageScrollingPreferences().enabled,false);
 const old=migrateSettings({version:4,appearance:{pageScrollbars:true,customScrollbars:false,theme:'midnight',elasticity:140},showBookmarks:false});
 assert.equal(old.version,5);assert.equal(old.appearance.pageScrollbars,false);assert.equal(old.appearance.pageScrollbarsReviewNeeded,true);assert.equal(old.appearance.customScrollbars,false);assert.equal(old.appearance.theme,'midnight');assert.equal(old.appearance.elasticity,140);assert.equal(old.showBookmarks,false);assert.deepEqual(migrateSettings(old),old);
 assert.equal(migrateSettings({version:4,appearance:{pageScrollbars:false}}).appearance.pageScrollbars,false);
 assert.equal(migrateSettings({version:4,appearance:{pageScrollbars:true,pageScrollbarsConfigured:true}}).appearance.pageScrollbars,true);
 assert.equal(migrateSettings({version:5,appearance:{pageScrollbars:true}}).appearance.pageScrollbars,true);
 const before=structuredClone(settings);try{updateSettings(old);updateSettings({appearance:{pageScrollbars:true}});assert.equal(settings.appearance.pageScrollbars,true);assert.equal(settings.appearance.pageScrollbarsConfigured,true);assert.equal(settings.appearance.pageScrollbarsReviewNeeded,false);assert.equal(settings.appearance.theme,'midnight');assert.equal(migrateSettings(JSON.parse(JSON.stringify(settings))).appearance.pageScrollbars,true);}finally{updateSettings(before);}
});

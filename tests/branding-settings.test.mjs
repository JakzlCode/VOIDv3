import test from 'node:test';
import assert from 'node:assert/strict';
import {migrateSettings,settings,updateSettings,saveStartupUrl} from '../public/settings.js';
import {validateProfile} from '../public/profile.js';
import {normalizeTabAppearance} from '../public/tab-identity.js';
test('font migration preserves the general font and keeps address fonts independent in legacy profiles',()=>{
 for(const theme of ['purple','midnight','light']){
  const old=migrateSettings({appearance:{theme,font:'manrope'},starredSettings:['appearance.font']});
  assert.equal(old.appearance.font,'manrope');assert.equal(old.appearance.addressFont,'jetbrains');
  const saved=migrateSettings({...old,appearance:{...old.appearance,addressFont:'roboto'}});
  const profile=validateProfile({application:'VOID III',version:1,settings:saved,bookmarks:[]});
  assert.equal(profile.settings.appearance.font,'manrope');assert.equal(profile.settings.appearance.addressFont,'roboto');assert.deepEqual(profile.settings.starredSettings,['appearance.font']);
  assert.equal(migrateSettings({appearance:{font:'bad',addressFont:'inter'}}).appearance.font,'sf');
  assert.equal(migrateSettings({appearance:{font:'inter',addressFont:'bad'}}).appearance.addressFont,'jetbrains');
 }
});
test('original and Quick Access startup forms share URL validation without losing other preferences',()=>{
 const before=structuredClone(settings);
 try{for(const url of ['javascript:alert(1)','file:///tmp/a','https://user:password@example.com'])assert.throws(()=>saveStartupUrl(url),/HTTP/);assert.equal(settings.homeUrl,before.homeUrl);saveStartupUrl(' https://example.org/path?q=a%20b#section ');assert.equal(settings.homeUrl,'https://example.org/path?q=a%20b#section');assert.equal(settings.appearance.font,before.appearance.font);}finally{updateSettings(before);}
});
test('restored public branding migrates the previous default and accepts older profiles',()=>{
 const previous=String.fromCharCode(110,102,109,115);
 assert.equal(normalizeTabAppearance({preset:'default',title:previous,icon:'default'}).title,'VOID III');
 assert.equal(normalizeTabAppearance({preset:'default',title:'VOID III',icon:'default'}).title,'VOID III');
 assert.equal(normalizeTabAppearance({preset:'custom',title:'VOID III',icon:'default'}).title,'VOID III');
 for(const application of ['VOID III',previous])assert(validateProfile({application,version:1,settings:{},bookmarks:[]}));
});

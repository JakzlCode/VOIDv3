import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultSettings, migrateSettings } from '../public/settings.js';
import { sharedPreferences } from '../public/appearance-sync.js';
import { validFavoriteId } from '../public/setting-definitions.js';
import {TabManager} from '../public/tabs.js';

test('exit confirmation defaults to off for new and older settings', () => {
  assert.equal(defaultSettings().confirmBeforeLeaving,false);
  assert.equal(migrateSettings({version:5,confirmClose:true}).confirmBeforeLeaving,false);
  assert.equal(migrateSettings({confirmBeforeLeaving:'true'}).confirmBeforeLeaving,false);
});

test('website count includes loading and error tabs and excludes internal views',()=>{
 const tabs=new TabManager(),home=tabs.active;
 const settings=tabs.openSettings('void://settings/general');
 assert.equal(tabs.websiteCount,0);
 const loading=tabs.create('https://example.com/');
 loading.loading=true;
 assert.equal(tabs.websiteCount,1);
 const failed=tabs.create('https://example.org/');
 failed.error='Connection failed';
 assert.equal(tabs.websiteCount,2);
 home.title='Looks like a website';
 failed.title='Home';
 assert.equal(tabs.websiteCount,2);
 home.home=false;
 assert.equal(tabs.websiteCount,2,'an internal route is excluded even if its navigation marker is stale');
 home.home=true;
 tabs.close(settings.id);
 assert.equal(tabs.websiteCount,2);
 tabs.close(loading.id);
 assert.equal(tabs.websiteCount,1);
 tabs.reopen();
 assert.equal(tabs.websiteCount,2);
});

test('explicit exit confirmation values persist in settings sync and support favorites', () => {
  for(const confirmBeforeLeaving of [true,false]){
    const settings=migrateSettings({confirmBeforeLeaving,confirmClose:false,starredSettings:['general.confirmBeforeLeaving']});
    assert.equal(sharedPreferences(settings).confirmBeforeLeaving,confirmBeforeLeaving);
    assert.deepEqual(settings.starredSettings,['general.confirmBeforeLeaving']);
    assert.equal(settings.confirmClose,false);
  }
  assert(validFavoriteId('general.confirmBeforeLeaving'));
});

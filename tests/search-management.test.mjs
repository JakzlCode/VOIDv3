import test from 'node:test';import assert from 'node:assert/strict';
import {settings,defaultSettings,migrateSettings,updateSettings,saveSearchEngine,setSearchEngineEnabled,restoreSearchEngine,restoreBuiltInSearchEngines,deleteCustomSearchEngine} from '../public/settings.js';
import {allSearchEngines,availableSearchEngines,searchUrl,searchEngineOptions,searchIconRequests} from '../public/search.js';
import {destination} from '../public/utils.js';import {validateProfile} from '../public/profile.js';import {logoTheme} from '../public/logo-sources.js';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQYQAAAAASUVORK5CYII=';
const current=()=>allSearchEngines(settings.customSearchEngines,settings.searchEngineOverrides);
const isolate=fn=>{const previous=structuredClone(settings);try{updateSettings(defaultSettings());fn();}finally{updateSettings(previous);}};
test('theme logo contrast follows built-in themes and actual custom background luminance',()=>{
 for(const theme of ['purple','void','midnight'])assert.notEqual(logoTheme(theme,[255,255,255]),'light');assert.equal(logoTheme('light',[0,0,0]),'light');
 assert.equal(logoTheme('custom',[255,255,255]),'light');assert.equal(logoTheme('custom',[8,8,8]),'purple');assert.equal(logoTheme('custom',[190,190,190]),'light');
});
test('built-in search edits apply to query construction, options, data exports and restoration',()=>isolate(()=>{
 saveSearchEngine({label:'Research Bing',template:'https://example.com/find/[query]?q=[query]',iconData:png},'bing');
 const query='a & b/ü [query]',encoded=encodeURIComponent(query);assert.equal(searchUrl(query,'bing',[],settings.searchEngineOverrides),`https://example.com/find/${encoded}?q=${encoded}`);assert.equal(destination(query,'bing',[],settings.searchEngineOverrides),searchUrl(query,'bing',[],settings.searchEngineOverrides));
 assert.equal(searchEngineOptions([],false,settings.searchEngineOverrides)[0].label,'Research Bing');assert.equal(searchEngineOptions([],false,settings.searchEngineOverrides)[0].icon,png);
 assert.deepEqual(searchIconRequests([],settings.searchEngineOverrides),[]);assert.throws(()=>saveSearchEngine({label:'Bing',template:'https://example.com/?q=[query]'}));
 const profile=validateProfile({application:'VOID III',version:1,settings,bookmarks:[]});assert.equal(profile.settings.searchEngineOverrides.bing.iconData,png);
 restoreSearchEngine('bing');assert.equal(current()[0].label,'Bing');assert.equal(current()[0].template,'https://www.bing.com/search?q=[query]');assert.equal(current()[0].iconData,undefined);
}));
test('disable/delete default chooses an enabled alternative and the last enabled engine is protected',()=>isolate(()=>{
 setSearchEngineEnabled('bing',false);assert.equal(settings.searchEngine,'duckduckgo');assert.equal(searchEngineOptions([],false,settings.searchEngineOverrides).some(engine=>engine.value==='bing'),false);
 for(const id of ['google','brave','duckduckgo-html'])setSearchEngineEnabled(id,false);assert.throws(()=>setSearchEngineEnabled('duckduckgo',false),/at least one/);
 const custom=saveSearchEngine({label:'Custom',template:'https://example.org/?q=[query]',iconData:png});assert.equal(settings.searchEngine,custom.value);setSearchEngineEnabled('duckduckgo',false);assert.throws(()=>deleteCustomSearchEngine(custom.value),/at least one/);
 restoreSearchEngine('bing');deleteCustomSearchEngine(custom.value);assert.equal(settings.searchEngine,'bing');assert.equal(settings.customSearchEngines.length,0);
 restoreBuiltInSearchEngines();assert.equal(availableSearchEngines(settings.customSearchEngines,settings.searchEngineOverrides).length,5);
}));
test('disabled custom edits stay disabled, invalid images are rejected and migration preserves older data',()=>isolate(()=>{
 const custom=saveSearchEngine({label:'My Engine',template:'https://example.org/?q=[query]',iconData:png});setSearchEngineEnabled(custom.value,false);saveSearchEngine({label:'Renamed',template:'https://example.org/find?q=[query]'},custom.value);assert.equal(current().at(-1).enabled,false);
 assert.throws(()=>saveSearchEngine({label:'Bad',template:'https://example.org/?q=[query]',iconData:'data:image/svg+xml,<svg onload=alert(1)/>'}));
 const migrated=migrateSettings({version:3,customSearchEngines:settings.customSearchEngines,appearance:{theme:'midnight'},searchEngineOverrides:{bing:{enabled:false},duckduckgo:{enabled:false},google:{enabled:false},brave:{enabled:false},startpage:{enabled:false}}});assert.equal(migrated.appearance.theme,'midnight');assert.equal(migrated.customSearchEngines[0].label,'Renamed');assert.equal(migrated.searchEngine,'duckduckgo-html');assert.deepEqual(migrateSettings(migrated),migrated);
}));

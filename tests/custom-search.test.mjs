import test from 'node:test';
import assert from 'node:assert/strict';
import {searchEngines,searchUrl,validateSearchTemplate,validateCustomSearchEngine,normalizeCustomSearchEngines,searchEngineOptions,ADD_CUSTOM_SEARCH,shortcutSearch,MAX_CUSTOM_SEARCH_ENGINES} from '../public/search.js';
import {destination} from '../public/utils.js';
import {migrateSettings,settings,updateSettings,saveCustomSearchEngine,deleteCustomSearchEngine} from '../public/settings.js';
import {validateProfile} from '../public/profile.js';

const sample={value:'custom-example',label:'Example Search',template:'https://example.com/find/[query]?q=[query]',shortcut:'ex'};
test('custom search validates names, HTTP templates, placeholders and unique shortcuts',()=>{
  assert.equal(validateSearchTemplate(' https://example.com/?q=[query] '),'https://example.com/?q=[query]');
  assert.equal(validateSearchTemplate('http://example.com/search/[query]'),'http://example.com/search/[query]');
  for(const template of ['', 'https://example.com/', 'javascript:[query]', 'data:text/plain,[query]', 'file:///[query]', 'ftp://example.com/[query]', 'https://[query].example.com/', 'https://u:p@example.com/?q=[query]', 'https://bad host.com/?q=[query]', 'https://example.com/?q=[query]\nother'])assert.throws(()=>validateSearchTemplate(template),template);
  assert.throws(()=>validateCustomSearchEngine({label:'',template:sample.template}));
  assert.throws(()=>validateCustomSearchEngine({...sample,label:'Bing'}));
  assert.throws(()=>validateCustomSearchEngine({...sample,label:'example search'},[sample]));
  assert.throws(()=>validateCustomSearchEngine({...sample,label:'Other'},[sample]));
  assert.throws(()=>validateCustomSearchEngine({...sample,shortcut:'@bad'}));
  assert.deepEqual(validateCustomSearchEngine(sample,[sample],sample.value),{label:sample.label,template:sample.template,shortcut:sample.shortcut});
});
test('search terms are encoded once before replacing every template placeholder',()=>{
  const query='one & two/three?x=ü# [query]',encoded=encodeURIComponent(query);
  assert.equal(searchUrl(query,sample.value,[sample]),`https://example.com/find/${encoded}?q=${encoded}`);
  assert.equal(destination('https://example.org/a?q=a#b',sample.value,[sample]),'https://example.org/a?q=a#b');
  assert.equal(destination(query,sample.value,[sample]),searchUrl(query,sample.value,[sample]));
  assert.equal(destination('@ex cats & dogs','bing',[sample]),searchUrl('cats & dogs',sample.value,[sample]));
  assert.deepEqual(shortcutSearch('@EX search terms',[sample]),{engine:sample.value,query:'search terms'});
  assert.equal(shortcutSearch('@unknown query',[sample]),null);
  for(const engine of searchEngines)assert.equal(new URL(searchUrl(query,engine.value,[sample])).searchParams.get(engine.parameter),query);
  assert.equal(searchEngines.some(engine=>engine.value==='startpage'),false);
});
test('migration bounds custom entries and preserves built-ins, settings and profile exports',()=>{
  const entries=[sample,{...sample,label:'Other'},{...sample,value:'bing'},null,{...sample,value:'custom-duplicate',label:'example SEARCH'},{value:'custom-bad',label:'Bad',template:'javascript:[query]'}];
  assert.deepEqual(normalizeCustomSearchEngines(entries),[sample]);
  const many=Array.from({length:40},(_,i)=>({value:`custom-${i}`,label:`Engine ${i}`,template:`https://example.com/${i}?q=[query]`}));
  assert.equal(normalizeCustomSearchEngines(many).length,MAX_CUSTOM_SEARCH_ENGINES);
  const selected=migrateSettings({version:3,searchEngine:sample.value,customSearchEngines:entries,appearance:{theme:'light'},bookmarksOrientation:'vertical'});
  assert.equal(selected.searchEngine,sample.value);assert.deepEqual(selected.customSearchEngines,[sample]);
  assert.equal(selected.appearance.theme,'light');assert.equal(selected.bookmarksOrientation,'vertical');
  assert.deepEqual(migrateSettings(selected),selected);
  const profile=validateProfile(JSON.parse(JSON.stringify({application:'VOID III',version:1,settings:selected,bookmarks:[],tabs:{tabs:[]}})));
  assert.equal(profile.settings.searchEngine,sample.value);assert.deepEqual(profile.settings.customSearchEngines,[sample]);
  assert.equal(migrateSettings({...selected,customSearchEngines:[]}).searchEngine,'bing');
  const options=searchEngineOptions([sample]);assert.deepEqual(options.slice(0,searchEngines.length).map(item=>item.value),searchEngines.map(item=>item.value));assert.equal(options.at(-1).value,ADD_CUSTOM_SEARCH);
});
test('saving, editing and deleting use the existing preference state and valid fallback',()=>{
  const before=JSON.parse(JSON.stringify(settings));
  try{
    updateSettings({customSearchEngines:[],searchEngine:'bing'});
    const engine=saveCustomSearchEngine({label:'My Engine',template:'https://example.com/?q=[query]',shortcut:'my'});
    assert.match(engine.value,/^custom-/);assert.equal(settings.searchEngine,engine.value);assert.equal(settings.customSearchEngines.length,1);
    const edited=saveCustomSearchEngine({label:'Renamed',template:'https://example.org/search?q=[query]',shortcut:'mine'},engine.value);
    assert.equal(edited.value,engine.value);assert.equal(settings.customSearchEngines.length,1);assert.equal(settings.customSearchEngines[0].label,'Renamed');
    assert.throws(()=>saveCustomSearchEngine({...edited,label:'Renamed'}));
    deleteCustomSearchEngine(engine.value);assert.equal(settings.searchEngine,'bing');assert.deepEqual(settings.customSearchEngines,[]);
    assert.throws(()=>saveCustomSearchEngine(edited,engine.value));
  }finally{updateSettings(before);}
});

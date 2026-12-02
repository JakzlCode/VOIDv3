import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeElasticity,normalizeBouncebackStrength} from '../public/elasticity.js';
import {settings,updateSettings,migrateSettings,defaultSettings,subscribeSettings} from '../public/settings.js';
import {definitionsFor,isFavoritableSetting} from '../public/setting-definitions.js';
import {validateProfile} from '../public/profile.js';

// These view modules allocate an unused measuring canvas when imported.
const previousDocument=globalThis.document;
globalThis.document={createElement:()=>({})};
const {SettingsView}=await import('../public/settings-view.js');
const {QuickAccess,setSettingValue}=await import('../public/quick-access.js');
if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;

test('legacy strength values and unrelated appearance preferences are preserved',()=>{
 for(const [legacy,value] of [['subtle',65],['balanced',100],['strong',140]]){
  const migrated=migrateSettings({appearance:{elasticity:legacy,theme:'midnight',radius:12},starredSettings:['appearance.elasticity']});
  assert.equal(migrated.appearance.elasticity,value);assert.equal(migrated.appearance.theme,'midnight');assert.equal(migrated.appearance.radius,12);
  assert.deepEqual(migrated.starredSettings,['appearance.elasticity']);
 }
 assert.equal(defaultSettings().appearance.elasticity,100);
});
test('the strength slider clamps, rounds, and safely rejects corrupted stored values',()=>{
 for(const [input,expected] of [[0,0],[900,200],[112,110],['135',135],[null,100],[false,100],['bad',100],[{},100],[{toString:null},100],[NaN,100],[Infinity,100]])assert.equal(normalizeElasticity(input),expected);
});
test('saved strength stays configurable through shared Quick Access state and profile data',()=>{
 const before=structuredClone(settings);
 try{
  updateSettings({appearance:{elasticity:165}});const profile=validateProfile(JSON.parse(JSON.stringify({application:'VOID III',version:1,settings,bookmarks:[]})));assert.equal(profile.settings.appearance.elasticity,165);
  const definition=definitionsFor(settings).find(item=>item.id==='appearance.elasticity');assert(isFavoritableSetting(definition));assert.equal(definition.kind,'slider');
  const control=QuickAccess.prototype.control.call({},definition);assert(control.includes('data-quick-slider="appearance.elasticity"'));assert(control.includes('data-quick-reset="appearance.elasticity"'));
  setSettingValue(definition,135);assert.equal(settings.appearance.elasticity,135);assert.equal(settings.appearance.theme,before.appearance.theme);
  setSettingValue(definition,definition.slider.default);assert.equal(settings.appearance.elasticity,100);
 }finally{updateSettings(before);}
});
test('Appearance restores one Elasticity slider with a default marker and individual reset, without the removed note',()=>{
 const content=SettingsView.prototype.content.call({section:'appearance'});assert(content.includes('data-toggle="elasticScrolling"'));
 assert.equal((content.match(/data-slider="elasticity"/g)||[]).length,1);assert(content.includes('data-reset-slider="elasticity"'));assert(content.includes('data-slider-value="elasticity"'));
 assert.match(content,/<input id="appearance-elasticity" type="range" min="0" max="200" step="5" data-slider="elasticity"><i aria-hidden="true"><\/i>/);
 assert(!content.includes('native-elasticity-note'));assert(!content.includes('Uses Chromium’s bounce-back curve with no release delay'));
});
test('Bounceback Strength is independent, saved, searchable and configurable in Quick Access',()=>{
 const before=structuredClone(settings);
 try{
  assert.equal(defaultSettings().appearance.bouncebackStrength,120);
  const migrated=migrateSettings({appearance:{elasticity:165,theme:'midnight'},starredSettings:['appearance.elasticity']});
  assert.equal(migrated.appearance.bouncebackStrength,120);assert.equal(migrated.appearance.elasticity,165);assert.equal(migrated.appearance.theme,'midnight');
  const def=definitionsFor(settings).find(item=>item.id==='appearance.bouncebackStrength');assert(isFavoritableSetting(def));assert.equal(def.kind,'slider');assert.equal(def.slider.min,5);assert.equal(def.slider.default,120);assert.match(def.keywords,/rebound/);
  setSettingValue(def,150);assert.equal(settings.appearance.bouncebackStrength,150);assert.equal(settings.appearance.elasticity,before.appearance.elasticity);
  const profile=validateProfile(JSON.parse(JSON.stringify({application:'VOID III',version:1,settings,bookmarks:[]})));assert.equal(profile.settings.appearance.bouncebackStrength,150);
  const restored=migrateSettings(profile.settings);assert.equal(restored.appearance.bouncebackStrength,150);
  assert(QuickAccess.prototype.control.call({},def).includes('data-quick-slider="appearance.bouncebackStrength"'));
  setSettingValue(def,def.slider.default);assert.equal(settings.appearance.bouncebackStrength,120);
  const content=SettingsView.prototype.content.call({section:'appearance'});assert.equal((content.match(/data-slider="bouncebackStrength"/g)||[]).length,1);
  assert(content.indexOf('data-slider="bouncebackStrength"')>content.indexOf('data-slider="elasticity"'));assert(content.includes('data-reset-slider="bouncebackStrength"'));
 }finally{updateSettings(before);}
});
test('Bounceback Strength rejects corrupted saved values and stays within safe bounds',()=>{
 for(const [input,expected] of [[0,5],[30,30],[35,35],[900,200],[112,110],['135',135],[90,90],[100,100],[null,120],[false,120],['',120],['bad',120],[{},120],[{toString:null},120],[NaN,120],[Infinity,120]]){
  assert.equal(normalizeBouncebackStrength(input),expected);assert.equal(migrateSettings({appearance:{bouncebackStrength:input}}).appearance.bouncebackStrength,expected);
 }
});

test('Quick Access input and reset handlers synchronize the saved percentages, markers, and fixed ranges',()=>{
 const before=structuredClone(settings);let unsubscribe=()=>{};
 try{
  for(const [key,initial,next] of [['elasticity',0,200],['bouncebackStrength',200,35]]){
   const id=`appearance.${key}`;updateSettings({appearance:{[key]:initial},starredSettings:[id]});
   const def=definitionsFor(settings).find(item=>item.id===id),marker={style:{}},properties=new Map(),attributes=new Map(),output={},reset={dataset:{}};
   let value='';const input={min:String(def.slider.min),max:String(def.slider.max),parentElement:{style:{setProperty:(key,value)=>properties.set(key,value)},querySelector:()=>marker},setAttribute:(key,value)=>attributes.set(key,value),get value(){return value;},set value(next){value=String(Math.max(Number(this.min),Math.min(Number(this.max),Number(next))));}};
   const row={querySelector:selector=>({'[data-quick-slider]':input,'[data-quick-reset]':reset,'output':output,'.field-error':{}}[selector]??null),querySelectorAll:()=>[]};
   const host={querySelector:selector=>selector===`[data-quick-row="${id}"]`?row:null,querySelectorAll:()=>[]};
   const quick=Object.assign(Object.create(QuickAccess.prototype),{host,groups:[],dropdowns:[],signature:JSON.stringify([[def.id,def.label,def.kind]])});
   quick.bind([def]);quick.sync();unsubscribe=subscribeSettings(()=>quick.sync());
   assert.equal(input.value,String(initial));const maximum=input.max;
   input.value=String(next);input.oninput();assert.equal(settings.appearance[key],next);assert.equal(output.textContent,`${next}%`);assert.equal(input.max,maximum);
   reset.onclick();assert.equal(settings.appearance[key],def.slider.default);assert.equal(input.max,String(def.slider.max));assert.equal(output.textContent,'Default');assert.equal(attributes.get('aria-valuetext'),`${def.slider.default}% (Default)`);
   unsubscribe();unsubscribe=()=>{};
  }
 }finally{unsubscribe();updateSettings(before);}
});

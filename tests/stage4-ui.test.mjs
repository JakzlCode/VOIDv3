import test from 'node:test';
import assert from 'node:assert/strict';
import {recommendedMaximum,schedulingConfig} from '../public/request-budget.js';
import {settings,migrateSettings} from '../public/settings.js';
import {definitionsFor,isFavoritableSetting} from '../public/setting-definitions.js';
import {sharedPreferences} from '../public/appearance-sync.js';
import {parseDocument} from 'htmlparser2';
import {findAll} from 'domutils';
globalThis.document={createElement:()=>({})};
const {relaySettingsMarkup}=await import('../public/relay-settings.js');
const {QuickAccess}=await import('../public/quick-access.js');
test('every eligible preference has a real control and no missing action',()=>{
 const list=definitionsFor(settings).filter(isFavoritableSetting),view=Object.create(QuickAccess.prototype);
 for(const d of list){
  const markup=view.control(d);
  assert.doesNotMatch(markup,/undefined|data-quick-locate/,d.id);
  assert.match(markup,/input|button|data-quick-choice|data-quick-logo|data-relay-choice|tab-preset|tab-icon/,d.id);
 }
 for(const d of list.filter(d=>d.id.startsWith('privacy.panic')))assert(!view.control(d).includes('panic-controls'));
});
test('recommendations are bounded hints with conservative fallback and stored limits win',()=>{
 for(const d of [{},{hardwareConcurrency:16},{deviceMemory:4},{hardwareConcurrency:-1,deviceMemory:4}])assert.equal(recommendedMaximum(d),24);
 for(const [hardwareConcurrency,deviceMemory,value] of [[2,8,12],[8,4,20],[6,8,24],[8,8,32]])assert.equal(recommendedMaximum({hardwareConcurrency,deviceMemory}),value);
 for(let maximum=4;maximum<=64;maximum+=4)assert.deepEqual(schedulingConfig({maximum,adaptive:false}),{maximum,adaptive:false});
});
test('the request ceiling is a single native stepped range with an estimate and warning',()=>{
 const doc=parseDocument(relaySettingsMarkup());
 const controls=findAll(n=>'data-request-limit' in n.attribs,doc.children);
 assert.equal(controls.length,1);
 const {min,max,step,type}=controls[0].attribs;assert.deepEqual([min,max,step,type],['4','64','4','range']);
 assert(!relaySettingsMarkup().includes('data-relay-choice="maximum"'));
});
test('press preference migrates and syncs while private relay inventory stays local',()=>{
 for(const v of [null,'other','highlight','scale']){
  const current=migrateSettings({appearance:{pressFeedback:v},requestScheduling:{maximum:28,adaptive:false}});
  const shared=sharedPreferences(current);
  assert.equal(shared['appearance.pressFeedback'],v==='scale'?v:'highlight');
  assert.deepEqual(Object.keys(shared.relaySelection).sort(),['fallback','mode']);
  assert.equal(shared.requestScheduling.maximum,28);assert(!('relays' in shared));
 }
});

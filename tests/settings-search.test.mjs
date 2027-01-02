import test from 'node:test';
import assert from 'node:assert/strict';
import {searchSettings,searchWords} from '../public/settings-search.js';
import {settingDefinitions} from '../public/setting-definitions.js';
import {accentInk,contrastRatio} from '../public/color.js';

test('settings search normalizes whitespace, plurals, spelling and control identifiers',()=>{
 assert.deepEqual(searchWords('  FONTS\t tabs  menuRadius colours  '),['font','tab','menu','radius','color']);
 const entries=[{label:'Menu roundness',sectionLabel:'Appearance',keywords:'appearance-menuRadius'},{label:'Font size',sectionLabel:'Appearance',keywords:'Text scale'},{label:'Interface font',sectionLabel:'Appearance',keywords:'Typography typeface'},{label:'Search from the address bar',sectionLabel:'Browsing',keywords:'search engine'}];
 assert.equal(searchSettings(entries,' RADIUS ')[0].label,'Menu roundness');
 assert.equal(searchSettings(entries,'FoNt').length,2);
 assert.equal(searchSettings(entries,'  search   engine ').length,1);
 assert.equal(searchSettings(entries,'Appearance').length,3);
 assert.equal(searchSettings(entries,'nothing matches').length,0);
 assert.equal(searchSettings(entries,' ').length,0);
});
test('Settings search ranks exact titles, aliases, and related controls above fuzzy matches',()=>{
 const ids=query=>searchSettings(settingDefinitions,query).map(entry=>entry.id);
 const press='appearance.pressFeedback';
 assert.equal(ids('Press Feedback Style')[0],press);
 assert.equal(ids('animation style')[0],press);
 assert.equal(ids('shrink')[0],press);
 assert.equal(ids('animaton style')[0],press);
 assert.equal(ids('animation')[0],'appearance.animationSpeed');
 assert(ids('animations').includes('appearance.motion'));
 assert.equal(ids('text')[0],'appearance.fontSize');
 assert(ids('text').includes('appearance.font'));
 assert(ids('text').includes('appearance.addressFont'));
 assert.equal(ids('speed')[0],'appearance.animationSpeed');
 assert(ids('speed').includes('advanced.scheduling'));
 assert.equal(ids('colour')[0],'appearance.accent');
 assert(ids('colors').includes('appearance.theme'));
 assert.deepEqual(ids('qqzx nonsense'),[]);
 const notes=new Map([['browsing.showFullUrl','Show the complete website address, including query parameters and fragments.']]);
 assert.equal(searchSettings(settingDefinitions,'fragments',notes)[0]?.id,'browsing.showFullUrl');
});
test('Paper accent text has readable contrast even with very bright custom colors',()=>{
 for(const color of ['#9b6dff','#d483b5','#6ca8e8','#70bba0','#ddb46a','#ffcc00','#ffffff','#000000']){
  assert(contrastRatio(accentInk(color),'#e3e3e3')>=4.5,color);
  assert(Math.max(contrastRatio(color,'#100d18'),contrastRatio(color,'#ffffff'))>=4.5,color);
 }
});

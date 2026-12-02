import test from 'node:test';
import assert from 'node:assert/strict';
import {searchSettings,searchWords} from '../public/settings-search.js';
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
test('Paper accent text has readable contrast even with very bright custom colors',()=>{
 for(const color of ['#9b6dff','#d483b5','#6ca8e8','#70bba0','#ddb46a','#ffcc00','#ffffff','#000000']){
  assert(contrastRatio(accentInk(color),'#e3e3e3')>=4.5,color);
  assert(Math.max(contrastRatio(color,'#100d18'),contrastRatio(color,'#ffffff'))>=4.5,color);
 }
});

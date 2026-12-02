import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultSettings,migrateSettings} from '../public/settings.js';
import {nativeElasticMode} from '../public/native-scroll.js';
import {SystemRubberBand} from '../public/system-rubber-band.js';
import {elasticitySlider,bouncebackSlider} from '../public/design-tokens.js';
import {validateFontBytes,fontLimits,importedFontId,deleteImportedFont} from '../public/font-library.js';
import {fontDefaults,validFont,fontFamily} from '../public/fonts.js';
import {sharedPreferences} from '../public/appearance-sync.js';
import {trackPath} from '../public/scroll-geometry.js';

test('Stage 6-2 scrolling defaults and customized strengths preserve unrelated appearance preferences',()=>{
 const look=defaultSettings().appearance;assert.equal(look.elasticScrolling,true);assert.equal(Object.hasOwn(look,'elasticMode'),false);
 assert.equal(look.elasticity,100);assert.equal(look.bouncebackStrength,120);
 const saved=migrateSettings({version:5,appearance:{elasticity:185,bouncebackStrength:65,elasticMode:'mouse',theme:'midnight'}});
 assert.equal(saved.appearance.elasticity,185);assert.equal(saved.appearance.bouncebackStrength,65);assert.equal(saved.appearance.theme,'midnight');assert.equal(Object.hasOwn(saved.appearance,'elasticMode'),false);
 assert.equal(nativeElasticMode(saved.appearance),'on');assert.equal(nativeElasticMode({...saved.appearance,elasticScrolling:false}),'off');

});
test('both mouse slider endpoints give finite, symmetric and settling spring responses',()=>{
 assert.deepEqual([elasticitySlider,bouncebackSlider].map(s=>[s.min,s.max,s.default]),[[0,200,100],[5,200,120]]);
 for(const sign of [-1,1])for(const elasticity of [0,5,130,200])for(const strength of [5,45,200]){
  const spring=new SystemRubberBand(elasticity,strength);const offset=spring.wheel(sign*200,500,0);
  assert(offset*sign<=0);let last=Math.abs(offset);
  for(let now=16;now<=10000;now+=16){const value=Math.abs(spring.sample(now));assert(value<=last+1e-9);last=value;}
  assert.equal(spring.offset,0);assert.equal(spring.active,false);
 }
});
test('the exact Stage 6-2 resting geometry is used for both axes',()=>{
 assert.equal(trackPath(300,500,20,'y',0),'M 293 20 L 293 480');
 assert.equal(trackPath(300,500,20,'x',0),'M 20 493 L 280 493');
});
test('font choices preserve unloaded custom references and separate binaries from shared settings',()=>{
 const id='custom-font-'+'a'.repeat(64);assert(importedFontId(id));assert(validFont(id));assert(!validFont('url(https://evil/)'));
 const prefs=migrateSettings({version:5,appearance:{font:id,addressFont:id}});assert.equal(prefs.appearance.font,id);assert.equal(prefs.appearance.addressFont,id);
 assert(fontFamily(id).startsWith('"VOID-custom-font-'));assert.equal(fontDefaults.font,'sf');
 const fields=sharedPreferences(prefs);assert.equal(fields['appearance.font'],id);assert(!JSON.stringify(fields).includes('arrayBuffer'));
});
test('font uploads reject false extensions, malformed signatures and oversized files; built-ins cannot be deleted',async()=>{
 for(const [name,bytes] of [['x.svg',new ArrayBuffer(80)],['x.ttf',new ArrayBuffer(80)],['x.woff2',new ArrayBuffer(fontLimits.file+1)]])assert.throws(()=>validateFontBytes(name,bytes));
 const bytes=new Uint8Array(60);bytes.set([119,79,70,50]);assert.equal(validateFontBytes('x.woff2',bytes.buffer),'woff2');
 // Full font parsing is performed by FontFace in browser tests.
 await assert.rejects(deleteImportedFont('sf'),/Built-in fonts cannot be deleted/);
});

test('Stage 6-2 observes exposed native offsets on the intended scroll container',async()=>{
 const {ScrollArea}=await import('../public/scrolling.js');
 const area=Object.assign(Object.create(ScrollArea.prototype),{node:{scrollTop:-24,scrollHeight:1000,clientHeight:200},root:false});
 assert.equal(area.scrollState('y',{}).overscroll,24);area.node.scrollTop=824;assert.equal(area.scrollState('y',{}).overscroll,-24);area.node.scrollTop=300;assert.equal(area.scrollState('y',{}).overscroll,0);
});

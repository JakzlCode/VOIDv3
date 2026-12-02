import test from 'node:test';
import assert from 'node:assert/strict';
import {elasticitySlider,bouncebackSlider,sliderRange} from '../public/design-tokens.js';
import {syncSliderControl,resetSliderRange} from '../public/slider-control.js';
import {defaultSettings,migrateSettings,settings,updateSettings} from '../public/settings.js';
import {storage} from '../public/persistence.js';
import {normalizeElasticity,normalizeBouncebackStrength} from '../public/elasticity.js';
import {SystemRubberBand,systemStretch} from '../public/system-rubber-band.js';
import {springParameters} from '../public/spring.js';
import {trackGeometry} from '../public/scroll-geometry.js';
import {pageScrollingPreferences} from '../public/page-scrolling-preferences.js';

// The input fixture applies range clamping, so it catches clipped legacy values.
function control(item){
 let value=String(item.default);const properties=new Map(),attributes=new Map(),marker={style:{}};
 const input={min:String(item.min),max:String(item.max),parentElement:{style:{setProperty:(key,value)=>properties.set(key,value)},querySelector:()=>marker},setAttribute:(key,value)=>attributes.set(key,value),
  get value(){return value;},set value(next){value=String(Math.max(Number(this.min),Math.min(Number(this.max),Number(next))));}};
 return {input,output:{},properties,attributes,marker};
}

test('scrolling defaults and markers use the requested fixed ranges',()=>{
 for(const [item,min,nextDefault] of [[elasticitySlider,0,100],[bouncebackSlider,5,120]]){
  assert.equal(item.default,nextDefault);assert.equal(item.step,5);assert.equal(item.min,min);assert.equal(item.max,200);
  const view=control(item);syncSliderControl(view.input,view.output,item,item.default);
  assert.equal(view.output.textContent,'Default');assert.equal(view.output.title,`Default: ${nextDefault}%`);
  assert.equal(view.attributes.get('aria-valuetext'),`${nextDefault}% (Default)`);
  assert.equal(view.properties.get('--default-position'),view.marker.style.left);
 }
});

test('every slider step applies its percentage without clipping and has a stable damped return',()=>{
 for(const item of [elasticitySlider,bouncebackSlider]){
  const view=control(item);
  for(let value=item.min;value<=item.max;value+=item.step){
   syncSliderControl(view.input,view.output,item,value);assert.equal(Number(view.input.value),value);
   const appearance={...defaultSettings().appearance,[item.key]:value},bounce=new SystemRubberBand(appearance.elasticity,appearance.bouncebackStrength);
   const initial=bounce.touch(-200,800,0);assert(Math.abs(initial-systemStretch(200,800,100)*appearance.elasticity/100)<1e-10);
   assert.equal(bounce.sample(10000),initial);assert.equal(bounce.state,initial?'overscrolling':'scrolling');
   bounce.release(10000);assert.deepEqual(bounce.parameters,springParameters(appearance.bouncebackStrength));
   let previous=initial;
   for(let now=10016;now<15000;now+=16){const offset=bounce.sample(now);assert(Number.isFinite(offset));assert(offset>=0&&offset<=previous);previous=offset;}
   assert.equal(previous,0);assert.equal(bounce.state,'idle');
  }
 }
});

test('saved old defaults and customized strengths survive reload and live website preference projection',()=>{
 const before=structuredClone(settings);
 try{
  for(const [elasticity,bouncebackStrength] of [[0,5],[25,30],[100,90],[100,80],[200,200],[130,45],[135,150]]){
   updateSettings({appearance:{elasticity,bouncebackStrength}});
   const restored=migrateSettings(JSON.parse(JSON.stringify(storage.read('settings',{}))));
   assert.equal(restored.appearance.elasticity,elasticity);assert.equal(restored.appearance.bouncebackStrength,bouncebackStrength);
   assert.equal(normalizeElasticity(elasticity),elasticity);assert.equal(normalizeBouncebackStrength(bouncebackStrength),bouncebackStrength);
   const page=pageScrollingPreferences(restored.appearance);assert.equal(page.elasticity,elasticity);assert.equal(page.bouncebackStrength,bouncebackStrength);
  }
  assert.equal(migrateSettings({}).appearance.elasticity,100);assert.equal(migrateSettings({}).appearance.bouncebackStrength,120);
 }finally{updateSettings(before);}
});
test('new limits clamp older out-of-range strengths while preserving explicit saved values and unrelated preferences',()=>{
 const saved=migrateSettings({appearance:{elasticity:270,bouncebackStrength:45,theme:'midnight',sidebarWidth:260},starredSettings:['appearance.elasticity','appearance.bouncebackStrength']});
 assert.equal(saved.appearance.elasticity,200);assert.equal(saved.appearance.bouncebackStrength,45);assert.equal(saved.appearance.sidebarWidth,260);assert.equal(saved.appearance.theme,'midnight');
 assert.deepEqual(saved.starredSettings,['appearance.elasticity','appearance.bouncebackStrength']);
 const page=pageScrollingPreferences(saved.appearance);assert.equal(page.elasticity,200);assert.equal(page.bouncebackStrength,45);
 assert.equal(normalizeElasticity(-100),0);assert.equal(normalizeBouncebackStrength(0),5);assert.equal(normalizeBouncebackStrength(900),200);
 assert(springParameters(5).stiffness>0);assert(springParameters(5).damping>0);
});

test('scrolling tracks keep their fixed 200% maximum across editing and resets',()=>{
 for(const item of [elasticitySlider,bouncebackSlider]){
  const view=control(item);syncSliderControl(view.input,view.output,item,200);
  assert.equal(view.input.max,'200');assert.equal(view.input.value,'200');assert.equal(view.output.textContent,'200%');
  const marker=view.marker.style.left;
  for(const value of [150,100,item.default,item.min]){
   syncSliderControl(view.input,view.output,item,value);assert.equal(view.input.max,'200');assert.equal(view.input.value,String(value));assert.equal(view.marker.style.left,marker);
  }
  resetSliderRange(view.input,item);syncSliderControl(view.input,view.output,item,item.default);
  assert.equal(view.input.max,'200');assert.equal(view.input.value,String(item.default));assert.equal(view.output.textContent,'Default');
  assert.deepEqual(sliderRange(item),{min:item.min,max:200});
 }
});

test('native input updates never rewrite the active slider bounds or live value at endpoints or during reversals',()=>{
 for(const item of [elasticitySlider,bouncebackSlider]){
  const view=control(item),writes=[],original=Object.getOwnPropertyDescriptor(view.input,'value');
  let min=view.input.min,max=view.input.max;
  Object.defineProperties(view.input,{
   min:{get:()=>min,set:value=>{writes.push(['min',value]);min=value;}},
   max:{get:()=>max,set:value=>{writes.push(['max',value]);max=value;}},
   value:{get:()=>original.get.call(view.input),set:value=>{writes.push(['value',value]);original.set.call(view.input,value);}},
  });
  const values=[item.min,item.min+5,item.max,item.max-5,item.default,item.max,item.min,item.max-10,item.min+10];
  for(const value of values){
   // The native range control has already moved before dispatching input.
   original.set.call(view.input,value);syncSliderControl(view.input,view.output,item,value);
   assert.equal(Number(view.input.value),value);assert.deepEqual(writes,[]);
   assert.equal(view.output.textContent,value===item.default?'Default':`${value}%`);
  }
  syncSliderControl(view.input,view.output,item,item.default);
  assert.deepEqual(writes,[['value',String(item.default)]]);
 }
});

test('fresh defaults drive independent content displacement, lateral reach, and spring parameters',()=>{
 assert.equal(systemStretch(100,500),systemStretch(100,500,100));
 const baseline=trackGeometry(600,500,20,'y',40,100),current=trackGeometry(600,500,20,'y',40);
 assert.equal(current.path,baseline.path);
 const saved=new SystemRubberBand(130,80),currentDefault=new SystemRubberBand();
 for(const bounce of [saved,currentDefault]){bounce.touch(-100,500,0);bounce.release(0);}
 assert.equal(saved.strength,130);assert.equal(saved.bouncebackStrength,80);
 assert.equal(currentDefault.strength,100);assert.equal(currentDefault.bouncebackStrength,120);
 assert.equal(currentDefault.parameters.stiffness/saved.parameters.stiffness,120/80);
});

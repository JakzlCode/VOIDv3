import test from 'node:test';
import assert from 'node:assert/strict';
import {sliders} from '../public/design-tokens.js';
import {syncSliderControl} from '../public/slider-control.js';
// The input fixture applies range clamping, so it catches clipped legacy values.
function control(item){
 let value=String(item.default);const properties=new Map(),attributes=new Map(),marker={style:{}};
 const input={min:String(item.min),max:String(item.max),parentElement:{style:{setProperty:(key,value)=>properties.set(key,value)},querySelector:()=>marker},setAttribute:(key,value)=>attributes.set(key,value),
  get value(){return value;},set value(next){value=String(Math.max(Number(this.min),Math.min(Number(this.max),Number(next))));}};
 return {input,output:{},properties,attributes,marker};
}

test('native input updates never rewrite the active slider bounds or live value at endpoints or during reversals',()=>{
 for(const item of sliders.filter(item=>['density','animationSpeed'].includes(item.key))){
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


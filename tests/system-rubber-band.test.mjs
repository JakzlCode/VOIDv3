import test from 'node:test';
import assert from 'node:assert/strict';
import {SystemRubberBand,systemStretch,translatedValue} from '../public/system-rubber-band.js';

test('visual resistance is progressively increasing and bounded symmetrically at every viewport and strength',()=>{
 for(const viewport of [100,300,700,1200])for(const strength of [25,100,200]){
  let previous=0,increment=Infinity;
  for(let distance=10;distance<=4000;distance+=10){const value=systemStretch(distance,viewport,strength),step=value-previous;assert(value<=viewport*.1*strength/100);assert(step<=increment+1e-9);assert.equal(systemStretch(-distance,viewport,strength),-value);previous=value;increment=step;}
 }
});
test('direct touch holds through pauses, releases on real finger-up, and regrabs the sampled return',()=>{
 for(const direction of [-1,1]){
  const bounce=new SystemRubberBand();bounce.beginTouch(0);const held=bounce.touch(direction*100,500,16);assert.equal(bounce.sample(5000),held);assert.equal(bounce.state,'overscrolling');bounce.release(5000);assert.equal(bounce.started,5000);assert.equal(bounce.sample(5000),held);assert(Math.abs(bounce.sample(5010))<Math.abs(held));
  const current=bounce.sample(5020);bounce.beginTouch(5020);assert.equal(bounce.sample(6000),current);bounce.touch(direction*2,500,6010);assert(Math.abs(bounce.offset)>Math.abs(current));bounce.release(6020);assert.equal(bounce.sample(9000),0);
 }
});
test('saturated visual pulls retain no hidden unbounded input and reset immediately on native takeover',()=>{
 for(const viewport of [200,600,1200])for(const strength of [5,130,200])for(const direction of [-1,1]){
  const bounce=new SystemRubberBand(strength,45);
  for(let i=0;i<120;i++)bounce.touch(direction*1000000,viewport,i*8);
  assert(Math.abs(bounce.offset)>0);assert(Math.abs(bounce.raw)<viewport*4);
  bounce.reset();assert.equal(bounce.offset,0);assert.equal(bounce.raw,0);assert.equal(bounce.held,false);assert.equal(bounce.active,false);
 }
});
test('changing the viewport rebases resistance without inventing displacement',()=>{
 const bounce=new SystemRubberBand();bounce.touch(-100,600,0);const before=bounce.offset;
 bounce.touch(0,1200,16);assert(Math.abs(bounce.offset-before)<1e-8);bounce.touch(0,400,32);assert(Math.abs(bounce.offset-before)<1e-8);
});
test('critical return is frame-rate independent, monotonic, and settles with a clean idle state',()=>{
 for(const fps of [20,30,60,120,144,240])for(const strength of [20,45,70,105,200])for(const direction of [-1,1]){
  const bounce=new SystemRubberBand(100,strength);bounce.touch(direction*100,500,0);bounce.release(0);let previous=Math.abs(bounce.offset);
  for(let frame=1;frame<=fps*2.5;frame++){const value=Math.abs(bounce.sample(frame/fps*1000));assert(value<=previous+1e-8);previous=value;}
  assert.equal(previous,0);assert.equal(bounce.active,false);assert.equal(bounce.held,false);assert.equal(bounce.raw,0);assert.equal(bounce.state,'idle');assert.equal(bounce.sample(5000),0);
 }
});
test('Elasticity scales travel while Bounceback Strength only changes physical return; live changes stay continuous',()=>{
 const baseline=systemStretch(100,500,100);for(const strength of [25,100,200]){const bounce=new SystemRubberBand(strength,100);bounce.touch(-100,500,0);assert.equal(bounce.offset,baseline*strength/100);}
 const slow=new SystemRubberBand(100,30),fast=new SystemRubberBand(100,200);for(const bounce of [slow,fast]){bounce.touch(-100,500,0);bounce.release(0);}assert.equal(slow.offset,fast.offset);assert(fast.sample(40)<slow.sample(40));
 const bounce=new SystemRubberBand();bounce.touch(-100,500,0);bounce.release(0);const current=bounce.sample(30);bounce.setBouncebackStrength(200,30);assert.equal(bounce.sample(30),current);assert(bounce.sample(31)<current);
 bounce.setStrength(200);assert(bounce.sample(31)>0);assert.equal(bounce.sample(3000),0);bounce.setStrength(25);assert.equal(bounce.sample(3001),0);
});
test('requested defaults and original content translations remain intact',()=>{
 assert.equal(new SystemRubberBand().strength,100);assert.equal(new SystemRubberBand().bouncebackStrength,120);assert.equal(new SystemRubberBand().parameters.stiffness,480);
 assert.equal(translatedValue('3px 4px',12),'3px calc(4px + 12px)');assert.equal(translatedValue('50% calc(10px + 2%) 3px',12),'50% calc(calc(10px + 2%) + 12px) 3px');
});
test('zero elasticity disables visual stretch safely and live re-enabling cannot divide by zero',()=>{
 const bounce=new SystemRubberBand(0);const parameters=bounce.parameters;
 for(const delta of [-1000000,1000000]){assert.equal(bounce.touch(delta,600,0),0);assert.equal(bounce.sample(16),0);assert(Number.isFinite(bounce.raw));assert(Number.isFinite(bounce.velocity));bounce.release(16);assert.equal(bounce.active,false);}
 bounce.setStrength(130);bounce.touch(-80,600,32);assert(bounce.offset>0);bounce.setStrength(0);assert.equal(bounce.offset,0);assert.equal(bounce.raw,0);assert.equal(bounce.active,false);assert.deepEqual(bounce.parameters,parameters);
 bounce.setStrength(200);bounce.touch(80,600,48);assert(bounce.offset<0);assert(Number.isFinite(bounce.raw));bounce.release(48);assert.equal(bounce.sample(4000),0);
});

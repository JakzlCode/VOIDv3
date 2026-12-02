import test from 'node:test';
import assert from 'node:assert/strict';
import {SystemRubberBand} from '../public/system-rubber-band.js';

const close=(actual,expected,message)=>assert(Math.abs(actual-expected)<1e-8,message||`${actual} should equal ${expected}`);

test('wheel pull visibly displaces both boundaries with matching resistance and one return',()=>{
 const traces=[];
 for(const direction of [-1,1]){
  const model=new SystemRubberBand(130,45),values=[];
  for(let now=0;now<=160;now+=8){
   const offset=model.wheel(direction*12,600,now);
   assert(offset*direction<0);assert.equal(model.source,'wheel');assert(model.held);assert(model.active);
   values.push(Math.abs(offset));assert.equal(model.sample(now+4),offset);
  }
  const held=model.offset,release=model.releaseAt;
  assert(Number.isFinite(release)&&release>160&&release<=360);
  assert.equal(model.sample(release-.01),held);
  model.sample(release);assert.equal(model.state,'springing');assert.equal(model.held,false);
  assert.equal(model.velocity,0,'wheel deltas already include device momentum; do not inject it a second time');
  for(let now=release+8;now<=release+2500;now+=8)values.push(Math.abs(model.sample(now)));
  assert.equal(model.offset,0);assert.equal(model.velocity,0);assert.equal(model.raw,0);assert.equal(model.active,false);
  traces.push(values);
 }
 traces[0].forEach((value,index)=>close(value,traces[1][index]));
});

test('saturated wheel pull repays only visible displacement, never its hidden resistance distance',()=>{
 for(const viewport of [200,600,1200])for(const strength of [5,130,200])for(const direction of [-1,1]){
  const model=new SystemRubberBand(strength,45);
  for(let now=0;now<1000;now+=8)model.wheel(direction*1000000,viewport,now);
  const before=model.offset;assert(Math.abs(before)>0);
  const inward=-direction*.125;
  assert.equal(model.consume(inward,1000),0);close(model.offset,before-inward);
  const remaining=model.consume(-direction*(Math.abs(model.offset)+29.5),1000);
  close(remaining,-direction*29.5);assert.equal(model.offset,0);assert.equal(model.raw,0);assert.equal(model.active,false);
 }
});

test('reversal consumes a signed delta exactly once, including exact-zero and wrong-direction input',()=>{
 for(const direction of [-1,1]){
  const model=new SystemRubberBand(130,45);model.wheel(direction*80,600,0);
  const before=model.offset;
  assert.equal(model.consume(direction*2,8),direction*2);close(model.offset,before);
  const inward=-direction*(Math.abs(before)+.0625),remaining=model.consume(inward,8);
  close(remaining,-direction*.0625);close(before-model.offset,inward-remaining);
  assert.equal(model.consume(-direction*3,8),-direction*3);
  model.wheel(direction*80,600,16);const exact=model.offset;
  assert.equal(model.consume(exact,16),0);assert.equal(model.offset,0);assert.equal(model.raw,0);
 }
});

test('fractional inward trackpad deltas reduce displacement immediately without a release-state gate',()=>{
 for(const direction of [-1,1]){
  const model=new SystemRubberBand(130,45);model.wheel(direction*150,600,0);
  let now=0;
  for(let index=0;index<120;index++){
   now+=4;const before=model.offset,remaining=model.consume(-direction*.015625,now);
   assert.equal(remaining,0);close(model.offset,before+direction*.015625);
   assert.equal(model.started,null);assert(model.held);assert(model.active);
  }
  const deadline=model.releaseAt;model.sample(deadline+24);assert.equal(model.state,'springing');
  const before=model.offset,remaining=model.consume(-direction*.125,deadline+24);
  assert.equal(remaining,0);close(model.offset,before+direction*.125);assert(model.held);assert.equal(model.started,null);
 }
});

test('high-frequency outward momentum remains held while arriving and releases after the stream',()=>{
 for(const interval of [4,8,16,32]){
  const model=new SystemRubberBand(130,45);let now=0;
  for(let index=0;index<160;index++){
   now=index*interval;const delta=-Math.max(.015625,25*Math.exp(-index/18));
   model.wheel(delta,600,now);const held=model.offset;
   assert.equal(model.started,null);assert(model.held);
   assert.equal(model.sample(now+interval*.9),held,'continuous input must not be mistaken for release');
  }
  const deadline=model.releaseAt;assert(deadline-now>0&&deadline-now<=200);
  model.sample(deadline+16);assert.equal(model.state,'springing');assert(!model.held);
  for(let time=deadline+32;time<deadline+3000;time+=16)model.sample(time);
  assert.equal(model.active,false);assert.equal(model.offset,0);
 }
});

test('wheel input immediately interrupts a spring and can cross into the opposite boundary cleanly',()=>{
 for(const direction of [-1,1]){
  const model=new SystemRubberBand(130,45);model.wheel(direction*100,600,0);
  let now=model.releaseAt+48;const returning=model.sample(now);assert(returning*direction<0);
  model.wheel(direction*5,600,now);assert(Math.abs(model.offset)>Math.abs(returning));assert.equal(model.started,null);assert(model.held);
  now+=4;const leftover=model.consume(-direction*(Math.abs(model.offset)+12),now);
  close(leftover,-direction*12);assert.equal(model.offset,0);assert.equal(model.active,false);
  model.wheel(-direction*20,600,now);assert(model.offset*direction>0);assert(model.held);
  model.reset();assert.equal(model.offset,0);assert.equal(model.velocity,0);assert.equal(model.held,false);assert.equal(model.active,false);
 }
});

test('late animation frames cannot retain a gesture lock or replay stale wheel displacement',()=>{
 const model=new SystemRubberBand(130,45);model.wheel(-100,600,0);
 assert.equal(model.sample(10000),0);assert.equal(model.active,false);assert.equal(model.held,false);
 assert.equal(model.consume(2,10000),2);
 model.wheel(100,600,10001);assert(model.offset<0);assert(model.held);
 const before=model.offset,remaining=model.consume(-.125,10002);assert.equal(remaining,0);close(model.offset,before+.125);
});

test('live elasticity and restoring force stay independent, and zero strength clears wheel state',()=>{
 const model=new SystemRubberBand(130,45);model.wheel(-80,600,0);
 const before=model.offset,stiffness=model.parameters.stiffness;
 model.setStrength(200);close(model.offset,before*200/130);assert.equal(model.parameters.stiffness,stiffness);
 model.setBouncebackStrength(200,4);assert.equal(model.parameters.stiffness,800);close(model.offset,before*200/130);
 model.setStrength(0);assert.equal(model.offset,0);assert.equal(model.held,false);assert.equal(model.active,false);
 assert.equal(model.wheel(-1000000,600,8),0);assert.equal(model.offset,0);assert.equal(model.active,false);
 assert.equal(model.consume(.125,9),.125);assert.equal(model.sample(10000),0);
 model.setStrength(130);model.wheel(80,600,10001);assert(model.offset<0);assert(model.active);
});

test('wheel release tracking cannot auto-release a stationary direct-touch gesture',()=>{
 const model=new SystemRubberBand(130,45);model.wheel(-40,600,0);
 model.beginTouch(8);model.touch(-20,600,16);const held=model.offset;
 assert.equal(model.sample(100000),held);assert(model.held);assert.equal(model.started,null);
 model.release(100000);assert.equal(model.started,100000);assert(!model.held);
 assert(model.sample(100016)<held);assert.equal(model.sample(110000),0);
});

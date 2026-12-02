import test from 'node:test';
import assert from 'node:assert/strict';
import {springParameters,springAcceleration,advanceSpring} from '../public/spring.js';
import {SystemRubberBand} from '../public/system-rubber-band.js';

test('strength changes physical stiffness, force, and critical damping rather than a playback duration',()=>{
 let previous=0;
 for(const strength of [20,45,70,105,200]){
  const parameters=springParameters(strength),acceleration=springAcceleration(40,0,parameters);
  assert(parameters.stiffness>previous);previous=parameters.stiffness;
  assert(Math.abs(parameters.damping**2-4*parameters.mass*parameters.stiffness)<1e-8);
  assert.equal(acceleration,-parameters.stiffness*40/parameters.mass);
  const next=advanceSpring(40,0,.001,parameters);
  assert(Math.abs((next.velocity/.000001-acceleration)/acceleration)<.0001);
  assert(next.offset<40);assert(next.velocity<0);
 }
});

test('higher strengths visibly respond sooner after the same confirmed release and settle sooner',()=>{
 const results=[];
 for(const strength of [20,45,70,105]){
  const bounce=new SystemRubberBand(130,strength);bounce.touch(-120,600,0);const initial=bounce.offset;
  bounce.release(0);assert.equal(bounce.started,0);assert.equal(bounce.sample(0),initial);
  let firstVisible=null,settled=null,previous=initial;
  for(let now=1;now<=2500;now++){
   const offset=bounce.sample(now);assert(offset>=0&&offset<=previous);previous=offset;
   if(firstVisible===null&&initial-offset>=.25)firstVisible=now;
   if(!bounce.active){settled=now;break;}
  }
  assert(firstVisible>0);assert(settled>firstVisible);results.push({firstVisible,settled});
 }
 for(let index=1;index<results.length;index++){assert(results[index].firstVisible<results[index-1].firstVisible);assert(results[index].settled<results[index-1].settled);}
});

test('every strength step holds active input, returns smoothly, and settles cleanly',()=>{
 for(let strength=20;strength<=105;strength+=5){
  const bounce=new SystemRubberBand(130,strength);
  for(let now=0;now<=600;now+=8){bounce.touch(-3,600,now);const held=bounce.offset;assert.equal(bounce.sample(now+4),held);assert.equal(bounce.started,null);}
  const held=bounce.offset;bounce.release(605);assert.equal(bounce.offset,held);assert.equal(bounce.started,605);
  for(let now=609;now<3500;now+=8){const offset=bounce.sample(now);assert(Number.isFinite(offset));assert(offset>=0&&offset<=600*.13);}
  assert.equal(bounce.offset,0);assert.equal(bounce.velocity,0);assert.equal(bounce.active,false);
 }
});

test('touch release and live retuning preserve physical velocity and keep elasticity independent of stiffness',()=>{
 const bounce=new SystemRubberBand(130,45);bounce.beginTouch(0);bounce.touch(-60,600,16);
 const {offset,velocity}=bounce;assert(velocity>0);bounce.release(16);
 assert.equal(bounce.offset,offset);assert.equal(bounce.velocity,velocity);
 bounce.sample(32);const position=bounce.offset,speed=bounce.velocity;
 bounce.setBouncebackStrength(105,32);assert.equal(bounce.offset,position);assert.equal(bounce.velocity,speed);
 const parameters=bounce.parameters;bounce.setStrength(200);assert.deepEqual(bounce.parameters,parameters);
 assert(Math.abs(bounce.offset-position*200/130)<1e-9);assert(Math.abs(bounce.velocity-speed*200/130)<1e-9);
 assert.equal(bounce.sample(3000),0);
});
test('a stationary touch holds until its real release, without an artificial release timer',()=>{
 const bounce=new SystemRubberBand();for(let now=0;now<=200;now+=8)bounce.touch(-3,600,now);
 const held=bounce.offset;assert(bounce.velocity>0);assert.equal(bounce.sample(10000),held);assert.equal(bounce.started,null);
 bounce.release(10000);assert.equal(bounce.offset,held);assert.equal(bounce.velocity,0);assert(bounce.sample(10001)<held);
});

test('exact spring integration is frame-rate independent and clamps suspended-frame catch-up',()=>{
 for(const strength of [20,45,70,105,200]){
  const parameters=springParameters(strength),expected=advanceSpring(40,0,500,parameters);
  for(const fps of [20,30,60,90,120,144,240]){
   let offset=40,velocity=0,now=0;
   while(now<500){const dt=Math.min(1000/fps,500-now);({offset,velocity}=advanceSpring(offset,velocity,dt,parameters));now+=dt;}
   assert(Math.abs(offset-expected.offset)<1e-8);assert(Math.abs(velocity-expected.velocity)<1e-8);
  }
  assert.deepEqual(advanceSpring(40,500,100000,parameters),{offset:0,velocity:0});
  const contact=advanceSpring(65,10000,16,parameters,65);assert(contact.offset<=65);assert(contact.velocity<=0);
 }
});

test('wheel release inference never releases a stationary direct-touch gesture',()=>{
 const bounce=new SystemRubberBand();bounce.wheel(-60,600,0);assert(bounce.releaseAt>0);
 bounce.beginTouch(8);bounce.touch(-3,600,16);const held=bounce.offset;
 assert.equal(bounce.sample(100000),held);assert.equal(bounce.held,true);assert.equal(bounce.source,'touch');assert.equal(bounce.releaseAt,null);
 bounce.reset();assert.equal(bounce.held,false);assert.equal(bounce.state,'idle');
});

test('touch holds indefinitely until release and repeated grabs cannot create overlapping springs',()=>{
 const bounce=new SystemRubberBand();
 for(let index=0;index<10;index++){
  const now=index*5000;bounce.beginTouch(now);bounce.touch(-80,600,now+16);
  const held=bounce.offset;assert.equal(bounce.sample(now+4000),held);assert.equal(bounce.state,'overscrolling');
  bounce.release(now+4000);assert.equal(bounce.started,now+4000);assert(bounce.sample(now+4016)<held);
  const current=bounce.offset;bounce.beginTouch(now+4020);assert(bounce.offset<=current);assert.equal(bounce.started,null);
  bounce.release(now+4030);bounce.sample(now+7000);assert.equal(bounce.offset,0);
 }
});

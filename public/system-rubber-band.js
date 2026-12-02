/*!
 * Bounded overscroll mapping adapted from Chromium's
 * elastic_overscroll_controller_bezier.cc. Copyright 2020 The Chromium Authors.
 * BSD-3-Clause; see licenses/standalone/chromium-overscroll-LICENSE.txt.
 * Boundary input, visual resistance and spring integration are VOID III code.
 * Native scrolling and wheel/trackpad momentum are never simulated here.
 */
import {elasticityGain,normalizeElasticity,normalizeBouncebackStrength} from './elasticity.js';
import {springParameters,advanceSpring} from './spring.js';
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export function systemStretch(distance,viewport,strength){
 const gain=elasticityGain(strength);return viewport>0&&gain>0?Math.tanh(2*distance/viewport)*viewport*.1*gain:0;
}
const unbounded=(offset,viewport,strength)=>viewport>0&&strength>0?viewport*.5*Math.atanh(clamp(offset/(viewport*.1*elasticityGain(strength)),-.999999,.999999)):0;

export class SystemRubberBand{
 constructor(strength,bouncebackStrength){this.strength=normalizeElasticity(strength);this.bouncebackStrength=normalizeBouncebackStrength(bouncebackStrength);this.parameters=springParameters(this.bouncebackStrength);this.reset();}
 reset(){Object.assign(this,{offset:0,raw:0,velocity:0,started:null,lastSample:null,held:false,state:'idle',lastInput:-Infinity,viewport:0,source:null,lastWheel:null,wheelInterval:16,releaseAt:null});}
 get active(){return this.state==='springing'||this.source==='wheel'&&this.held&&this.offset!==0;}
 setStrength(value){const next=normalizeElasticity(value);if(next===this.strength)return;if(!next||!this.strength){this.strength=next;this.reset();return;}const ratio=next/this.strength;this.offset*=ratio;this.velocity*=ratio;this.strength=next;}
 setBouncebackStrength(value,now){
  const next=normalizeBouncebackStrength(value);if(next===this.bouncebackStrength)return;
  if(!this.held)this.sample(now);
  this.bouncebackStrength=next;this.parameters=springParameters(next);
 }
 beginTouch(now){
  this.sample(now);this.raw=unbounded(this.offset,this.viewport,this.strength);this.held=true;this.started=null;this.lastInput=now;this.velocity=0;this.source='touch';this.releaseAt=null;this.state=this.offset?'overscrolling':'scrolling';
 }
 hold(viewport,now){
  if(!this.held)this.sample(now);
  const takeover=!this.held;
  if(takeover||this.viewport!==viewport)this.raw=unbounded(this.offset,viewport,this.strength);
  if(takeover)this.lastInput=now;
  this.viewport=viewport;this.held=true;this.started=null;
 }
 stretch(now){
  const before=this.offset;this.offset=systemStretch(this.raw,this.viewport,this.strength);
  this.raw=unbounded(this.offset,this.viewport,this.strength);
  const elapsed=now-this.lastInput;if(elapsed>0)this.velocity=(this.offset-before)*1000/elapsed;
  this.lastInput=now;this.state=this.offset?'overscrolling':'scrolling';return this.offset;
 }
 touch(excess,viewport,now=performance.now()){this.hold(viewport,now);this.source='touch';this.releaseAt=null;this.raw-=excess;return this.stretch(now);}
 noteWheel(now){
  // WheelEvent has no portable finger-up/momentum phase. This short, bounded
  // cadence estimate schedules only the decoration's release, never input access.
  const gap=this.lastWheel===null?0:now-this.lastWheel;
  if(gap>0&&gap<=120)this.wheelInterval=gap;
  else if(gap>120)this.wheelInterval=16;
  this.lastWheel=now;this.source='wheel';this.releaseAt=now+clamp(this.wheelInterval*2.25,24,100);
 }
 wheel(excess,viewport,now=performance.now()){
  this.sample(now);this.hold(viewport,now);this.noteWheel(now);this.raw-=excess;
  return this.stretch(now);
 }
 consume(delta,now=performance.now()){
  this.sample(now);
  if(!this.offset||this.offset*delta<=0)return delta;
  // Repay only the visible CSS-pixel stretch, never the much larger inverse
  // resistance distance. Saturation cannot build an invisible input debt.
  const used=Math.sign(delta)*Math.min(Math.abs(delta),Math.abs(this.offset));
  this.offset-=used;const remaining=delta-used;
  if(!this.offset){this.reset();return remaining;}
  this.raw=unbounded(this.offset,this.viewport,this.strength);this.velocity=0;
  this.held=true;this.started=null;this.lastInput=now;this.state='overscrolling';this.noteWheel(now);
  return remaining;
 }
 release(now){
  if(!this.held)return;this.held=false;
  if(!this.offset){this.reset();return;}
  // Wheel deltas already include momentum. Do not launch it a second time.
  if(this.source==='wheel'||now-this.lastInput>48)this.velocity=0;
  this.releaseAt=null;
  this.started=now;this.lastSample=now;this.state='springing';
 }
 sample(now){
  if(!Number.isFinite(now))return this.offset;
  if(this.source==='wheel'&&this.held&&this.releaseAt!==null&&now>=this.releaseAt)this.release(this.releaseAt);
  if(this.state!=='springing')return this.offset;
  const elapsed=Math.max(0,now-this.lastSample);this.lastSample=Math.max(this.lastSample,now);
  const next=advanceSpring(this.offset,this.velocity,elapsed,this.parameters,this.viewport*.1*elasticityGain(this.strength));
  this.offset=next.offset;this.velocity=next.velocity;
  if(!this.offset&&!this.velocity)this.reset();
  return this.offset;
 }
}

export function ownsScrollGesture(event,owner){
 for(const node of event.composedPath()){
  if(node===owner)return true;
  if(node?.nodeType===1&&node.scrollHeight-node.clientHeight>1&&/auto|scroll/.test(getComputedStyle(node).overflowY))return false;
 }
 return false;
}
export function translatedValue(value,offset){
 if(!value||value==='none')return `0px ${offset}px`;
 const parts=[];let depth=0,start=0;
 for(let i=0;i<=value.length;i++){const c=value[i];if(c==='(')depth++;if(c===')')depth--;if(i===value.length||!depth&&/\s/.test(c)){if(i>start)parts.push(value.slice(start,i));start=i+1;}}
 return `${parts[0]||'0px'} calc(${parts[1]||'0px'} + ${offset}px)${parts[2]?' '+parts[2]:''}`;
}

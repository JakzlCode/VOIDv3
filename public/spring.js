import {bouncebackGain} from './elasticity.js';

// Units: CSS pixels, seconds, unit mass. Critical damping prevents ringing.
export function springParameters(strength){
 const mass=1,stiffness=400*bouncebackGain(strength),damping=2*Math.sqrt(mass*stiffness);
 return {mass,stiffness,damping};
}
export const springAcceleration=(offset,velocity,{mass,stiffness,damping})=>(-stiffness*offset-damping*velocity)/mass;

export function advanceSpring(offset,velocity,elapsed,parameters,limit=Infinity){
 if(elapsed<=0)return {offset,velocity};
 // A suspended/background document should not replay an old stretched frame.
 if(!Number.isFinite(elapsed)||elapsed>1500)return {offset:0,velocity:0};
 const omega=parameters.damping/(2*parameters.mass);
 // Exact critical-spring integration, with bounded time steps and contact at
 // the pull limit. Position and velocity remain continuous at live retuning.
 for(let remaining=elapsed;remaining>0;){
  const step=Math.min(32,remaining),dt=step/1000,b=velocity+omega*offset,decay=Math.exp(-omega*dt);
  const next=(offset+b*dt)*decay,acceleration=springAcceleration(offset,velocity,parameters);
  velocity=(velocity+(acceleration+omega*velocity)*dt)*decay;
  if(next*offset<0)return {offset:0,velocity:0};
  offset=Math.max(-limit,Math.min(limit,next));
  if(offset!==next&&velocity*offset>0)velocity=0;
  if(Math.abs(offset)<.08&&Math.abs(velocity)<.8)return {offset:0,velocity:0};
  remaining-=step;
 }
 return {offset,velocity};
}

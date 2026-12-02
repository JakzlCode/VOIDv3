import assert from 'node:assert/strict';

export async function captureScrollbarSequence({page,surface,geometry,prefix}) {
 // Freeze only the timestamps used by the installed renderer. Real frame callbacks
 // still paint each state, alongside the same content displacement used in production.
 await surface.evaluate(async node=>{
  const win=node.ownerDocument.defaultView,now=win.performance.now,raf=win.requestAnimationFrame;
  let time=now.call(win.performance);
  win.performance.now=()=>time;
  win.requestAnimationFrame=callback=>raf.call(win,()=>callback(time));
  win.scrollCaptureClock={advance(ms){time+=ms;},restore(){win.performance.now=now;win.requestAnimationFrame=raf;delete win.scrollCaptureClock;}};
  for(let i=0;i<2;i++)await new Promise(win.requestAnimationFrame);
 });
 const set=amount=>surface.evaluate(async(node,value)=>{
  node.scrollTop=value==='end'?node.scrollHeight:value;
  for(let i=0;i<2;i++)await new Promise(requestAnimationFrame);
 },amount);
 const wheel=delta=>surface.evaluate(async(node,value)=>{
  node.dispatchEvent(new WheelEvent('wheel',{deltaY:value,bubbles:true,cancelable:true}));
  for(let i=0;i<2;i++)await new Promise(requestAnimationFrame);
 },delta);
 const advance=ms=>surface.evaluate(async(node,duration)=>{
  node.ownerDocument.defaultView.scrollCaptureClock.advance(duration);
  for(let i=0;i<2;i++)await new Promise(requestAnimationFrame);
 },ms);
 const states={};
 const capture=async name=>{
  const result=states[name]=await geometry();
  await page.screenshot({path:`${prefix}-${name}.png`});
  return result;
 };
 try {
  await set(90);
  const normal=await capture('01-normal');
  assert(normal.position>0);
  assert.doesNotMatch(normal.thumb,/ A /);
  assert.equal(normal.cap,'round');
  for(const [edge,sign,start] of [['upper',-1,2],['lower',1,6]]){
   const label=(step,phase)=>`0${start+step}-${edge}-${phase}`;
   await set(edge==='upper'?0:'end');
   const boundary=await capture(label(0,'boundary'));
   assert.equal(boundary.offset,0);assert.equal(boundary.thumb,normal.thumb);
   await wheel(sign*40);
   const partial=await capture(label(1,'partial'));
   await wheel(sign*2400);
   const maximum=await capture(label(2,'maximum'));
   await advance(155);
   const recovery=await capture(label(3,'recovery'));
   for(const state of [partial,maximum,recovery]){
    assert.equal(Math.sign(state.offset),-sign);assert.match(state.thumb,/ A /);
    assert.equal(state.rail,normal.rail);assert.equal(state.cap,'round');
   }
   assert(Math.abs(partial.offset)<Math.abs(maximum.offset));
   assert(Math.abs(recovery.offset)<Math.abs(maximum.offset));
   assert.notEqual(partial.thumb,maximum.thumb);
   assert.notEqual(recovery.thumb,maximum.thumb);
   await advance(1000);
   assert.equal((await geometry()).thumb,normal.thumb);
  }
  return states;
 } finally {
  await surface.evaluate(node=>node.ownerDocument.defaultView.scrollCaptureClock.restore());
 }
}

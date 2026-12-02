export function wheelMovement(event,viewport){
 const unit=event.deltaMode===1?16:event.deltaMode===2?viewport:1;
 const x=(event.deltaX||0)*unit,y=(event.deltaY||0)*unit;
 return Number.isFinite(x)&&Number.isFinite(y)?{x,y}:null;
}

export function controlOwnsWheel(event,owner){
 // Focused native spinboxes and selects may use the wheel themselves. Plain
 // inputs and switches do not, and scrollable editors are handled as scrollers.
 for(const node of event.composedPath?.()||[event.target]){
  if(node===owner)break;
  if(node?.matches?.('select:enabled:focus,input[type="number"]:enabled:read-write:focus'))return true;
 }
 return false;
}

export function rangeInteractionActive(manager){
 if(manager.rangeInteraction?.input.isConnected===false)manager.rangeInteraction=null;
 return !!manager.rangeInteraction;
}
function rangeTarget(event){
 return [event.target,...(event.composedPath?.()||[])].find(node=>node?.localName==='input'&&node.type==='range'&&!node.disabled);
}
export function bindScrollRecovery(manager,win,doc,signal){
 const options={signal,capture:true,passive:true};
 const reset=()=>{manager.rangeInteraction=null;for(const area of manager.areas.values())area.cancelGesture?.();manager.schedule();};
 const startRange=(event,kind)=>{
  const input=rangeTarget(event);if(!input||event.isPrimary===false||event.button>0||kind!=='pointer'&&rangeInteractionActive(manager))return;
  if(kind==='touch'&&event.touches?.length!==1)return;
  // Observe ownership only. The native slider keeps its own pointer capture,
  // input events, track clicks, keyboard handling, and touch dragging.
  reset();manager.rangeInteraction={input,kind,id:event.pointerId,pointerType:event.pointerType};
 };
 const endRange=()=>{if(!manager.rangeInteraction)return;manager.rangeInteraction=null;manager.schedule();};
 doc.addEventListener('pointerdown',event=>startRange(event,'pointer'),options);
 doc.addEventListener('mousedown',event=>startRange(event,'mouse'),options);
 doc.addEventListener('touchstart',event=>startRange(event,'touch'),options);
 doc.addEventListener('mouseup',()=>{if(manager.rangeInteraction?.kind==='mouse'||manager.rangeInteraction?.pointerType==='mouse')endRange();},options);
 doc.addEventListener('pointermove',event=>{const active=manager.rangeInteraction;if(active?.kind==='pointer'&&active.id===event.pointerId&&active.pointerType!=='touch'&&event.buttons===0)endRange();},options);
 doc.addEventListener('mousemove',event=>{if(manager.rangeInteraction?.kind==='mouse'&&event.buttons===0)endRange();},options);
 win.addEventListener('blur',event=>{if(event.target===win)reset();},options);
 win.addEventListener('pagehide',reset,options);
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)reset();},options);
 for(const type of ['touchend','touchcancel'])doc.addEventListener(type,event=>{if(!event.touches?.length)endRange();for(const area of manager.areas.values())if(area.touch)area.touchEnd?.(event);},options);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])doc.addEventListener(type,event=>{if(manager.rangeInteraction?.id===event.pointerId)endRange();for(const area of manager.areas.values()){if((type==='pointerup'||type==='pointercancel')&&event.pointerType==='touch'&&event.isPrimary!==false&&area.touch)area.touchEnd?.(event);if(area.drag?.id===event.pointerId){if(type==='pointercancel')area.cancelGesture?.();else area.dragEnd?.(event);}}},options);
 signal.addEventListener('abort',()=>{manager.rangeInteraction=null;},{once:true});
}

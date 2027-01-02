// Only the shell installs this handler. One control owns a press, even when
// the pointer lands on its label, icon, or another decorative descendant.
const controls='button, a.bookmark, a.icon-button, .dropdown-option, summary, .switch, input[type="checkbox"], input[type="radio"]';
export function pressSurface(target){
 const control=target?.closest?.(controls);
 const labeled=control||target?.closest?.('label')?.control;
 if(!labeled?.matches(controls)||labeled.closest('[inert],[aria-disabled="true"]')||labeled.matches(':disabled'))return;
 const toggle=labeled.closest('.switch');
 if(toggle)return toggle.querySelector('input:enabled')?toggle:undefined;
 return labeled.matches('.tab-select')?labeled.closest('.tab-row'):labeled;
}

export function initializePressFeedback(doc=document){
 const win=doc.defaultView;
 let active, listeners, key;
 function release(){
  active?.removeAttribute('data-pressing');
  listeners?.abort();
  active=listeners=key=undefined;
 }
 function hold(surface){
  release();
  active=surface;
  surface.setAttribute('data-pressing','');
 }
 doc.addEventListener('pointerdown',event=>{
  if(event.button!==0||!event.isPrimary)return;
  const surface=pressSurface(event.target);
  if(!surface){release();return;}
  // Use the unscaled bounds so moving around a button edge does not repeatedly
  // enter and exit the transform. Leave and release never affect activation.
  const bounds=surface.getBoundingClientRect();
  hold(surface);
  listeners=new AbortController();
  const options={capture:true,passive:true,signal:listeners.signal};
  const pointer=event.pointerId;
  win.addEventListener('pointermove',event=>{
   if(event.pointerId!==pointer)return;
   const {clientX:x,clientY:y}=event;
   if(!surface.isConnected||x<bounds.left||x>bounds.right||y<bounds.top||y>bounds.bottom)release();
  },options);
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
   win.addEventListener(type,event=>{if(event.pointerId===pointer)release();},options);
  }
 },{passive:true});
 doc.addEventListener('keydown',event=>{
  if(event.repeat||event.ctrlKey||event.altKey||event.metaKey||![' ','Enter'].includes(event.key))return;
  const surface=pressSurface(event.target);
  if(!surface)return;
  hold(surface);key=event.key;
 },true);
 doc.addEventListener('keyup',event=>{if(key===event.key)release();},true);
 doc.addEventListener('focusout',()=>{if(key)release();});
 win.addEventListener('blur',release);
 win.addEventListener('pagehide',release);
}

import {captureLayout,animateLayout} from './motion.js';

export function tabInsertionIndex(items,draggedId,coordinate){
 const remaining=items.filter(item=>item.id!==draggedId);
 const index=remaining.findIndex(item=>coordinate<=(item.start+item.end)/2);
 return index<0?remaining.length:index;
}
export function tabPreviewLayout(items,draggedId,index,gap){
 const source=items.findIndex(item=>item.id===draggedId);if(source<0)return null;
 const span=items[source].end-items[source].start;
 const target=Math.max(0,Math.min(items.length-1,index));
 const shifts=new Map(items.map((item,i)=>[item.id,i!==source&&i>=target&&i<source?span+gap:i>source&&i<=target?-(span+gap):0]));
 const start=target>source?items[target].end-span:items[target].start;
 return {index:target,start,span,shifts};
}
export function tabScrollSpeed(coordinate,start,end){
 const zone=Math.min(36,(end-start)/3);
 if(zone<=0)return 0;
 const clamp=value=>Math.max(0,Math.min(1,value));
 return coordinate<start+zone?-650*clamp((start+zone-coordinate)/zone)**2:coordinate>end-zone?650*clamp((coordinate-end+zone)/zone)**2:0;
}

export class TabDrag {
 constructor(host,{strip,orientation,move}){
  Object.assign(this,{host,strip,orientation,move});this.abort=new AbortController();const options={signal:this.abort.signal};
  host.addEventListener('pointerdown',event=>this.down(event),options);
  host.addEventListener('dragstart',event=>{if(event.target.closest('[data-tab-id]'))event.preventDefault();},options);
  host.addEventListener('click',event=>{if(this.suppressClick&&event.detail!==0){event.preventDefault();event.stopImmediatePropagation();this.suppressClick=false;}},{...options,capture:true});
  host.addEventListener('lostpointercapture',event=>{if(this.state?.pointerId===event.pointerId)this.finish(false);},options);
  window.addEventListener('pointermove',event=>this.pointerMove(event),{...options,passive:false});
  window.addEventListener('pointerup',event=>this.up(event),options);
  window.addEventListener('pointercancel',event=>{if(this.state?.pointerId===event.pointerId)this.finish(false);},options);
  window.addEventListener('keydown',event=>{if(event.key==='Escape'&&this.state){event.preventDefault();event.stopImmediatePropagation();this.finish(false);}},{...options,capture:true});
  for(const type of ['blur','resize'])window.addEventListener(type,()=>this.finish(false),options);
 }
 get active(){return !!this.state?.active;}
 rows(){return [...this.host.children].filter(row=>row.matches('.tab-row[data-tab-id]'));}
 down(event){
  this.suppressClick=false;
  if(event.button!==0||event.isPrimary===false||event.ctrlKey||event.target.closest('[data-close-tab]')||event.target.closest('[data-audio-tab]')?.dataset?.audioTab)return;
  const row=event.target.closest('.tab-row[data-tab-id]');if(!row||row.parentElement!==this.host)return;
  this.finish(false);const rect=row.getBoundingClientRect();
  this.state={id:row.dataset.tabId,row,pointerId:event.pointerId,x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,grabX:event.clientX-rect.left,grabY:event.clientY-rect.top,horizontal:this.orientation()==='horizontal',active:false};
 }
 pointerMove(event){
  const state=this.state;if(!state||state.pointerId!==event.pointerId)return;
  state.x=event.clientX;state.y=event.clientY;
  if(!state.active){if(Math.hypot(state.x-state.startX,state.y-state.startY)<6)return;this.begin();}
  if(event.cancelable)event.preventDefault();this.schedule();
 }
 begin(){
  const state=this.state;state.active=true;state.ids=this.rows().map(row=>row.dataset.tabId);state.sourceIndex=state.ids.indexOf(state.id);state.styles=new Map();
  for(const row of this.rows()){for(const animation of row.getAnimations())animation.cancel();state.styles.set(row,row.style.translate);}
  const rect=state.row.getBoundingClientRect();state.width=rect.width;state.height=rect.height;
  state.preview=state.row.cloneNode(true);state.preview.classList.add('tab-drag-preview');
  for(const node of [state.preview,...state.preview.querySelectorAll('*')])for(const attr of [...node.attributes])if(attr.name==='id'||attr.name==='role'||attr.name==='draggable'||attr.name.startsWith('data-'))node.removeAttribute(attr.name);
  state.preview.setAttribute('aria-hidden','true');state.preview.inert=true;
  state.slot=document.createElement('div');state.slot.className='tab-drop-slot';state.slot.setAttribute('aria-hidden','true');
  cancelAnimationFrame(this.indicatorFrame);delete this.host.dataset.positioning;
  document.body.append(state.slot,state.preview);this.host.dataset.tabDragging='true';
  state.row.classList.add('tab-drag-source');
  try{this.host.setPointerCapture(state.pointerId);}catch{}
  this.paint();
 }
 measure(){
  const state=this.state,rect=this.host.getBoundingClientRect(),horizontal=state.horizontal;
  const items=this.rows().map(row=>({id:row.dataset.tabId,row,start:(horizontal?rect.left+row.offsetLeft:rect.top+row.offsetTop),end:(horizontal?rect.left+row.offsetLeft+row.offsetWidth:rect.top+row.offsetTop+row.offsetHeight)}));
  const css=getComputedStyle(this.host),gap=parseFloat(horizontal?css.columnGap:css.rowGap)||0;
  return {items,gap};
 }
 paint(){
  const state=this.state;if(!state?.active)return;
  const {items,gap}=this.measure(),source=items.find(item=>item.id===state.id);if(!source){this.finish(false);return;}
  const bounds=this.strip.getBoundingClientRect();
  state.valid=state.x>=bounds.left-32&&state.x<=bounds.right+32&&state.y>=bounds.top-32&&state.y<=bounds.bottom+32;
  const coordinate=state.horizontal?state.x-state.grabX+state.width/2:state.y-state.grabY+state.height/2;
  const index=tabInsertionIndex(items,state.id,coordinate),layout=tabPreviewLayout(items,state.id,index,gap);
  state.index=layout.index;
  for(const item of items){
   item.row.classList.toggle('tab-drag-source',item.id===state.id);
   const shift=state.valid?layout.shifts.get(item.id):0;
   item.row.style.translate=state.horizontal?`${shift}px 0px`:`0px ${shift}px`;
  }
  const rowRect=state.row.getBoundingClientRect();
  Object.assign(state.preview.style,{left:`${state.horizontal?state.x-state.grabX:rowRect.left}px`,top:`${state.horizontal?rowRect.top:state.y-state.grabY}px`,width:`${state.width}px`,height:`${state.height}px`,opacity:state.valid?'1':'.45'});
  const left=state.horizontal?layout.start:rowRect.left,top=state.horizontal?rowRect.top:layout.start;
  Object.assign(state.slot.style,{left:`${left}px`,top:`${top}px`,width:`${state.width}px`,height:`${state.height}px`,clipPath:`inset(${Math.max(0,bounds.top-top)}px ${Math.max(0,left+state.width-bounds.right)}px ${Math.max(0,top+state.height-bounds.bottom)}px ${Math.max(0,bounds.left-left)}px)`});
  state.slot.hidden=!state.valid;
 }
 schedule(){if(!this.frame)this.frame=requestAnimationFrame(now=>{
  this.frame=0;const state=this.state;if(!state?.active)return;
  const bounds=this.strip.getBoundingClientRect(),coordinate=state.horizontal?state.x:state.y;
  const cross=state.horizontal?state.y>=bounds.top-32&&state.y<=bounds.bottom+32:state.x>=bounds.left-32&&state.x<=bounds.right+32;
  const speed=cross?tabScrollSpeed(coordinate,state.horizontal?bounds.left:bounds.top,state.horizontal?bounds.right:bounds.bottom):0;
  const key=state.horizontal?'scrollLeft':'scrollTop',span=state.horizontal?this.strip.clientWidth:this.strip.clientHeight,extent=state.horizontal?this.strip.scrollWidth:this.strip.scrollHeight,previous=this.strip[key];
  this.strip[key]=Math.max(0,Math.min(extent-span,previous+speed*Math.min(32,state.lastFrame?now-state.lastFrame:16)/1000));state.lastFrame=now;
  this.paint();if(this.state?.active&&this.strip[key]!==previous)this.schedule();
 });}
 up(event){
  if(!this.state||this.state.pointerId!==event.pointerId)return;
  if(this.active){this.state.x=event.clientX;this.state.y=event.clientY;this.paint();}
  this.finish(true);
 }
 sync(){
  if(!this.active)return;
  if(this.orientation()!==(this.state.horizontal?'horizontal':'vertical')||this.rows().map(row=>row.dataset.tabId).join('|')!==this.state.ids.join('|')){this.finish(false);return;}
  this.paint();this.schedule();
 }
 finish(commit){
  const state=this.state;if(!state)return;this.state=null;cancelAnimationFrame(this.frame);this.frame=0;
  if(!state.active)return;
  const before=captureLayout(this.rows());before.set(state.row,state.preview.getBoundingClientRect());
  delete this.host.dataset.tabDragging;this.host.dataset.positioning='true';
  for(const [row,translate] of state.styles){row.style.translate=translate;row.classList.remove('tab-drag-source');}
  state.preview.remove();state.slot.remove();
  try{if(this.host.hasPointerCapture(state.pointerId))this.host.releasePointerCapture(state.pointerId);}catch{}
  this.suppressClick=true;clearTimeout(this.clickTimer);this.clickTimer=setTimeout(()=>{this.suppressClick=false;},200);
  if(commit&&state.valid&&state.index!==state.sourceIndex)this.move(state.id,state.index,before);else animateLayout(before);
  this.indicatorFrame=requestAnimationFrame(()=>{delete this.host.dataset.positioning;this.indicatorFrame=0;});
 }
 destroy(){this.finish(false);clearTimeout(this.clickTimer);cancelAnimationFrame(this.indicatorFrame);delete this.host.dataset.positioning;this.abort.abort();}
}

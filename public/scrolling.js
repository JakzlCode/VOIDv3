import {SystemRubberBand,ownsScrollGesture,translatedValue} from './system-rubber-band.js';
import {clamp,thumbMetrics,trackGeometry,thumbStroke,scrollTrackRadius,nearestTrackOffset} from './scroll-geometry.js';
import {nativeScrollSnapshot,nativeElasticMode,prefersNativeElastic,visualViewportBounds,SCROLL_EDGE_TOLERANCE,atScrollBoundary} from './native-scroll.js';
import {wheelMovement,bindScrollRecovery,rangeInteractionActive,controlOwnsWheel} from './elastic-input.js';
import {attachScrollLayer,revealScrollLayer,hideScrollLayer,setScrollReady} from './scroll-layer.js';

const selector='.settings-panel,.settings-search-results,.settings-nav,.tab-strip,.bookmarks-bar,.home-bookmarks,.newtab-page,.dropdown-menu,.context-menu,.quick-settings,dialog,.error-page,[data-scroll-area]';
const svgNS='http://www.w3.org/2000/svg';
let sequence=0;
const visible=node=>node.checkVisibility?node.checkVisibility():node.getClientRects().length>0;

export class ScrollArea {
 constructor(node,manager){
  Object.assign(this,{node,manager,offset:0,children:new Set(),originalTranslations:new Map(),rubber:new SystemRubberBand(manager.look.elasticity,manager.look.bouncebackStrength),axes:{x:{overflow:false},y:{overflow:false}}});
  const document=node.ownerDocument,win=this.win=document.defaultView;
  this.root=!!manager.page&&node===node.ownerDocument.scrollingElement;
  this.abort=new AbortController();const options={signal:this.abort.signal};
  this.previousPadding=node.style.getPropertyValue('--scroll-native-padding');
  if(!manager.page)node.style.setProperty('--scroll-native-padding',win.getComputedStyle(node).paddingRight);
  this.assignedId=!node.id;if(this.assignedId)node.id=`app-scroll-area-${++sequence}`;
  this.layer=document.createElement('div');this.layer.className='scrollbar-layer';this.layer.setAttribute('role','presentation');
  node.classList.add('scroll-managed');setScrollReady(node,false);this.topLayer=attachScrollLayer(node,this.layer,!!manager.page);
  node.addEventListener('pointerenter',()=>{this.layer.dataset.hovered='true';},options);
  node.addEventListener('pointerleave',()=>{delete this.layer.dataset.hovered;},options);
  if(!this.topLayer)this.layer.addEventListener('wheel',event=>this.input('layerWheel',event),{...options,passive:false});
  (this.root?node.ownerDocument:node).addEventListener('scroll',()=>this.scrolled(),{...options,passive:true});
  // Only a cancelable reversal of visible boundary stretch is consumed. Normal
  // scrolling, outward wheel input, and all native touch panning remain native.
  node.addEventListener('wheel',event=>this.input('wheel',event),{...options,passive:prefersNativeElastic(win)});
  node.addEventListener('touchstart',event=>this.input('touchStart',event),{...options,passive:true});
  node.addEventListener('touchmove',event=>this.input('touchMove',event),{...options,passive:true});
  node.dataset.elasticDriver='native';
  this.resize=new win.ResizeObserver(()=>{this.extentDirty=true;manager.schedule();});this.resize.observe(node);this.observeChildren();
 }
 createScrollbar(){
  const node=this.node,document=node.ownerDocument,options={signal:this.abort.signal};
  const svgNode=(name,className)=>{const svg=document.createElementNS(svgNS,name);svg.setAttribute('class',className);return svg;};
  this.svg=svgNode('svg','scrollbar-svg');this.layer.append(this.svg);
  for(const axis of ['y','x']){
   const rail=svgNode('path','scrollbar-rail scrollbar-track'),railHit=svgNode('path','scrollbar-rail-hit'),thumb=svgNode('path','scrollbar-thumb'),hit=svgNode('path','scrollbar-hit');
   rail.setAttribute('aria-hidden','true');railHit.setAttribute('aria-hidden','true');thumb.setAttribute('aria-hidden','true');
   for(const part of [rail,railHit,thumb,hit]){part.setAttribute('shape-rendering','geometricPrecision');part.setAttribute('vector-effect','non-scaling-stroke');}
   hit.setAttribute('role','scrollbar');hit.setAttribute('aria-controls',node.id);hit.setAttribute('aria-orientation',axis==='y'?'vertical':'horizontal');hit.setAttribute('aria-valuemin','0');hit.tabIndex=0;
   hit.setAttribute('aria-label',`${node.getAttribute('aria-label')||node.getAttribute('aria-labelledby')&&document.getElementById(node.getAttribute('aria-labelledby'))?.textContent||'Panel'} ${axis==='y'?'vertical':'horizontal'} scrollbar`);
   this.svg.append(rail,railHit,thumb,hit);this.axes[axis]={rail,railHit,thumb,hit};
   railHit.addEventListener('pointerdown',event=>this.jumpToTrack(event,axis),options);
   hit.addEventListener('pointerdown',event=>this.dragStart(event,axis),options);
   hit.addEventListener('pointermove',event=>this.dragMove(event),options);
   hit.addEventListener('pointerup',event=>this.dragEnd(event),options);
   hit.addEventListener('pointercancel',event=>this.dragEnd(event),options);
   hit.addEventListener('lostpointercapture',event=>this.dragEnd(event),options);
   hit.addEventListener('keydown',event=>this.key(event,axis),options);
   hit.addEventListener('focus',()=>{this.layer.dataset.focus=axis;},options);
   hit.addEventListener('blur',()=>{delete this.layer.dataset.focus;},options);
  }
 }
 observeChildren(){
  for(const child of [...this.children.keys()])if(child.parentElement!==this.node){this.resize.unobserve(child);this.restoreChild(child);this.children.delete(child);}
  for(const child of this.node.children)if(child!==this.layer&&!this.children.has(child)){this.children.add(child);this.resize.observe(child);}
 }
 viewport(axis='y'){const size=this.node[axis==='y'?'clientHeight':'clientWidth'];return this.root&&!size?(axis==='y'?this.win.innerHeight:this.win.innerWidth):size;}
 elasticViewport(){return this.root?Math.min(this.viewport(),visualViewportBounds(this.win).height):this.viewport();}
 overflow(style,axis='y'){
  let value=style[axis==='y'?'overflowY':'overflowX'];
  if(this.root&&value==='visible')value=this.win.getComputedStyle(this.node.ownerDocument.body)[axis==='y'?'overflowY':'overflowX'];
  return this.root?!/hidden|clip/.test(value):/auto|scroll/.test(value);
 }
 scrollState(axis='y',style=this.win.getComputedStyle(this.node)){
  const vertical=axis==='y',reversed=!this.root&&(vertical?style.flexDirection==='column-reverse':style.direction==='rtl');
  const extent=vertical&&this.appliedOffset?this.naturalExtent:this.node[vertical?'scrollHeight':'scrollWidth'];
  return nativeScrollSnapshot(this.node[vertical?'scrollTop':'scrollLeft'],extent,this.viewport(axis),reversed);
 }
 nativeBounceEnabled(){
  if(this.manager.page){
   const behavior=this.win.getComputedStyle(this.node).overscrollBehaviorY;
   if(behavior==='none'||this.root&&this.win.getComputedStyle(this.node.ownerDocument.body).overscrollBehaviorY==='none')return false;
  }
  return (this.manager.page||!this.node.matches('.bookmarks-bar'))&&nativeElasticMode(this.manager.look,this.manager.reducedMotion?.()??(this.manager.look.motion===false||!!this.win.matchMedia?.('(prefers-reduced-motion: reduce)').matches))==='on';}
 input(method,event){
  if(this.failed)return;
  try{this[method](event);}catch{this.fallback('input-effect-failed');}
 }
 layerWheel(event){
  // Only the detached SVG hit strip needs forwarding to its associated panel.
  // Ordinary in-bounds content scrolling remains native.
  if(event.defaultPrevented||!event.cancelable||event.ctrlKey)return;const movement=wheelMovement(event,this.viewport());if(!movement)return;
  if(rangeInteractionActive(this.manager))return;
  this.wheel(event,true);if(event.defaultPrevented)return;
  event.preventDefault();if(!event.defaultPrevented)return;
  this.forwardWheel(movement.x||((event.shiftKey||!this.axes.y.overflow)?movement.y:0),!event.shiftKey&&this.axes.y.overflow?movement.y:0);this.manager.schedule();
 }
 canFallback(){return !rangeInteractionActive(this.manager)&&!prefersNativeElastic(this.win)&&!this.nativeObserved&&!this.failed&&this.manager.look.customScrollbars&&this.nativeBounceEnabled()&&!this.drag;}
 scrolled(){
  // Never clamp scrollTop or overwrite native momentum in a scroll callback.
  const state=this.scrollState();if(this.rubber.offset&&!atScrollBoundary(state,-this.rubber.offset))this.resetBounce();
  this.manager.schedule();
 }
 resetBounce(){this.rubber.reset();this.offset=0;this.applyBounce(0);}
 restoreChild(child){const original=this.originalTranslations.get(child);if(!original)return;child.style.translate=original.inline;this.manager.ownStyle?.(child);this.originalTranslations.delete(child);}
 applyBounce(offset){
  if(offset&&!this.appliedOffset)this.naturalExtent=this.node.scrollHeight;
  for(const child of this.children){
   if(child===this.layer||['HEAD','STYLE','SCRIPT','LINK'].includes(child.tagName))continue;
   if(!offset){this.restoreChild(child);continue;}
   let original=this.originalTranslations.get(child);if(!original){original={inline:child.style.translate,computed:this.win.getComputedStyle(child).translate||child.style.translate};this.originalTranslations.set(child,original);}
   const value=translatedValue(original.computed,offset);if(child.style.translate!==value){child.style.translate=value;this.manager.ownStyle?.(child);}
  }
  this.appliedOffset=offset;
 }
 wheel(event,fromLayer=false){
  const movement=wheelMovement(event,this.viewport());
  if(movement&&(!movement.y||Math.abs(movement.x)>Math.abs(movement.y)))return;
  this.touch=null;
  if(!this.canFallback()||event.defaultPrevented||event.ctrlKey||event.shiftKey||!movement||!movement.y||Math.abs(movement.x)>Math.abs(movement.y)||!fromLayer&&(!ownsScrollGesture(event,this.node)||this.controlOwnsWheel(event))){
   this.resetBounce();this.manager.schedule();return;
  }
  const state=this.scrollState(),now=this.win.performance.now();
  if(Math.abs(state.overscroll)>SCROLL_EDGE_TOLERANCE&&(!this.appliedOffset||state.overscroll*this.appliedOffset>0)){this.nativeObserved=true;this.resetBounce();this.manager.schedule();return;}
  this.rubber.setStrength(this.manager.look.elasticity);this.rubber.setBouncebackStrength(this.manager.look.bouncebackStrength,now);this.rubber.sample(now);
  if(state.maximum<=1||!this.overflow(this.win.getComputedStyle(this.node))){this.resetBounce();this.manager.schedule();return;}
  if(this.rubber.offset&&!atScrollBoundary(state,-this.rubber.offset))this.resetBounce();
  if(this.rubber.offset*movement.y>0){
   this.reverseWheel(event,movement,now);
  }else if(atScrollBoundary(state,movement.y)){
   this.offset=this.rubber.wheel(movement.y,this.elasticViewport(),now);this.applyBounce(this.offset);
  }else this.resetBounce();
  this.manager.schedule();
 }
 controlOwnsWheel(event){
  if(this.manager.page)return event.target?.closest?.('textarea,select,[contenteditable]:not([contenteditable="false"]),input:not([type="range"])');
  return controlOwnsWheel(event,this.node);
 }
 reverseWheel(event,movement,now){
  // No state or timeout may hold native input hostage. If cancellation is not
  // possible, drop decoration and let the browser apply the complete event.
  if(!event.cancelable||typeof this.node.scrollBy!=='function'){this.resetBounce();return;}
  const remaining=this.rubber.consume(movement.y,now);
  this.offset=this.rubber.offset;this.applyBounce(this.offset);
  event.preventDefault();
  if(!event.defaultPrevented){this.resetBounce();return;}
  // Complete this one input synchronously. Restoring translations above occurs
  // before the remainder moves real content; no scroll/animation callback writes
  // scrollTop, clamps momentum, or retries this event later.
  if(remaining||movement.x)this.forwardWheel(movement.x,remaining);
 }
 forwardWheel(x,y){
  try{this.node.scrollBy({left:x,top:y,behavior:'instant'});}
  catch{
   // A missing/overridden scrollBy must not silently lose an already consumed
   // event. This bounded one-event fallback is never used by the render loop.
   if(x)this.node.scrollLeft+=x;if(y)this.node.scrollTop+=y;
  }
 }
 touchStart(event){
  if(!this.canFallback()||event.defaultPrevented||!ownsScrollGesture(event,this.node))return;
  this.touch=null;
  if(event.touches?.length!==1||event.target.closest?.('input,textarea,select,[contenteditable]')){this.resetBounce();this.manager.schedule();return;}
  this.rubber.beginTouch(this.win.performance.now());
  const finger=event.touches[0];this.touch={id:finger.identifier,x:finger.clientX,y:finger.clientY,target:event.target};this.manager.schedule();
 }
 touchMove(event){
  if(!this.touch)return;const finger=Array.from(event.touches||[]).find(item=>item.identifier===this.touch.id);
  if(!finger||event.touches?.length!==1||!this.canFallback()){this.touchEnd({type:'touchcancel'});return;}
  const dx=this.touch.x-finger.clientX,dy=this.touch.y-finger.clientY;this.touch={...this.touch,x:finger.clientX,y:finger.clientY};
  if(event.defaultPrevented||Math.abs(dx)>Math.abs(dy)||event.target.closest?.('input,textarea,select,[contenteditable]')||!ownsScrollGesture(event,this.node)){this.touchEnd({type:'touchcancel'});return;}
  if(!dy)return;
  const state=this.scrollState();
  if(Math.abs(state.overscroll)>SCROLL_EDGE_TOLERANCE){this.nativeObserved=true;this.touchEnd({type:'touchcancel'});return;}
  // Draw only an outward pull at an already confirmed boundary. Reversal and
  // in-bounds movement immediately yield to native panning, without consuming
  // even a fraction of the browser's scroll delta.
  if(state.maximum<=1||!this.overflow(this.win.getComputedStyle(this.node))||!atScrollBoundary(state,dy)){this.resetBounce();this.manager.schedule();return;}
  const now=this.win.performance.now();this.rubber.setStrength(this.manager.look.elasticity);this.rubber.setBouncebackStrength(this.manager.look.bouncebackStrength,now);
  this.offset=this.rubber.touch(dy,this.elasticViewport(),now);this.applyBounce(this.offset);this.manager.schedule();
 }
 touchEnd(event){
  if(!this.touch)return;this.touch=null;
  if(event?.type==='touchcancel'||event?.type==='pointercancel')this.resetBounce();else this.rubber.release(this.win.performance.now());
  this.manager.schedule();
 }

 cancelGesture(schedule=true){
  this.touch=null;this.resetBounce();
  if(this.drag){const {axis,id}=this.drag;this.drag=null;delete this.layer.dataset.dragging;try{this.axes[axis].hit.releasePointerCapture(id);}catch{}}
  if(schedule)this.manager.schedule();
 }
 hide(){this.displayed=false;hideScrollLayer(this.layer,this.topLayer);}
 fallback(reason='unexpected-update-error'){this.failureReason=reason;this.cancelGesture(false);this.hide();this.failed=true;this.resize.disconnect();this.children.clear();setScrollReady(this.node,false);this.node.dataset.elastic='false';}
 update(now){
  if(this.failed)return false;
  const overlay=this.topLayer?this.manager.overlay:this.manager.modal;
  if((overlay&&!overlay.contains(this.node))||!visible(this.node)){
   if(this.touch||this.drag||this.offset||this.rubber.active)this.cancelGesture(false);
   if(this.displayed)this.hide();
   return false;
  }
  if(this.extentDirty){this.extentDirty=false;if(this.appliedOffset){const offset=this.appliedOffset;this.applyBounce(0);this.applyBounce(offset);}}
  this.observeChildren();this.rubber.setStrength(this.manager.look.elasticity);this.rubber.setBouncebackStrength(this.manager.look.bouncebackStrength,now);
  const style=this.win.getComputedStyle(this.node),state=this.scrollState('y',style);
  // A fitting popup never needs an SVG overlay during its entry or exit.
  // Resize and mutation observers still wake this area if it gains overflow.
  if((!this.overflow(style)||state.maximum<=1)&&(!this.overflow(style,'x')||this.scrollState('x',style).maximum<=1)){
   this.cancelGesture(false);this.hide();setScrollReady(this.node,false);
   for(const axis of Object.values(this.axes)){axis.overflow=false;axis.maximum=0;}
   Object.assign(this.node.dataset,{scrollX:'false',scrollY:'false',elasticDriver:'native',elasticOffset:'0',elastic:String(this.nativeBounceEnabled())});
   return false;
  }
  // Native bounce can begin after the wheel's default action, even when this
  // frame already has decoration. Yield at the same edge before double-painting.
  if(Math.abs(state.overscroll)>SCROLL_EDGE_TOLERANCE&&(!this.appliedOffset||state.overscroll*this.appliedOffset>0))this.nativeObserved=true;
  const fallback=this.canFallback();
  if(this.rubber.offset&&!atScrollBoundary(state,-this.rubber.offset))this.resetBounce();
  if(!fallback)this.resetBounce();
  if(this.touch?.target?.isConnected===false)this.touchEnd({type:'touchcancel'});
  const nativeOffset=!rangeInteractionActive(this.manager)&&!fallback&&this.nativeBounceEnabled()&&Math.abs(state.overscroll)>.5?state.overscroll:0;
  this.offset=nativeOffset||this.rubber.sample(now);this.applyBounce(nativeOffset?0:this.offset);
  this.node.dataset.elasticDriver=fallback&&this.rubber.offset?(this.rubber.source||'touch'):'native';
  this.node.dataset.elasticOffset=String(this.offset);
  const viewport=visualViewportBounds(this.win);
  const rect=this.root?viewport:this.node.getBoundingClientRect(),sx=this.root?1:rect.width/Math.max(1,this.node.offsetWidth),sy=this.root?1:rect.height/Math.max(1,this.node.offsetHeight);
  const left=this.root?rect.left:rect.left+parseFloat(style.borderLeftWidth)*sx,top=this.root?rect.top:rect.top+parseFloat(style.borderTopWidth)*sy,width=(this.root?Math.min(rect.width,this.viewport('x')):this.viewport('x'))*sx,height=(this.root?Math.min(rect.height,this.viewport()):this.viewport())*sy;
  if(width<24||height<24){this.cancelGesture(false);this.hide();setScrollReady(this.node,false);return false;}
  let opacity=1,moving=false,zIndex=35,clip={left:Math.max(viewport.left,left),top:Math.max(viewport.top,top),right:Math.min(viewport.right,left+width),bottom:Math.min(viewport.bottom,top+height)};
  for(let parent=this.node;parent;parent=parent.parentElement){
   const css=parent===this.node?style:this.win.getComputedStyle(parent);opacity*=Number(css.opacity);
   if(!this.topLayer&&Number.isFinite(parseFloat(css.zIndex)))zIndex=Math.max(zIndex,parseFloat(css.zIndex)+1);
   if(parent.getAnimations().some(animation=>animation.playState==='running'))moving=true;
   if(parent!==this.node&&/(auto|scroll|hidden|clip)/.test(css.overflowX+' '+css.overflowY)){
    const bounds=parent.getBoundingClientRect();clip.left=Math.max(clip.left,bounds.left);clip.right=Math.min(clip.right,bounds.right);clip.top=Math.max(clip.top,bounds.top);clip.bottom=Math.min(clip.bottom,bounds.bottom);
   }
  }
  if(clip.right<=clip.left||clip.bottom<=clip.top||opacity<.01){this.cancelGesture(false);this.hide();return moving;}
  Object.assign(this.layer.style,{left:`${left}px`,top:`${top}px`,width:`${width}px`,height:`${height}px`,opacity:String(opacity),zIndex:String(zIndex),clipPath:`inset(${Math.max(0,clip.top-top)}px ${Math.max(0,left+width-clip.right)}px ${Math.max(0,top+height-clip.bottom)}px ${Math.max(0,clip.left-left)}px)`});
  const logicalWidth=this.viewport('x'),logicalHeight=this.viewport();
  if(!this.svg)this.createScrollbar();
  this.svg.setAttribute('viewBox',`0 0 ${logicalWidth} ${logicalHeight}`);
  // Make the SVG renderable before asking the browser for path measurements.
  // Native scrollbars remain available until the resulting paths are valid.
  if(!revealScrollLayer(this.layer,this.topLayer)){this.fallback('layer-not-renderable');return false;}
  const radius=scrollTrackRadius(style,logicalWidth,logicalHeight,this.root?this.manager.look.viewportRadius:0);
  for(const axis of ['y','x']){
   const item=this.axes[axis],vertical=axis==='y',viewport=this.viewport(axis),extent=vertical?(this.appliedOffset?this.naturalExtent:this.node.scrollHeight):this.node.scrollWidth,position=this.scrollState(axis,style).position;
   item.maximum=Math.max(0,extent-viewport);const overflow=item.maximum>1&&this.overflow(style,axis);
   item.overflow=overflow;this.node.dataset[vertical?'scrollY':'scrollX']=String(overflow);
   for(const part of [item.rail,item.railHit,item.thumb,item.hit])part.style.display=overflow?'':'none';
   if(!overflow)continue;
   const track=trackGeometry(logicalWidth,logicalHeight,radius,axis,0);
   const offset=vertical?this.offset:0;
   const {path,restingLength}=offset?trackGeometry(logicalWidth,logicalHeight,radius,axis,offset,this.manager.look.elasticity):track;
   item.restingLength=restingLength;
   if(item.railPath!==track.path){
    item.railPath=track.path;
    item.rail.setAttribute('d',track.path);item.railHit.setAttribute('d',track.path);
   }
   if(item.path!==path){
    item.path=path;item.thumb.setAttribute('d',path);
    try{item.length=item.thumb.getTotalLength();}catch{this.fallback('track-measurement-failed');return false;}
    item.thumbKey=null;
   }
   if(!Number.isFinite(item.length)||item.length<=0){this.fallback('empty-track');return false;}
   const metrics=thumbMetrics(item.length,viewport,extent,position,vertical?this.offset:0,item.restingLength);item.metrics=metrics;
   try{this.paintThumb(item);}catch{this.fallback('thumb-measurement-failed');return false;}
   item.hit.setAttribute('aria-valuemax',String(Math.round(item.maximum)));item.hit.setAttribute('aria-valuenow',String(Math.round(clamp(position,0,item.maximum))));
  }
  if(this.axes.x.overflow||this.axes.y.overflow){this.displayed=true;if(setScrollReady(this.node,true))this.manager.schedule();}else this.hide();
  this.node.dataset.elastic=String(this.nativeBounceEnabled());
  return moving||nativeOffset!==0||this.rubber.active;
 }
 paintThumb(item){
  const {start,size,base}=item.metrics,key=`${start}:${size}`;
  if(item.thumbKey===key)return;
  item.thumbKey=key;const stroke=thumbStroke(item.length,start,size);
  for(const part of [item.thumb,item.hit]){part.setAttribute('d',item.path);part.setAttribute('stroke-dasharray',stroke.dasharray);part.setAttribute('stroke-dashoffset',stroke.dashoffset);part.dataset.start=String(start);part.dataset.length=String(size);}
  item.thumb.dataset.base=String(base);
 }
 project(event,axis){
  const rect=this.svg.getBoundingClientRect(),view=this.svg.viewBox.baseVal,item=this.axes[axis];
  return nearestTrackOffset(item.rail,item.length,(event.clientX-rect.left)*view.width/rect.width,(event.clientY-rect.top)*view.height/rect.height);
 }
 jumpToTrack(event,axis){
  const item=this.axes[axis];
  if(event.button!==0||event.isPrimary===false||!item.overflow)return;
  event.preventDefault();event.stopPropagation();this.resetBounce();this.update(this.win.performance.now());
  if(!item.overflow)return;
  const ratio=clamp((this.project(event,axis)-item.metrics.size/2)/Math.max(1,item.length-item.metrics.size),0,1);
  this.node[axis==='y'?'scrollTop':'scrollLeft']=this.scrollState(axis).minimum+item.maximum*ratio;
  this.manager.schedule();
 }
 dragStart(event,axis){
  if(event.button!==0||event.isPrimary===false||!this.axes[axis].overflow)return;event.preventDefault();event.stopPropagation();this.resetBounce();this.update(this.win.performance.now());
  const item=this.axes[axis];item.metrics=thumbMetrics(item.length,this.viewport(axis),axis==='y'?this.node.scrollHeight:this.node.scrollWidth,this.scrollState(axis).position,0,item.restingLength);
  this.paintThumb(item);
  this.drag={axis,id:event.pointerId,grab:this.project(event,axis)-item.metrics.start};this.layer.dataset.dragging=axis;item.hit.focus({preventScroll:true});item.hit.setPointerCapture(event.pointerId);this.manager.schedule();
 }
 dragMove(event){if(!this.drag||event.pointerId!==this.drag.id)return;event.preventDefault();const {axis,grab}=this.drag,item=this.axes[axis],ratio=clamp((this.project(event,axis)-grab)/Math.max(1,item.length-item.metrics.size),0,1);this.node[axis==='y'?'scrollTop':'scrollLeft']=this.scrollState(axis).minimum+ratio*item.maximum;this.manager.schedule();}
 dragEnd(event){if(!this.drag||event.pointerId!==this.drag.id)return;const item=this.axes[this.drag.axis];this.drag=null;delete this.layer.dataset.dragging;try{item.hit.releasePointerCapture(event.pointerId);}catch{}this.manager.schedule();}
 key(event,axis){
  const property=axis==='y'?'scrollTop':'scrollLeft',span=this.viewport(axis);
  const delta={ArrowDown:40,ArrowRight:40,ArrowUp:-40,ArrowLeft:-40,PageDown:span*.85,PageUp:-span*.85};
  if(!(event.key in delta)&&!['Home','End'].includes(event.key))return;
  event.preventDefault();event.stopPropagation();const state=this.scrollState(axis);this.node[property]=event.key==='Home'?state.minimum:event.key==='End'?state.minimum+state.maximum:this.node[property]+delta[event.key];this.manager.schedule();
 }
 destroy(){this.cancelGesture(false);this.hide();this.abort.abort();this.resize.disconnect();this.children.clear();this.layer.remove();this.node.classList.remove('scroll-managed');for(const key of ['scrollX','scrollY','scrollReady','elastic','elasticOffset','elasticDriver'])delete this.node.dataset[key];if(!this.manager.page){this.previousPadding?this.node.style.setProperty('--scroll-native-padding',this.previousPadding):this.node.style.removeProperty('--scroll-native-padding');}if(this.assignedId)this.node.removeAttribute('id');}
}

export function initializeScrolling(getAppearance,{win=window,immediate=false}={}){
 const {document}=win;
 const ownStyles=new WeakMap(),fontPanels=new WeakSet(),media=win.matchMedia('(prefers-reduced-motion: reduce)');
 const manager={reducedMotion:()=>manager.look.motion===false||media.matches,areas:new Map(),look:getAppearance(),frame:0,scanNeeded:true,ownStyle:node=>ownStyles.set(node,node.getAttribute('style'))};
 function draw(now){
  manager.frame=0;
  for(const [node,area] of manager.areas)if(!node.isConnected||!area.layer.isConnected||!manager.look.customScrollbars){area.destroy();manager.areas.delete(node);}
  if(manager.scanNeeded){
   manager.scanNeeded=false;
   if(manager.look.customScrollbars)for(const node of document.querySelectorAll(selector))if(!node.closest('.scrollbar-layer,.motion-ghost')&&!manager.areas.has(node))manager.areas.set(node,new ScrollArea(node,manager));
   for(const panel of document.querySelectorAll('.font-manager,.font-browser'))if(!fontPanels.has(panel)){
    fontPanels.add(panel);
    panel.addEventListener('wheel',fontPanelWheel,{capture:true,passive:false,signal:abort.signal});
   }
  }
  manager.modal=[...document.querySelectorAll('dialog[open]')].filter(visible).at(-1);
  manager.overlay=[...document.querySelectorAll('dialog[open],.dropdown-menu:not([data-motion-closing]),.context-menu:not([data-motion-closing]),.quick-settings:not([hidden]):not([data-motion-closing]),.request-monitor:not([hidden]):not([data-motion-closing]),.developer-popover:not([data-motion-closing]),.tab-audio-popover:not([data-motion-closing]),.error-tooltip')].filter(node=>visible(node)&&(!node.hasAttribute('popover')||node.matches(':popover-open'))).at(-1);
  let moving=false;for(const area of manager.areas.values())try{if(area.update(now))moving=true;}catch{area.fallback();}if(moving)manager.schedule();
 }
 manager.schedule=()=>{if(!manager.frame)manager.frame=win.requestAnimationFrame(draw);};
 manager.update=()=>{manager.look=getAppearance();document.documentElement.dataset.scrollbars=manager.look.customScrollbars?'on':'off';document.documentElement.dataset.nativeElastic=nativeElasticMode(manager.look,manager.reducedMotion());manager.scanNeeded=true;manager.schedule();};
 const observer=new win.MutationObserver(records=>{if(records.every(record=>record.target.closest?.('.scrollbar-layer')||record.attributeName==='style'&&ownStyles.get(record.target)===record.target.getAttribute?.('style')))return;manager.scanNeeded=true;manager.schedule();});
 observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','class','open','style']});
 const abort=new AbortController();for(const type of ['resize','orientationchange','scroll'])win.addEventListener(type,manager.schedule,{capture:true,passive:true,signal:abort.signal});
 // Wheel input over a font panel's chrome belongs to its own list. Native
 // input inside that list is untouched, including keyboard and touch scrolling.
 function fontPanelWheel(event){
  if(event.defaultPrevented||event.ctrlKey||event.shiftKey||rangeInteractionActive(manager))return;
  const panel=event.currentTarget;
  const list=panel.querySelector('.font-manager-list,.font-browser-list');if(!list)return;
  if(event.composedPath().includes(list)){
   if(list.scrollHeight>list.clientHeight+1)return;
   // A single-result list has nowhere to scroll but must not chain to Settings.
   if(event.cancelable&&event.deltaY&&!controlOwnsWheel(event,panel))event.preventDefault();
   return;
  }
  if(!event.cancelable||controlOwnsWheel(event,panel))return;
  const movement=wheelMovement(event,list.clientHeight);
  if(!movement?.y||Math.abs(movement.x)>Math.abs(movement.y))return;
  const area=manager.areas.get(list);
  area?.input('wheel',event,true);
  if(event.defaultPrevented)return;
  event.preventDefault();
  if(area)area.forwardWheel(0,movement.y);else list.scrollTop+=movement.y;
  manager.schedule();
 }
 bindScrollRecovery(manager,win,document,abort.signal);
 document.addEventListener('toggle',event=>{if(event.target.matches('[popover]:not(.scrollbar-layer)'))manager.schedule();},{capture:true,signal:abort.signal});
 for(const type of ['resize','scroll'])win.visualViewport?.addEventListener(type,manager.schedule,{passive:true,signal:abort.signal});
 media.addEventListener('change',manager.update,{signal:abort.signal});document.fonts?.addEventListener('loadingdone',manager.schedule,{signal:abort.signal});
 manager.destroy=()=>{win.cancelAnimationFrame(manager.frame);observer.disconnect();abort.abort();for(const area of manager.areas.values())area.destroy();manager.areas.clear();delete document.documentElement.dataset.scrollbars;delete document.documentElement.dataset.nativeElastic;};
 manager.update();
 if(immediate){win.cancelAnimationFrame(manager.frame);draw(win.performance.now());}
 return manager;
}

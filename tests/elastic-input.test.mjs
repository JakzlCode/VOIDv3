import test from 'node:test';
import assert from 'node:assert/strict';
import {ScrollArea} from '../public/scrolling.js';
import {nativeScrollSnapshot,nativeElasticMode,prefersNativeElastic,visualViewportBounds} from '../public/native-scroll.js';
import {wheelMovement,bindScrollRecovery,rangeInteractionActive} from '../public/elastic-input.js';

class Element extends EventTarget{
 constructor(tag='div'){
  super();this.tagName=tag.toUpperCase();this.nodeType=1;this.children=[];this.dataset={};this.attrs=new Map();this.listeners=[];this.isConnected=true;this.hidden=false;
  this.style={translate:'',getPropertyValue:()=>'',setProperty(){},removeProperty(){}};
  this.classList={add(){},remove(){}};this.scrollTop=0;this.scrollLeft=0;this.scrollHeight=1000;this.scrollWidth=300;this.clientHeight=200;this.clientWidth=300;this.offsetHeight=200;this.offsetWidth=300;
 }
 addEventListener(type,fn,options){this.listeners.push({type,options});super.addEventListener(type,fn,options);}
 setAttribute(name,value){this.attrs.set(name,String(value));}
 getAttribute(name){return this.attrs.get(name)??null;}
 removeAttribute(name){this.attrs.delete(name);}
 append(node){node.parentElement=this;this.children.push(node);}
 prepend(node){node.parentElement=this;this.children.unshift(node);}
 remove(){this.isConnected=false;if(this.parentElement)this.parentElement.children.splice(this.parentElement.children.indexOf(this),1);}
 closest(){return null;}
 checkVisibility(){return !this.hidden;}
 getBoundingClientRect(){return {left:20,top:20,width:parseFloat(this.style.width)||300,height:parseFloat(this.style.height)||200};}
 getAnimations(){return [];}
 scrollBy({left=0,top=0}){this.scrollLeft+=left;this.scrollTop=Math.max(0,Math.min(this.scrollHeight-this.clientHeight,this.scrollTop+top));}
 getTotalLength(){return 200;}
 getPointAtLength(value){return{x:293,y:value};}
 showPopover(){this.popoverOpen=true;}
 hidePopover(){this.popoverOpen=false;}
 matches(selector){return selector===':popover-open'&&!!this.popoverOpen;}
}
function fixture(t,{native=false,root=false}={}){
 const saved={CSS:globalThis.CSS,document:globalThis.document,ResizeObserver:globalThis.ResizeObserver,getComputedStyle:globalThis.getComputedStyle,innerWidth:globalThis.innerWidth,innerHeight:globalThis.innerHeight};
 const body=new Element('body'),doc=new EventTarget();Object.assign(doc,{body,documentElement:{dataset:{}},createElement:tag=>new Element(tag),createElementNS:(ns,tag)=>new Element(tag)});
 const node=new Element(root?'html':'div');node.id='test-panel';node.ownerDocument=doc;if(root)doc.scrollingElement=node;
 const child=new Element();child.ownerDocument=doc;child.style.translate='3px 4px';node.append(child);
 Object.assign(globalThis,{CSS:{supports:key=>key==='-webkit-overflow-scrolling'?native:true},document:doc,innerWidth:1200,innerHeight:900,ResizeObserver:class{constructor(notify){this.notify=notify;}observe(){}unobserve(){}disconnect(){}},getComputedStyle:()=>({paddingRight:'0px',borderLeftWidth:'0px',borderTopWidth:'0px',overflowX:'auto',overflowY:'auto',opacity:'1',zIndex:'auto',borderTopRightRadius:'16px',borderBottomRightRadius:'16px',flexDirection:'column',direction:'ltr'})});
 doc.defaultView=globalThis;
 const manager={page:root,look:{customScrollbars:true,elasticScrolling:true,radius:8},scheduled:0,reducedMotion:()=>false,schedule(){this.scheduled++;}};
 const area=new ScrollArea(node,manager);t.after(()=>{area.destroy();Object.assign(globalThis,saved);});return{area,node,child,doc,manager};
}


const inputEvent=(type,properties={})=>{const event=new Event(type,{cancelable:properties.cancelable!==false});Object.defineProperties(event,Object.fromEntries(Object.entries(properties).map(([key,value])=>[key,{value}])));return event;};
const finger=y=>({identifier:1,clientX:20,clientY:y});
const wheel=(deltaY,extra={})=>inputEvent('wheel',{deltaY,deltaX:0,deltaMode:0,...extra});
function nativePosition(node,initial=0){
 let position=initial;const writes=[];
 Object.defineProperty(node,'scrollTop',{configurable:true,get:()=>position,set:value=>{writes.push(value);position=value;}});
 node.scrollTo=value=>{writes.push(value);};
 node.scrollBy=value=>{writes.push(value);position=Math.max(0,Math.min(node.scrollHeight-node.clientHeight,position+value.top));node.scrollLeft+=value.left;};
 return {writes,get position(){return position;},move(value){position=value;},scroll(delta){position=Math.max(0,Math.min(node.scrollHeight-node.clientHeight,position+delta));}};
}
function recovery(t,setup){
 const {area,node,doc,manager}=setup,win=new EventTarget(),abort=new AbortController();manager.areas=new Map([[node,area]]);bindScrollRecovery(manager,win,doc,abort.signal);t.after(()=>abort.abort());return{win,abort};
}
function startTouch(node,y=200,target=node,path=[node]){const event=inputEvent('touchstart',{target,composedPath:()=>path,touches:[finger(y)]});node.dispatchEvent(event);assert.equal(event.defaultPrevented,false);}
function moveTouch(node,y,target=node,path=[node]){const event=inputEvent('touchmove',{target,composedPath:()=>path,touches:[finger(y)]});node.dispatchEvent(event);assert.equal(event.defaultPrevented,false);return event;}

test('wheel reversal has a scoped cancelable listener; touch and native-engine listeners stay passive',t=>{
 for(const native of [false,true]){
  const {node,doc}=fixture(t,{native});
  assert(node.listeners.filter(item=>item.type==='wheel').every(item=>item.options.passive===native));
  for(const type of ['touchstart','touchmove'])assert(node.listeners.filter(item=>item.type===type).every(item=>item.options.passive===true));
  assert(!node.listeners.some(item=>item.type==='scrollend'));assert.equal(doc.onwheel,undefined);
 }
});

test('rapid repeated bottom/top trackpad streams visibly pull and reverse without waiting for a release',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node,child,manager}=fixture(t),position=nativePosition(node,400);
 const step=(deltaY,extra={})=>{
  const event=wheel(deltaY,extra),before=position.position,writes=position.writes.length;node.dispatchEvent(event);
  const amount=wheelMovement(event,area.viewport()).y;
  if(!event.defaultPrevented){position.scroll(amount);assert.equal(position.writes.length,writes);}
  else {assert(before===0||before===800);assert(position.writes.length-writes<=1);}
  area.scrolled();if(now%3===0)area.update(now);assert(!area.failed);
  return event;
 };
 for(let cycle=0;cycle<60;cycle++){
  Object.assign(manager.look,{elasticity:cycle%2?200:130,bouncebackStrength:cycle%2?5:200});
  for(const direction of [1,-1]){
   for(let i=0;i<30;i++){now+=4;step(direction*48,{cancelable:i%2===0});}
   assert.equal(position.position,direction>0?800:0);
   for(let i=0;i<40;i++){now+=4;step(direction*.015625,{cancelable:false});}
   area.update(now);const held=area.offset;assert(held*direction<0);assert.notEqual(child.style.translate,'3px 4px');assert.match(area.axes.y.thumb.attrs.get('d'),/A/);
   now+=4;assert(step(-direction*.125).defaultPrevented);assert(Math.abs(area.offset)<Math.abs(held));
   now+=4;step(-direction*(Math.abs(area.offset)+.125));assert.equal(area.offset,0);assert.equal(position.position,(direction>0?800:0)-direction*.125);
   now+=4;step(-direction*1,{deltaMode:1});now+=4;step(-direction*.125,{deltaMode:2});assert.equal(child.style.translate,'3px 4px');
  }
 }
 area.update(now+10000);assert.equal(area.node.dataset.elasticDriver,'native');assert.equal(area.update(now+10001),false);
});

test('wheel input remains native during active slider drags, horizontal gestures, and pinch zoom',t=>{
 const f=fixture(t),{area,node,doc,manager,child}=f;recovery(t,f);
 const slider={localName:'input',type:'range',isConnected:true,closest:()=>null};
 doc.dispatchEvent(inputEvent('pointerdown',{target:slider,pointerId:1,pointerType:'mouse',button:0}));assert(rangeInteractionActive(manager));
 for(const properties of [{target:slider},{ctrlKey:true},{shiftKey:true},{deltaX:50},{defaultPrevented:true},{cancelable:false}]){
  const event=wheel(-40,properties);node.dispatchEvent(event);assert.equal(event.defaultPrevented,!!properties.defaultPrevented);assert.equal(area.offset,0);assert.equal(child.style.translate,'3px 4px');
 }
 doc.dispatchEvent(inputEvent('pointerup',{pointerId:1}));assert.equal(rangeInteractionActive(manager),false);
});

test('Settings wheel events yield only to controls that own vertical wheel input',t=>{
 const {area,node}=fixture(t);
 const plain={closest:()=>true,matches:()=>false};
 const wheelConsumer={matches:selector=>selector.includes(':focus')};
 const signal=(target,path)=>wheel(-80,{target,composedPath:()=>path});

 for(const target of [plain,{closest:()=>null}]){
  const event=signal(target,[target,node]);
  node.dispatchEvent(event);
  assert(area.offset>0);
  assert.equal(event.defaultPrevented,false);
  area.resetBounce();
 }
 // A retargeted event still belongs to the focused native control in its path.
 const event=signal(plain,[wheelConsumer,plain,node]);
 node.dispatchEvent(event);
 assert.equal(area.offset,0);
 assert.equal(event.defaultPrevented,false);

 // A handled wheel event or independently scrolling editor never stretches the outer panel.
 const editor=new Element('textarea');
 const handled=signal(plain,[plain,node]);handled.preventDefault();
 for(const event of [signal(editor,[editor,node]),handled]){
  node.dispatchEvent(event);
  assert.equal(area.offset,0);
 }
});

test('proxied page controls retain their original wheel guard',t=>{
 const {area,node}=fixture(t,{root:true});
 const textInput={closest:selector=>selector.includes('input:not'),matches:()=>false};
 const event=wheel(-80,{target:textInput,composedPath:()=>[textInput,node]});
 node.dispatchEvent(event);
 assert.equal(area.offset,0);
 assert.equal(event.defaultPrevented,false);
});

test('native snapshots retain fractional and reversed ranges without artificial clamping',()=>{
 assert.deepEqual(nativeScrollSnapshot(123.5,1000,200),{position:123.5,maximum:800,minimum:0,overscroll:0});
 assert.deepEqual(nativeScrollSnapshot(-24,1000,200),{position:0,maximum:800,minimum:0,overscroll:24});
 assert.deepEqual(nativeScrollSnapshot(830,1000,200),{position:800,maximum:800,minimum:0,overscroll:-30});
 assert.deepEqual(nativeScrollSnapshot(-400,1000,200,true),{position:400,maximum:800,minimum:-800,overscroll:0});
});

test('Safari and iOS retain native bounce and momentum; the SVG only observes the browser position',t=>{
 const {area,node,child}=fixture(t,{native:true}),position=nativePosition(node);
 assert(prefersNativeElastic({CSS:{supports:()=>true}}));assert.equal(prefersNativeElastic({CSS:{supports:()=>false}}),false);
 for(const raw of [-30,0,200,800,830,800,300]){
  position.move(raw);area.scrolled();area.update(0);
  assert.equal(area.offset,nativeScrollSnapshot(raw,1000,200).overscroll);assert.equal(position.position,raw);assert.deepEqual(position.writes,[]);assert.equal(child.style.translate,'3px 4px');
  assert.equal(area.node.dataset.elasticDriver,'native');assert.doesNotMatch(area.axes.y.rail.attrs.get('d'),/ A /);assert.equal(area.axes.y.thumb.attrs.get('d').includes(' A '),Math.abs(area.offset)>0);
 }
 startTouch(node);moveTouch(node,240);node.dispatchEvent(wheel(-100));assert.equal(area.rubber.offset,0);assert.deepEqual(position.writes,[]);
});

test('actual native bounce disables the touch fallback without a duplicate content transform',t=>{
 const {area,node,child}=fixture(t);node.scrollTop=-24;area.update(0);assert(area.nativeObserved);assert.equal(area.canFallback(),false);assert.equal(area.offset,24);
 startTouch(node);moveTouch(node,240);assert.equal(area.rubber.offset,0);assert.equal(child.style.translate,'3px 4px');
 node.scrollTop=100;area.update(1);assert.equal(area.offset,0);assert.equal(area.axes.y.hit.attrs.get('aria-valuenow'),'100');
});

test('direct-touch pulls at both confirmed edges stay held and release immediately through one shared spring',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const f=fixture(t),{area,node,doc,child}=f;recovery(t,f);const position=nativePosition(node);
 const traces=[];
 for(const bottom of [false,true]){
  area.cancelGesture(false);position.move(bottom?800:0);const direction=bottom?-1:1,values=[];
  startTouch(node);
  for(let i=1;i<=8;i++){
   now+=16;moveTouch(node,200+direction*i*12);area.update(now);assert(bottom?area.offset<0:area.offset>0);values.push(Math.abs(area.offset));
   assert.equal(area.offset,area.rubber.offset);assert.doesNotMatch(area.axes.y.rail.attrs.get('d'),/ A /);assert.equal(area.axes.y.thumb.attrs.get('d').includes(' A '),Math.abs(area.offset)>0);
   const metrics=area.axes.y.metrics;assert(metrics.start>=0&&metrics.start+metrics.size<=area.axes.y.length+1e-8);
  }
  const held=area.offset;now+=1000;assert.equal(area.update(now),false);assert.equal(area.offset,held);assert.equal(area.rubber.started,null);assert.equal(node.dataset.elasticDriver,'touch');
  doc.dispatchEvent(inputEvent('touchend',{touches:[]}));assert.equal(area.rubber.started,now);assert.equal(area.rubber.held,false);const released=now;
  for(const elapsed of [1,16,64,128,256,512,1024,2048]){now=released+elapsed;area.update(now);values.push(Math.abs(area.offset));}
  assert.equal(area.offset,0);assert.equal(area.rubber.active,false);assert.equal(child.style.translate,'3px 4px');assert.deepEqual(position.writes,[]);traces.push(values);now+=100;
 }
 traces[0].forEach((value,index)=>assert(Math.abs(value-traces[1][index])<1e-8));
});

test('touch reversal immediately yields to native panning at either edge without consuming displacement or leftover input',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node,child}=fixture(t),position=nativePosition(node);
 for(const bottom of [false,true]){
  area.cancelGesture(false);position.move(bottom?800:0);const direction=bottom?-1:1;
  startTouch(node);now+=16;moveTouch(node,200+direction*80);area.update(now);assert(area.offset);
  now+=16;moveTouch(node,200+direction*79.875);
  assert.equal(area.offset,0);assert.equal(child.style.translate,'3px 4px');assert.equal(area.rubber.active,false);
  position.scroll(direction*.125);area.scrolled();area.update(now);assert.equal(position.position,bottom?799.875:.125);assert.deepEqual(position.writes,[]);
 }
});

test('wheel reversal interrupts a touch return or pull and forwards the exact remaining delta',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node,child}=fixture(t),position=nativePosition(node);
 for(const release of [false,true]){
  area.cancelGesture(false);position.move(0);startTouch(node);now+=16;moveTouch(node,280);area.update(now);assert(area.offset>0);
  if(release){area.touchEnd();now+=16;area.update(now);assert(area.rubber.active);}
  const held=area.rubber.offset,event=wheel(held+.125);node.dispatchEvent(event);assert.equal(event.defaultPrevented,true);assert.equal(area.rubber.active,false);assert.equal(area.rubber.held,false);assert.equal(area.touch,null);assert.equal(child.style.translate,'3px 4px');
  area.scrolled();area.update(++now);assert.equal(position.position,.125);assert.equal(area.offset,0);assert.equal(position.writes.at(-1).top,.125);

 }
});

test('new touch input regrabs the sampled return without waiting, jumping, or starting a second spring',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node}=fixture(t);
 startTouch(node);now=16;moveTouch(node,260);area.update(now);area.touchEnd();now=32;area.update(now);const current=area.offset;
 startTouch(node,260);assert.equal(area.rubber.offset,current);assert.equal(area.rubber.started,null);now=48;moveTouch(node,270);area.update(now);assert(area.offset>current);assert.equal(area.rubber.active,false);
 area.touchEnd();now=3000;area.update(now);assert.equal(area.offset,0);assert.equal(area.rubber.active,false);
});

test('touch input only decorates an already confirmed boundary and never simulates in-bounds scrolling',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node,child}=fixture(t),position=nativePosition(node,5);
 startTouch(node);now=16;moveTouch(node,240);assert.equal(area.rubber.offset,0);assert.equal(child.style.translate,'3px 4px');assert.equal(position.position,5);
 position.move(0);area.scrolled();now=32;moveTouch(node,250);area.update(now);assert(area.offset>0);assert.deepEqual(position.writes,[]);
});

test('nested scrollers exclusively own their touch decoration; parents never cancel or take over wheel input',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node,manager,child}=fixture(t);child.id='nested-panel';child.ownerDocument=node.ownerDocument;child.scrollTop=800;
 const nested=new ScrollArea(child,manager);t.after(()=>nested.destroy());const path=[child,node];
 const begin=inputEvent('touchstart',{target:child,composedPath:()=>path,touches:[finger(200)]});child.dispatchEvent(begin);node.dispatchEvent(begin);assert(nested.touch);assert.equal(area.touch,undefined);
 now=16;const move=inputEvent('touchmove',{target:child,composedPath:()=>path,touches:[finger(140)]});child.dispatchEvent(move);node.dispatchEvent(move);nested.update(now);area.update(now);
 assert(nested.offset<0);assert.equal(area.offset,0);assert.equal(move.defaultPrevented,false);
 const event=wheel(-100,{target:child,composedPath:()=>path});child.dispatchEvent(event);node.dispatchEvent(event);assert.equal(event.defaultPrevented,true);assert.equal(nested.offset,0);assert.equal(area.offset,0);
});
test('wheel input over a nested owner clears an ancestor\'s old visual pull without taking its input',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node,child}=fixture(t);
 startTouch(node);now=16;moveTouch(node,260);area.update(now);assert(area.offset>0);
 const event=wheel(.125,{target:child,composedPath:()=>[child,node]});node.dispatchEvent(event);
 assert.equal(event.defaultPrevented,false);assert.equal(area.touch,null);assert.equal(area.offset,0);assert.equal(child.style.translate,'3px 4px');
});

test('touch cancellation, browser pointer takeover, pinch, and primary release clean up once',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const f=fixture(t),{area,node,doc,child}=f;recovery(t,f);
 const pull=()=>{startTouch(node);now+=16;moveTouch(node,260);area.update(now);assert(area.offset>0);};
 for(const type of ['touchcancel','pointercancel']){
  pull();doc.dispatchEvent(inputEvent(type,{touches:[],pointerId:1,pointerType:'touch',isPrimary:true}));assert.equal(area.offset,0);assert.equal(area.touch,null);assert.equal(area.rubber.active,false);assert.equal(child.style.translate,'3px 4px');
 }
 pull();let releases=0;const end=area.touchEnd.bind(area);area.touchEnd=event=>{releases++;end(event);};
 doc.dispatchEvent(inputEvent('pointerup',{pointerId:1,pointerType:'touch',isPrimary:true}));doc.dispatchEvent(inputEvent('touchend',{touches:[]}));assert.equal(releases,1);assert.equal(area.rubber.started,now);
 now+=3000;area.update(now);pull();node.dispatchEvent(inputEvent('touchstart',{touches:[finger(260),{...finger(260),identifier:2}]}));assert.equal(area.rubber.offset,0);assert.equal(area.touch,null);
});

test('hidden panels, settings changes, tab visibility, and disposal restore original styles and release gesture state',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const f=fixture(t),{area,node,manager,doc,child}=f,{win}=recovery(t,f);
 const pull=()=>{startTouch(node);now+=16;moveTouch(node,260);area.update(now);assert(area.offset>0);};
 pull();node.hidden=true;assert.equal(area.update(++now),false);assert.equal(area.rubber.held,false);assert.equal(child.style.translate,'3px 4px');node.hidden=false;
 pull();manager.look.elasticScrolling=false;area.update(++now);assert.equal(area.offset,0);assert.equal(child.style.translate,'3px 4px');manager.look.elasticScrolling=true;
 pull();manager.look.elasticity=0;area.update(++now);assert.equal(area.offset,0);manager.look.elasticity=130;
 pull();manager.reducedMotion=()=>true;area.update(++now);assert.equal(area.offset,0);manager.reducedMotion=()=>false;
 pull();win.dispatchEvent(new Event('blur'));assert.equal(area.offset,0);
 pull();doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));assert.equal(area.offset,0);doc.hidden=false;
 pull();area.destroy();assert.equal(child.style.translate,'3px 4px');assert.equal(node.dataset.elasticDriver,undefined);const scheduled=manager.scheduled;node.dispatchEvent(wheel(-10));assert.equal(manager.scheduled,scheduled);
});

test('live settings preserve touch position/physics independently and both directions reset correctly',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node,manager}=fixture(t);manager.look.elasticity=100;manager.look.bouncebackStrength=45;
 startTouch(node);now=16;moveTouch(node,260);area.update(now);const held=area.offset,stiffness=area.rubber.parameters.stiffness;
 manager.look.elasticity=200;area.update(now);assert.equal(area.offset,held*2);assert.equal(area.rubber.parameters.stiffness,stiffness);
 now+=100;area.update(now);area.touchEnd();now+=16;area.update(now);const current=area.offset;manager.look.bouncebackStrength=200;area.update(now);assert.equal(area.offset,current);assert.equal(area.rubber.parameters.stiffness,800);now+=16;area.update(now);assert(area.offset<current);
 now+=3000;area.update(now);assert.equal(area.offset,0);
});

test('root and fractional bottom metrics still use the actual client viewport without position correction',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node}=fixture(t,{root:true}),position=nativePosition(node,799.25);
 globalThis.innerHeight=215;globalThis.innerWidth=315;area.update(now);assert.equal(area.viewport(),200);assert.equal(area.scrollState().maximum,800);assert(!area.nativeObserved);
 startTouch(node);now=16;moveTouch(node,199.875);area.update(now);assert(area.offset<0);assert.equal(area.layer.style.height,'200px');assert.equal(area.layer.style.width,'300px');assert.deepEqual(position.writes,[]);
});

test('dynamic content growth releases a stale bottom pull; changing content sizes never clamps native scroll position',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node,child}=fixture(t),position=nativePosition(node,800);
 startTouch(node);now=16;moveTouch(node,150);area.update(now);assert(area.offset<0);
 node.scrollHeight=1600;area.resize.notify();area.update(++now);assert.equal(area.scrollState().maximum,1400);assert.equal(area.offset,0);assert.equal(child.style.translate,'3px 4px');assert.equal(position.position,800);assert.deepEqual(position.writes,[]);
 node.scrollHeight=180;position.move(0);area.resize.notify();area.update(++now);assert.equal(area.offset,0);assert.equal(area.axes.y.overflow,false);
});

test('native range gestures retain their capture and do not become custom scrolling gestures',t=>{
 const f=fixture(t),{area,node,doc,manager}=f;const {win}=recovery(t,f);
 const slider={localName:'input',type:'range',isConnected:true,closest:()=>null};
 for(const pointerType of ['mouse','pen','touch']){
  const down=inputEvent('pointerdown',{target:slider,pointerId:7,pointerType,button:0,isPrimary:true});doc.dispatchEvent(down);assert.equal(down.defaultPrevented,false);assert(rangeInteractionActive(manager));
  const event=wheel(-80,{target:slider,composedPath:()=>[slider,node]});node.dispatchEvent(event);assert.equal(event.defaultPrevented,false);assert.equal(area.offset,0);
  doc.dispatchEvent(inputEvent('pointerup',{pointerId:7}));assert.equal(rangeInteractionActive(manager),false);
 }
 doc.dispatchEvent(inputEvent('pointerdown',{target:slider,pointerId:7,pointerType:'mouse',button:0}));doc.dispatchEvent(inputEvent('pointermove',{pointerId:7,buttons:0}));assert.equal(rangeInteractionActive(manager),false);
 doc.dispatchEvent(inputEvent('pointerdown',{target:slider,pointerId:7,pointerType:'mouse',button:0}));win.dispatchEvent(new Event('blur'));assert.equal(rangeInteractionActive(manager),false);
});

test('only explicit scrollbar controls move native positions; detached-hit-strip forwarding stays isolated',t=>{
 const {area,node}=fixture(t);area.update(0);const event=key=>({key,preventDefault(){},stopPropagation(){}});
 area.key(event('End'),'y');assert.equal(node.scrollTop,800);area.key(event('Home'),'y');assert.equal(node.scrollTop,0);
 node.scrollBy=value=>{node.movement=value;};const overStrip=wheel(2,{deltaMode:1});area.layerWheel(overStrip);assert(overStrip.defaultPrevented);assert.deepEqual(node.movement,{left:0,top:32,behavior:'instant'});
 node.movement=null;const ordinary=wheel(2,{deltaMode:1});node.dispatchEvent(ordinary);assert.equal(ordinary.defaultPrevented,false);assert.equal(node.movement,null);
 for(const [mode,amount] of [[0,1],[1,16],[2,200]])assert.deepEqual(wheelMovement({deltaX:0,deltaY:1,deltaMode:mode},200),{x:0,y:amount});
});

test('visual viewport bounds, reduced motion, and zero elasticity keep their native policies',()=>{
 assert.equal(nativeElasticMode({elasticScrolling:true}),'on');assert.equal(nativeElasticMode({elasticScrolling:false}),'off');assert.equal(nativeElasticMode({elasticScrolling:true},true),'off');assert.equal(nativeElasticMode({elasticity:0}),'off');
 assert.deepEqual(visualViewportBounds({innerWidth:1200,innerHeight:800,visualViewport:{offsetLeft:12,offsetTop:45,width:390,height:520}}),{left:12,top:45,width:390,height:520,right:402,bottom:565});
});

test('wheel displacement and curved thumb visibly mirror at both ends and spring back together',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node,child}=fixture(t),position=nativePosition(node),traces=[];area.update(0);
 const resting=area.axes.y.rail.attrs.get('d');assert.doesNotMatch(resting,/ A /);
 for(const direction of [-1,1]){
  area.cancelGesture(false);position.move(direction<0?0:800);const trace=[];
  for(let i=0;i<8;i++){now+=16;const event=wheel(direction*24);node.dispatchEvent(event);assert(!event.defaultPrevented);area.update(now);assert(area.offset*direction<0);assert.match(child.style.translate,/calc/);assert.match(area.axes.y.thumb.attrs.get('d'),/A/);assert.doesNotMatch(area.axes.y.rail.attrs.get('d'),/ A /);assert.equal(area.axes.y.thumb.attrs.get('d').includes(' A '),Math.abs(area.offset)>0);trace.push(Math.abs(area.offset));}
  const end=area.rubber.releaseAt;for(const elapsed of [1,16,64,128,256,512,1024,2048]){now=end+elapsed;area.update(now);trace.push(Math.abs(area.offset));}
  assert.equal(area.offset,0);assert.equal(area.rubber.active,false);assert.equal(child.style.translate,'3px 4px');assert.equal(area.axes.y.rail.attrs.get('d'),resting);assert.deepEqual(position.writes,[]);traces.push(trace);now+=100;
 }
 traces[0].forEach((value,index)=>assert(Math.abs(value-traces[1][index])<1e-8));
});

test('uncancelable and failed-cancellation reversals yield the entire native delta immediately',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node,child}=fixture(t),position=nativePosition(node);
 for(const direction of [-1,1])for(const failed of [false,true]){
  area.cancelGesture(false);position.move(direction<0?0:800);node.dispatchEvent(wheel(direction*100000));area.update(now);assert(area.offset);
  now+=8;const event=wheel(-direction*.125,{cancelable:failed});if(failed)Object.defineProperty(event,'preventDefault',{value(){}});
  node.dispatchEvent(event);assert(!event.defaultPrevented);assert.equal(area.offset,0);assert.equal(child.style.translate,'3px 4px');assert.deepEqual(position.writes,[]);
  position.scroll(-direction*.125);area.scrolled();area.update(now);assert.equal(position.position,(direction<0?0:800)-direction*.125);
 }
});

test('the exact reversal remainder moves synchronously once, with original translations restored first',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node,child}=fixture(t),position=nativePosition(node);
 for(const direction of [-1,1])for(const deltaMode of [0,1,2]){
  area.cancelGesture(false);position.move(direction<0?0:800);node.dispatchEvent(wheel(direction*100000));const held=area.offset,unit=[1,16,200][deltaMode];
  const scroll=node.scrollBy;node.scrollBy=value=>{assert.equal(child.style.translate,'3px 4px');scroll(value);};
  const count=position.writes.length;now+=4;const event=wheel((held-direction*5)/unit,{deltaMode});node.dispatchEvent(event);
  assert(event.defaultPrevented);assert.equal(position.writes.length,count+1);assert(Math.abs(position.writes.at(-1).top+direction*5)<1e-8);assert.equal(position.writes.at(-1).behavior,'instant');assert.equal(area.offset,0);
  assert(Math.abs(position.position-((direction<0?0:800)-direction*5))<1e-8);node.scrollBy=scroll;
 }
});

test('springing and skipped frames never intercept in-bounds scrolling',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node,child}=fixture(t),position=nativePosition(node);
 for(const delay of [0,60,300,10000]){
  area.cancelGesture(false);position.move(0);node.dispatchEvent(wheel(-120));now+=delay;
  position.move(300);const event=wheel(40);node.dispatchEvent(event);assert(!event.defaultPrevented);assert.equal(area.offset,0);assert.equal(child.style.translate,'3px 4px');position.scroll(40);area.scrolled();area.update(now);assert.equal(position.position,340);assert.deepEqual(position.writes,[]);
 }
});

test('outward wheel decoration works when hovering a range control but yields throughout a native drag',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const f=fixture(t),{area,node,doc,manager}=f;recovery(t,f);
 const slider={localName:'input',type:'range',isConnected:true,closest:()=>null};
 node.dispatchEvent(wheel(-80,{target:slider,composedPath:()=>[slider,node]}));assert(area.offset>0);
 doc.dispatchEvent(inputEvent('pointerdown',{target:slider,pointerId:7,pointerType:'touch',button:0}));assert.equal(area.offset,0);
 node.dispatchEvent(wheel(-80,{target:slider,composedPath:()=>[slider,node]}));assert.equal(area.offset,0);assert(rangeInteractionActive(manager));
 doc.dispatchEvent(inputEvent('pointerup',{pointerId:7}));now+=16;node.dispatchEvent(wheel(-80,{target:slider,composedPath:()=>[slider,node]}));assert(area.offset>0);
});

test('effect exceptions clear displacement without swallowing native wheel input',t=>{
 const {area,node,child}=fixture(t);node.dispatchEvent(wheel(-80));assert(area.offset>0);
 area.rubber.wheel=()=>{throw new Error('Simulated drawing failure');};const event=wheel(-80);node.dispatchEvent(event);
 assert(!event.defaultPrevented);assert(area.failed);assert.equal(area.failureReason,'input-effect-failed');assert.equal(area.offset,0);assert.equal(child.style.translate,'3px 4px');assert.equal(area.rubber.active,false);assert.equal(node.dataset.scrollReady,'false');
 const next=wheel(200);node.dispatchEvent(next);assert(!next.defaultPrevented);
});

test('wheeling over the detached scrollbar uses the same edge effect and exact reversal once',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const {area,node,child}=fixture(t),position=nativePosition(node);area.update(now);
 const outward=wheel(-120);area.layer.dispatchEvent(outward);area.update(now);assert(outward.defaultPrevented);assert(area.offset>0);assert.match(area.axes.y.thumb.attrs.get('d'),/A/);
 const count=position.writes.length,held=area.offset;now+=4;const inward=wheel(held+15);area.layer.dispatchEvent(inward);
 assert(inward.defaultPrevented);assert.equal(position.writes.length,count+1);assert(Math.abs(position.position-15)<1e-8);assert.equal(area.offset,0);assert.equal(child.style.translate,'3px 4px');
});

test('wheel holds and returns are cleaned up on hidden panels, resize, focus loss, settings changes and disposal',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);const f=fixture(t),{area,node,child,manager}=f,{win}=recovery(t,f),position=nativePosition(node);
 const pull=()=>{position.move(800);node.dispatchEvent(wheel(120));area.update(now);assert(area.offset<0);};
 pull();node.hidden=true;assert.equal(area.update(++now),false);node.hidden=false;assert.equal(child.style.translate,'3px 4px');
 pull();node.scrollHeight=1600;area.resize.notify();area.update(++now);assert.equal(area.offset,0);node.scrollHeight=1000;
 pull();win.dispatchEvent(new Event('blur'));assert.equal(area.offset,0);
 pull();manager.look.elasticScrolling=false;area.update(++now);assert.equal(area.offset,0);manager.look.elasticScrolling=true;
 pull();area.destroy();assert.equal(area.rubber.active,false);assert.equal(child.style.translate,'3px 4px');const event=wheel(-30);node.dispatchEvent(event);assert(!event.defaultPrevented);
});

test('native overscroll arriving after the default action replaces wheel decoration on the first frame',t=>{
 for(const direction of [-1,1]){
  const {area,node,child}=fixture(t),position=nativePosition(node,direction<0?0:800);
  node.dispatchEvent(wheel(direction*120));assert(area.offset*direction<0);assert.notEqual(child.style.translate,'3px 4px');
  position.move((direction<0?0:800)+direction*15);area.update(performance.now());
  assert(area.nativeObserved);assert.equal(node.dataset.elasticDriver,'native');assert.equal(area.offset,-direction*15);assert.equal(child.style.translate,'3px 4px');assert.equal(area.rubber.active,false);assert.deepEqual(position.writes,[]);
 }
});


test('horizontal samples in a vertical wheel gesture do not reset the active stretch',t=>{
 let now=0;t.mock.method(performance,'now',()=>now);
 const {area,node}=fixture(t),position=nativePosition(node,800);
 assert.equal(position.position,800);
 const vertical=()=>node.dispatchEvent(wheel(3,{deltaMode:1}));
 vertical();const initial=area.offset;assert(initial<0);
 for(let i=0;i<12;i++){
  now+=5;node.dispatchEvent(wheel(.125,{deltaX:25}));
  assert(area.offset<0);
  now+=5;vertical();area.update(now);
 }
 assert(area.offset<=initial);
 area.update(3000);assert.equal(area.offset,0);
});

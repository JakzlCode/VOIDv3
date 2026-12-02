import test from 'node:test';
import assert from 'node:assert/strict';
import {TabDrag,tabInsertionIndex,tabPreviewLayout,tabScrollSpeed} from '../public/tab-drag.js';
import {TabManager} from '../public/tabs.js';

const boxes=[{id:'a',start:100,end:136},{id:'b',start:140,end:176},{id:'c',start:180,end:216}];
test('drop slots distinguish both halves of a tab, gaps, and space after the last tab',()=>{
 assert.equal(tabInsertionIndex(boxes,'a',150),0);assert.equal(tabInsertionIndex(boxes,'a',158),0);assert.equal(tabInsertionIndex(boxes,'a',170),1);
 assert.equal(tabInsertionIndex(boxes,'a',250),2);assert.equal(tabInsertionIndex(boxes,'c',80),0);
 assert.equal(tabInsertionIndex(boxes,'c',138),1);assert.equal(tabInsertionIndex(boxes,'c',200),2);
});
test('preview gaps and sibling shifts match the resulting order in both directions',()=>{
 const forward=tabPreviewLayout(boxes,'a',2,4),backward=tabPreviewLayout(boxes,'c',0,4);
 assert.equal(forward.start,180);assert.deepEqual([...forward.shifts.values()],[0,-40,-40]);
 assert.equal(backward.start,100);assert.deepEqual([...backward.shifts.values()],[40,40,0]);
 assert.equal(tabPreviewLayout(boxes,'b',1,4).start,140);
 assert.equal(tabPreviewLayout(boxes,'missing',0,4),null);
});
test('edge scrolling is bounded, directional, and idle away from the edges',()=>{
 assert.equal(tabScrollSpeed(160,100,220),0);assert.equal(tabScrollSpeed(80,100,220),-650);assert.equal(tabScrollSpeed(240,100,220),650);
 assert(tabScrollSpeed(105,100,220)<tabScrollSpeed(120,100,220));assert.equal(tabScrollSpeed(100,100,100),0);
});
test('reordering changes only order and preserves the active tab and live page state',()=>{
 const tabs=new TabManager(),first=tabs.active,second=tabs.create('https://example.com/'),third=tabs.create('https://example.org/');
 second.history=['https://example.com/one','https://example.com/two'];second.index=1;second.initialized=true;second.loading=true;
 const active=tabs.activeId;tabs.move(first.id,2);assert.deepEqual(tabs.tabs.map(tab=>tab.id),[second.id,third.id,first.id]);
 assert.equal(tabs.activeId,active);assert.equal(tabs.tabs[0],second);assert.equal(second.index,1);assert.equal(second.loading,true);
});

class Element extends EventTarget {
 constructor(){super();this.dataset={};this.style={translate:''};this.className='';this.attributesMap=new Map();this.isConnected=true;this.children=[];
  this.classList={add:name=>this.classList.toggle(name,true),remove:name=>this.classList.toggle(name,false),contains:name=>this.className.split(' ').includes(name),toggle:(name,on)=>{const names=new Set(this.className.split(' ').filter(Boolean));if(on)names.add(name);else names.delete(name);this.className=[...names].join(' ');}};
 }
 get attributes(){return [...this.attributesMap.keys()].map(name=>({name}));}
 setAttribute(name,value){this.attributesMap.set(name,value);}
 removeAttribute(name){this.attributesMap.delete(name);if(name==='data-tab-id')delete this.dataset.tabId;}
 querySelectorAll(){return [];}
 getAnimations(){return [];}
 matches(){return this.classList.contains('tab-row')&&!!this.dataset.tabId;}
 closest(selector){return selector==='[data-close-tab]'?null:this.matches()?this:null;}
 cloneNode(){const copy=new Element();copy.className=this.className;copy.dataset={...this.dataset};copy.attributesMap=new Map(this.attributesMap);return copy;}
 remove(){this.isConnected=false;if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(child=>child!==this);}
 getBoundingClientRect(){const left=parseFloat(this.style.left)||0,top=parseFloat(this.style.top)||0,width=parseFloat(this.style.width)||190,height=parseFloat(this.style.height)||36;return {left,top,right:left+width,bottom:top+height,width,height};}
}
function fixture(t,horizontal=false){
 const keys=['window','document','requestAnimationFrame','cancelAnimationFrame','getComputedStyle'],saved=Object.fromEntries(keys.map(key=>[key,globalThis[key]]));
 const frames=new Map();let sequence=0,layout=horizontal?'horizontal':'vertical';
 const body=new Element();body.append=(...nodes)=>{for(const node of nodes){body.children.push(node);node.parentElement=body;}};
 globalThis.document={body,documentElement:{dataset:{motion:'off'}},createElement:()=>new Element()};globalThis.window=new EventTarget();
 globalThis.requestAnimationFrame=fn=>{frames.set(++sequence,fn);return sequence;};globalThis.cancelAnimationFrame=id=>frames.delete(id);
 globalThis.getComputedStyle=()=>({columnGap:'4px',rowGap:'4px'});
 const strip=new Element();Object.assign(strip,{scrollLeft:0,scrollTop:0,clientWidth:420,clientHeight:120,scrollWidth:772,scrollHeight:156});
 strip.getBoundingClientRect=()=>({left:100,top:100,right:520,bottom:220,width:420,height:120});
 const host=new Element();host.getBoundingClientRect=()=>({left:100-strip.scrollLeft,top:100-strip.scrollTop});
 host.setPointerCapture=id=>{host.captured=id;};host.hasPointerCapture=id=>host.captured===id;host.releasePointerCapture=()=>{host.captured=null;};
 for(const id of ['a','b','c','d']){
  const row=new Element();row.dataset.tabId=id;row.className='tab-row';row.setAttribute('data-tab-id',id);row.parentElement=host;
  Object.defineProperties(row,{offsetLeft:{get:()=>horizontal?host.children.indexOf(row)*194:0},offsetTop:{get:()=>horizontal?0:host.children.indexOf(row)*40},offsetWidth:{get:()=>190},offsetHeight:{get:()=>36}});
  row.getBoundingClientRect=()=>{const base=host.getBoundingClientRect(),translate=row.style.translate.split(' '),left=base.left+row.offsetLeft+(parseFloat(translate[0])||0),top=base.top+row.offsetTop+(parseFloat(translate[1])||0);return {left,top,right:left+190,bottom:top+36,width:190,height:36};};
  host.children.push(row);
 }
 const moves=[],drag=new TabDrag(host,{strip,orientation:()=>layout,move:(id,index,before)=>{moves.push({id,index,before});const from=host.children.findIndex(row=>row.dataset.tabId===id),[row]=host.children.splice(from,1);host.children.splice(index,0,row);}});
 const event=(x,y,target=host.children[0])=>({target,button:0,isPrimary:true,pointerId:7,clientX:x,clientY:y,cancelable:true,preventDefault(){this.prevented=true;}});
 const flush=(time=16)=>{const next=[...frames.values()];frames.clear();for(const callback of next)callback(time);};
 t.after(()=>{drag.destroy();for(const key of keys)if(saved[key]===undefined)delete globalThis[key];else globalThis[key]=saved[key];});
 return {drag,host,strip,body,moves,event,flush,frames,setOrientation:value=>{layout=value;}};
}
test('ordinary clicks and the close button do not start a reorder',t=>{
 const {drag,host,event,moves}=fixture(t);drag.down(event(150,118));drag.pointerMove(event(152,119));assert.equal(drag.active,false);assert.equal(host.captured,undefined);drag.up(event(152,119));assert.equal(moves.length,0);
 const close={closest:selector=>selector==='[data-close-tab]'?{}:host.children[0]};drag.down(event(150,118,close));assert.equal(drag.state,null);
});
for(const horizontal of [false,true])test(`pointer capture and preview commit the exact ${horizontal?'horizontal':'vertical'} drop slot`,t=>{
 const {drag,host,body,event,moves}=fixture(t,horizontal);drag.down(event(150,118));
 const end=horizontal?event(550,118):event(150,199);drag.pointerMove(end);
 assert(drag.active);assert.equal(host.captured,7);assert.equal(drag.state.index,2);assert.equal(body.children.length,2);
 assert.equal(parseFloat(horizontal?drag.state.slot.style.left:drag.state.slot.style.top),horizontal?488:180);
 drag.up(end);assert.deepEqual(host.children.map(row=>row.dataset.tabId),['b','c','a','d']);assert.equal(moves.length,1);
 assert(moves[0].before.has(host.children[2]));assert.equal(body.children.length,0);assert.equal(host.captured,null);assert.equal(drag.active,false);
});
test('rapid release uses the latest pointer position before the next animation frame',t=>{
 const {drag,event,moves}=fixture(t);drag.down(event(150,118));drag.pointerMove(event(150,127));assert.equal(drag.state.index,0);
 drag.up(event(150,199));assert.equal(moves[0].index,2);
});
test('page/title updates retain the drag, but layout or tab membership changes cancel safely',t=>{
 const {drag,host,body,event,moves,setOrientation}=fixture(t);drag.down(event(150,118));drag.pointerMove(event(150,180));
 host.children[0].className='tab-row active';drag.sync();assert(drag.active);assert(host.children[0].classList.contains('tab-drag-source'));
 setOrientation('horizontal');drag.sync();assert.equal(drag.active,false);assert.equal(body.children.length,0);assert.equal(moves.length,0);
});
test('cancelled and outside drops clear previews and preserve the original order',t=>{
 const {drag,host,body,event,moves}=fixture(t);drag.down(event(150,118));drag.pointerMove(event(150,180));drag.up(event(1000,180));
 assert.equal(moves.length,0);assert.deepEqual(host.children.map(row=>row.dataset.tabId),['a','b','c','d']);assert.equal(body.children.length,0);assert(host.children.every(row=>row.style.translate===''));
});
test('edge dragging scrolls overflowing tabs and stops scheduling once the pointer leaves the edge',t=>{
 const {drag,strip,event,flush,frames}=fixture(t);drag.down(event(150,118));drag.pointerMove(event(150,219));flush();assert(strip.scrollTop>0);assert(frames.size>0);
 drag.pointerMove(event(150,160));flush(32);assert.equal(frames.size,0);drag.finish(false);
});
test('closing the dragged tab cancels without moving or leaking preview elements',t=>{
 const {drag,host,body,event,moves}=fixture(t);drag.down(event(150,118));drag.pointerMove(event(150,180));host.children.shift().isConnected=false;drag.sync();assert.equal(drag.active,false);assert.equal(body.children.length,0);assert.equal(moves.length,0);
});
test('a completed drag suppresses its synthetic click without blocking the next real click',t=>{
 const {drag,host,event}=fixture(t);let clicks=0;host.addEventListener('click',()=>clicks++);
 drag.down(event(150,118));drag.pointerMove(event(150,180));drag.up(event(150,180));
 const click=new Event('click',{cancelable:true});Object.defineProperty(click,'detail',{value:1});host.dispatchEvent(click);assert.equal(click.defaultPrevented,true);assert.equal(clicks,0);
 drag.down(event(150,118));drag.up(event(150,118));const next=new Event('click',{cancelable:true});Object.defineProperty(next,'detail',{value:1});host.dispatchEvent(next);assert.equal(next.defaultPrevented,false);assert.equal(clicks,1);
});
test('dropping back into the original slot cleans up without committing a stale reorder',t=>{
 const {drag,event,moves,body}=fixture(t);drag.down(event(150,118));drag.pointerMove(event(150,128));assert(drag.active);drag.up(event(150,128));assert.equal(moves.length,0);assert.equal(body.children.length,0);
});

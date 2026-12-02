import test from 'node:test';
import assert from 'node:assert/strict';
import {settingsNavigationState,initializeSettingsNavigation} from '../public/settings-navigation.js';

test('overflow arrows expose later Settings sections and disable at either boundary',()=>{
 const measurements={contentWidth:830,availableWidth:570,clientWidth:506,scrollWidth:830,scrollLeft:0};
 assert.deepEqual(settingsNavigationState(measurements),{overflow:true,canPrevious:false,canNext:true});
 assert.deepEqual(settingsNavigationState({...measurements,scrollLeft:160}),{overflow:true,canPrevious:true,canNext:true});
 assert.deepEqual(settingsNavigationState({...measurements,scrollLeft:324}),{overflow:true,canPrevious:true,canNext:false});
 assert.deepEqual(settingsNavigationState({...measurements,availableWidth:1000}),{overflow:false,canPrevious:false,canNext:false});
});
test('navigation handles resizing, click scrolling, reduced motion and listener cleanup',()=>{
 const previous=new EventTarget(),next=new EventTarget(),nav=new EventTarget();
 Object.assign(nav,{clientWidth:500,scrollWidth:850,scrollLeft:0,querySelector:()=>({offsetLeft:700,offsetWidth:150}),scrollBy(value){this.lastScroll=value;}});
 const row={clientWidth:560,querySelector:selector=>selector==='.settings-nav'?nav:selector.includes('previous')?previous:next};
 const oldStyle=globalThis.getComputedStyle,oldObserver=globalThis.ResizeObserver;let disconnected=false;
 globalThis.getComputedStyle=()=>({paddingRight:'0px'});globalThis.ResizeObserver=class{observe(){}disconnect(){disconnected=true;}};
 try{
  const navigation=initializeSettingsNavigation(row,{reducedMotion:()=>true});
  assert.equal(next.hidden,false);assert.equal(previous.disabled,true);
  next.dispatchEvent(new Event('click'));assert.deepEqual(nav.lastScroll,{left:350,behavior:'instant'});
  nav.scrollLeft=350;nav.dispatchEvent(new Event('scroll'));assert.equal(next.disabled,true);assert.equal(previous.disabled,false);
  row.clientWidth=900;navigation.update();assert.equal(previous.hidden,true);assert.equal(next.hidden,true);
  navigation.destroy();assert.equal(disconnected,true);nav.lastScroll=null;next.dispatchEvent(new Event('click'));assert.equal(nav.lastScroll,null);
 }finally{globalThis.getComputedStyle=oldStyle;globalThis.ResizeObserver=oldObserver;}
});

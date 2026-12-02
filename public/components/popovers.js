import {holdPopupSize} from './popup-size.js';

// One dismissal gesture per document. Native modal backdrops and anchored
// popovers both consume the click before it can activate the surface below.
const states=new WeakMap();
const modalOwners=new WeakMap();
const within=(node,target)=>!!target?.nodeType&&node?.contains(target);
const nativeModal=doc=>[...doc.querySelectorAll('dialog[open]:modal')].at(-1);
function topmost(doc,stack){
 const dialog=nativeModal(doc),top=stack.at(-1);
 return dialog&&!within(dialog,top?.panel)?{panel:dialog,modal:true,close:()=>dialog.close('cancel')}:top;
}
function outside(event,item){
 const path=event.composedPath();
 if(!item.modal)return !path.includes(item.anchor)&&(!item.panel||!path.includes(item.panel));
 const {left,right,top,bottom}=item.panel.getBoundingClientRect();
 return event.clientX<left||event.clientX>right||event.clientY<top||event.clientY>bottom;
}
function consume(event){event.preventDefault();event.stopImmediatePropagation();}

export function initializePopupDismissal(doc=globalThis.document){
 if(states.has(doc))return states.get(doc);
 const state={stack:[]};states.set(doc,state);
 let pressed;
 doc.addEventListener('pointerdown',event=>{
  pressed=null;
  if(event.button!==0)return;
  const item=topmost(doc,state.stack);
  if(item&&outside(event,item)){pressed=item;consume(event);}
 },true);
 doc.addEventListener('pointercancel',()=>{pressed=null;},true);
 doc.addEventListener('click',event=>{
  const item=pressed;pressed=null;
  if(!item||event.detail===0)return;
  consume(event);
  const current=topmost(doc,state.stack);
  if(current&&(current===item||item.modal&&current.modal&&current.panel===item.panel)&&outside(event,item))item.close(true);
 },true);
 doc.addEventListener('keydown',event=>{
  const item=topmost(doc,state.stack);
  if(event.key==='Escape'&&!event.defaultPrevented&&item&&!item.modal){consume(event);item.close(true);}
 },true);
 return state;
}

export function dismissTopPopover(){
 const state=states.get(document),item=state&&topmost(document,state.stack);
 if(item&&!item.modal)item.close(false);
}

export function rememberModalOwner(dialog){
 modalOwners.set(dialog,(dialog.ownerDocument||document).activeElement);
}

function register(doc,entry,parentAnchor){
 const {stack}=initializePopupDismissal(doc);
 let parent;
 for(let anchor=parentAnchor;anchor&&!parent;){
  parent=stack.findLast(item=>within(item.panel,anchor));
  anchor=modalOwners.get(anchor.closest?.('dialog'));
 }
 while(stack.length&&stack.at(-1)!==parent)stack.at(-1).close(false);
 stack.push(entry);
 // Pointer events inside a proxied frame cannot bubble to this document.
 doc.documentElement.dataset.popupOutsideCapture='';
 return ()=>{
  const index=stack.indexOf(entry);
  if(index<0)return;
  while(stack.at(-1)!==entry)stack.at(-1).close(false);
  stack.pop();
  if(!stack.length)delete doc.documentElement.dataset.popupOutsideCapture;
 };
}

export function registerPopover(panel,anchor,close,{parentAnchor=anchor}={}){
 holdPopupSize(panel);
 return register(panel.ownerDocument,{panel,anchor,close},parentAnchor);
}

export function registerPopupWindow(child,anchor){
 const close=restore=>{release();child.close();if(restore&&anchor.isConnected)anchor.focus({preventScroll:true});};
 const release=register(anchor.ownerDocument,{anchor,close},anchor);
 const keydown=event=>{if(event.key==='Escape'&&!event.defaultPrevented){consume(event);close(true);}};
 child.addEventListener('keydown',keydown,true);
 child.addEventListener('pagehide',()=>{child.removeEventListener('keydown',keydown,true);release();},{once:true});
 return release;
}

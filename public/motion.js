import {holdPopupSize,releasePopupSize} from './components/popup-size.js';
import {rememberModalOwner} from './components/popovers.js';
// One timing source for CSS and Web Animations. Actions always update immediately.
const running=new Map(),fragments=new WeakMap(),ghosts=new WeakMap(),sections=new WeakMap();
const media=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export const reducedMotion=()=>document.documentElement.dataset.motion==='off'||!!media?.matches;
export function motionDuration(kind='menu',style){
 if(reducedMotion())return 0;
 style??=getComputedStyle(document.documentElement);
 const token=({hover:'fast',menu:'normal',popover:'popover',dialog:'dialog',popup:'slow',panel:'slow',theme:'slow'})[kind]||'normal';
 const value=style.getPropertyValue(`--motion-${token}`).trim()||({fast:'120ms',normal:'200ms',slow:'300ms',popover:'145ms',dialog:'220ms'})[token];
 return parseFloat(value)*(value.endsWith('ms')?1:1000)*Number(style.getPropertyValue('--speed')||1);
}
export const motionEasing=(style=getComputedStyle(document.documentElement))=>style.getPropertyValue('--motion-ease').trim()||'cubic-bezier(0.2, 0.8, 0.2, 1)';
function motionTiming(element,kind,popup=false){
 if(!element.animate||reducedMotion())return {duration:0};
 const style=getComputedStyle(document.documentElement);
 return {duration:motionDuration(popup?(kind==='menu'?'popover':'dialog'):kind,style),easing:popup?style.getPropertyValue('--popup-ease').trim()||'ease-in-out':motionEasing(style)};
}
export function animateMotion(element,frames,kind='menu',timing){
 const previous=running.get(element);previous?.cancel();
 if(!element.animate||reducedMotion())return null;
 timing??=motionTiming(element,kind);if(!timing.duration)return null;
 const animation=element.animate(frames,timing);running.set(element,animation);
 const clear=()=>{if(running.get(element)===animation)running.delete(element);};animation.finished.then(clear,clear);
 return animation;
}
const resting={opacity:1,transform:'none'};
const menuStart={opacity:0,transform:'translateY(4px)'};
const dialogStart={opacity:0,transform:'translateY(5px) scale(.99)'};
function popIn(element,start,kind){
 const timing=motionTiming(element,kind,true);
 const current=running.get(element);
 if(current&&timing.duration&&current.playbackRate<0){current.reverse();return current;}
 return animateMotion(element,[start,resting],kind,timing);
}
function popOut(element,start,kind){
 const timing=motionTiming(element,kind,true);
 const current=running.get(element);
 if(current&&timing.duration&&current.playbackRate>0&&current.playState==='running'){
  current.reverse();return current;
 }
 return animateMotion(element,[resting,start],kind,timing);
}
export const enterPopup=(element,kind='menu')=>popIn(element,menuStart,kind);
export function enter(element,kind='menu'){
 if(!element)return;
 const previous=running.get(element),style=previous?getComputedStyle(element):null;
 const from=style?{opacity:style.opacity,transform:style.transform}:{opacity:0,transform:'translateY(4px)'};
 return animateMotion(element,[from,{opacity:1,transform:'none'}],kind);
}
export function fade(element,kind='menu'){
 const opacity=running.has(element)?getComputedStyle(element).opacity:0;
 return animateMotion(element,[{opacity},{opacity:1}],kind);
}
export function show(element,kind='menu',fadeOnly=false){
 const wasHidden=element.hidden,wasClosing=element.dataset.motionClosing==='true';
 element.hidden=false;element.inert=false;element.removeAttribute('aria-hidden');delete element.dataset.motionClosing;
 if(wasHidden||wasClosing)popIn(element,fadeOnly?{opacity:0}:menuStart,kind);
}
function exit(element,remove,kind,fadeOnly=false){
 if(!element||element.dataset.motionClosing==='true'||element.hidden)return;

 element.dataset.motionClosing='true';element.inert=true;element.setAttribute('aria-hidden','true');
 if(remove){element.removeAttribute('role');element.removeAttribute('id');element.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));}
 const animation=popOut(element,fadeOnly?{opacity:0}:menuStart,kind);
 const finish=()=>{if(element.dataset.motionClosing!=='true')return;if(remove)element.remove();else element.hidden=true;};
 if(animation)animation.finished.then(finish,()=>{});else finish();return animation;
}
export const dismiss=(element,kind='menu')=>exit(element,true,kind);
export const hide=(element,kind='menu',fadeOnly=false)=>exit(element,false,kind,fadeOnly);
export function animateDialog(dialog){
 const close=dialog.close.bind(dialog);let closing=false;
 for(const method of ['show','showModal']){
  if(typeof dialog[method]!=='function')continue;
  const open=dialog[method].bind(dialog);
  dialog[method]=()=>{if(method==='showModal')rememberModalOwner(dialog);open();holdPopupSize(dialog);popIn(dialog,dialogStart,'popup');};
 }
 dialog.addEventListener('close',()=>{releasePopupSize(dialog);closing=false;dialog.inert=false;delete dialog.dataset.motionClosing;});
 dialog.close=value=>{
  if(closing||!dialog.open)return;closing=true;

  dialog.returnValue=value===undefined?'':String(value);
  dialog.dataset.motionClosing='true';dialog.inert=true;
  // Consumers may commit the result now while the visual exit completes.
  dialog.dispatchEvent(new CustomEvent('void-dialog-close',{detail:dialog.returnValue}));
  const animation=popOut(dialog,dialogStart,'popup');
  if(animation)animation.finished.then(()=>close(value),()=>close(value));else close(value);
 };
 dialog.addEventListener('cancel',event=>{event.preventDefault();dialog.close('cancel');});
 dialog.addEventListener('submit',event=>{if(event.target.method==='dialog'){event.preventDefault();dialog.close(event.submitter?.value||'');}});
}
// Conditional settings use their measured height only during expansion/collapse.
export function setExpanded(element,expanded){
 let state=sections.get(element);
 if(!state){state={expanded,overflow:element.style.overflow,generation:0};sections.set(element,state);element.hidden=!expanded;element.inert=!expanded;return;}
 if(state.expanded===expanded)return;
 state.expanded=expanded;const generation=++state.generation,wasHidden=element.hidden;
 const properties=['height','minHeight','marginTop','marginBottom','paddingTop','paddingBottom','borderTopWidth','borderBottomWidth','opacity','transform'];
 const read=()=>{const style=getComputedStyle(element);return Object.fromEntries(properties.map(property=>[property,style[property]]));};
 const current=read();running.get(element)?.cancel();element.hidden=false;
 element.inert=!expanded;expanded?element.removeAttribute('aria-hidden'):element.setAttribute('aria-hidden','true');
 const full=read(),collapsed={height:'0px',minHeight:'0px',marginTop:'0px',marginBottom:'0px',paddingTop:'0px',paddingBottom:'0px',borderTopWidth:'0px',borderBottomWidth:'0px',opacity:0,transform:'translateY(4px)'};
 element.style.overflow='hidden';
 const animation=animateMotion(element,[wasHidden?collapsed:current,expanded?{...full,opacity:1,transform:'none'}:collapsed],'panel');
 const finish=()=>{if(state.generation!==generation)return;element.hidden=!expanded;element.style.overflow=state.overflow;};
 if(animation)animation.finished.then(finish,()=>{});else finish();
}
export function captureLayout(elements){return new Map([...elements].map(element=>[element,element.getBoundingClientRect()]));}
export function animateLayout(before){
 for(const [element,rect] of before){
  if(!element.isConnected)continue;
  const previous=running.get(element),style=previous?getComputedStyle(element):null,transform=style?.transform||'none',opacity=style?.opacity||1;
  if(transform!=='none')previous?.cancel();
  const next=element.getBoundingClientRect(),x=rect.left-next.left,y=rect.top-next.top;
  if(Math.abs(x)>.5||Math.abs(y)>.5)animateMotion(element,[{transform:`translate(${x}px,${y}px)`,opacity},{transform:'none',opacity:1}]);
 }
}
export function exitGhost(element){
 if(!motionDuration()||!element.isConnected){element.remove();return null;}
 const rect=element.getBoundingClientRect(),ghost=element.cloneNode(true),style=getComputedStyle(element);
 ghost.className='motion-ghost';
 for(const property of style)ghost.style.setProperty(property,style.getPropertyValue(property));
 for(const node of [ghost,...ghost.querySelectorAll('*')])for(const attr of [...node.attributes])if(attr.name==='id'||attr.name==='role'||attr.name.startsWith('data-'))node.removeAttribute(attr.name);
 ghost.setAttribute('aria-hidden','true');ghost.inert=true;
 Object.assign(ghost.style,{position:'fixed',left:`${rect.left}px`,top:`${rect.top}px`,width:`${rect.width}px`,height:`${rect.height}px`,margin:'0',transform:'none',transition:'none',pointerEvents:'none',zIndex:'12'});
 document.body.append(ghost);element.remove();dismiss(ghost);return ghost;
}
// Keep unchanged controls alive; only list membership/content changes animate.
export function reconcileChildren(host,markup,key,{update,animateUpdates=true}={}){
 const template=document.createElement('template');template.innerHTML=markup;
 const old=new Map([...host.children].filter(node=>node.hasAttribute(key)).map(node=>[node.getAttribute(key),node]));
 const before=captureLayout(old.values()),retiring=ghosts.get(host)||new Map();ghosts.set(host,retiring);
 let position=0;const edited=[];
 for(const next of [...template.content.children]){
  const id=next.getAttribute(key),row=id===null?null:old.get(id),signature=next.outerHTML;
  retiring.get(id)?.remove();retiring.delete(id);
  if(row){old.delete(id);if(fragments.get(row)!==signature){if(update)update(row,next);else row.replaceChildren(...next.childNodes);for(const attr of next.attributes)row.setAttribute(attr.name,attr.value);fragments.set(row,signature);if(animateUpdates)edited.push(row);}if(host.children[position]!==row)host.insertBefore(row,host.children[position]||null);}
  else{host.insertBefore(next,host.children[position]||null);fragments.set(next,signature);enter(next);}
  position++;
 }
 for(const [id,row] of old){const ghost=exitGhost(row);if(ghost){retiring.set(id,ghost);const clean=()=>{if(retiring.get(id)===ghost)retiring.delete(id);};const animation=running.get(ghost);if(animation)animation.finished.then(clean,clean);else clean();}}
 for(const row of [...host.children].slice(position))row.remove();
 animateLayout(before);for(const row of edited)enter(row);
}
const finishIfReduced=()=>{if(reducedMotion())for(const animation of running.values())animation.finish();};
media?.addEventListener('change',finishIfReduced);
if(globalThis.document&&typeof MutationObserver==='function')new MutationObserver(finishIfReduced).observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});

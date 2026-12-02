export function settingsNavigationState({contentWidth,availableWidth,clientWidth,scrollWidth,scrollLeft}){
 const overflow=contentWidth>availableWidth+1;
 return {overflow,canPrevious:overflow&&scrollLeft>1,canNext:overflow&&scrollLeft<scrollWidth-clientWidth-1};
}

export function initializeSettingsNavigation(row,{reducedMotion=()=>false}={}){
 const nav=row.querySelector('.settings-nav'),previous=row.querySelector('[data-settings-scroll=previous]'),next=row.querySelector('[data-settings-scroll=next]');
 const abort=new AbortController(),options={signal:abort.signal};
 function update(){
  const last=nav.querySelector('[data-section]:last-of-type');
  const contentWidth=last?last.offsetLeft+last.offsetWidth+parseFloat(getComputedStyle(nav).paddingRight):0;
  const state=settingsNavigationState({contentWidth,availableWidth:row.clientWidth,clientWidth:nav.clientWidth,scrollWidth:nav.scrollWidth,scrollLeft:nav.scrollLeft});
  previous.hidden=next.hidden=!state.overflow;
  previous.disabled=!state.canPrevious;next.disabled=!state.canNext;
 }
 function move(direction){nav.scrollBy({left:direction*Math.max(100,nav.clientWidth*.7),behavior:reducedMotion()?'instant':'smooth'});}
 previous.addEventListener('click',()=>move(-1),options);next.addEventListener('click',()=>move(1),options);
 nav.addEventListener('scroll',update,{...options,passive:true});
 const resize=new ResizeObserver(update);resize.observe(row);resize.observe(nav);update();
 return {update,destroy(){abort.abort();resize.disconnect();}};
}

const popupSelector='dialog,.dropdown-menu,.context-menu,.quick-settings,.settings-search-results,[popover]:not(.scrollbar-layer),.developer-popover,.tab-audio-popover,.error-tooltip';

export function attachScrollLayer(owner,layer,forceTopLayer=false){
 layer.dataset.scrollOwner=owner.id;layer.hidden=true;
 // A body-level fixed overlay is independent of the scroller's transforms,
 // clipping and scroll position. Popup layers stay in their owning popup so
 // its focus handling and click-outside detection continue to work.
 const topLayer=forceTopLayer||!!owner.closest(popupSelector);
 if(topLayer){layer.setAttribute('popover','manual');owner.prepend(layer);}
 else owner.ownerDocument.body.append(layer);
 return topLayer;
}
export function revealScrollLayer(layer,topLayer){
 try{
  if(topLayer&&typeof layer.showPopover!=='function')return false;
  if(layer.hidden)layer.hidden=false;
  if(topLayer&&!layer.matches(':popover-open'))layer.showPopover();
  const rect=layer.getBoundingClientRect();
  const visible=(!topLayer||layer.matches(':popover-open'))&&rect.width>0&&rect.height>0;
  if(!visible)hideScrollLayer(layer,topLayer);return visible;
 }catch{hideScrollLayer(layer,topLayer);return false;}
}
export function hideScrollLayer(layer,topLayer){
 if(topLayer)try{if(layer.matches(':popover-open'))layer.hidePopover();}catch{}
 if(!layer.hidden)layer.hidden=true;
}
export function setScrollReady(owner,ready){
 const value=String(ready),changed=owner.dataset.scrollReady!==value;
 if(changed)owner.dataset.scrollReady=value;return changed;
}

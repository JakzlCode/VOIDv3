// Snapshot the layout box while opening. CSS caps it against the viewport;
// transforms used for entry/exit do not enter this measurement.
export function holdPopupSize(panel){
 if(panel.dataset.popupSized!==undefined)return;
 const {offsetWidth:width,offsetHeight:height}=panel;
 if(!width||!height)return;
 panel.style.setProperty('--popup-open-width',width+'px');
 panel.style.setProperty('--popup-open-height',height+'px');
 panel.dataset.popupSized='';
}

export function releasePopupSize(panel){
 if(panel.dataset?.popupSized===undefined)return;
 delete panel.dataset.popupSized;
 panel.style.removeProperty('--popup-open-width');
 panel.style.removeProperty('--popup-open-height');
}

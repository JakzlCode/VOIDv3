// Pointer focus is retained for accessibility, but only keyboard focus pins a star open.
export function initializeSettingStarInteraction(layout){
 layout.dataset.settingInput='keyboard';
 const pointer=event=>{layout.dataset.settingInput=event.pointerType==='touch'?'touch':'pointer';};
 const keyboard=event=>{if(!event.isComposing&&!['Control','Alt','Meta','Shift'].includes(event.key))layout.dataset.settingInput='keyboard';};
 const mouseReturn=event=>{if(event.pointerType==='mouse'&&layout.dataset.settingInput==='touch')layout.dataset.settingInput='pointer';};
 const events=layout.ownerDocument?.defaultView||layout,capture={capture:true};
 events.addEventListener('pointerdown',pointer,capture);events.addEventListener('keydown',keyboard,capture);events.addEventListener('pointerover',mouseReturn,capture);
 return()=>{events.removeEventListener('pointerdown',pointer,capture);events.removeEventListener('keydown',keyboard,capture);events.removeEventListener('pointerover',mouseReturn,capture);delete layout.dataset.settingInput;};
}

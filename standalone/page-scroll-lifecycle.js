export function pageViewportScrolling(scrolling,mainDocument){
 // The outer proxy viewport uses the same corner scale as the Settings panel.
 return scrolling&&mainDocument?{...scrolling,viewportRadius:scrolling.radius*2}:scrolling;
}

// This small bridge is inert while disabled. The scrolling implementation is
// sent only after opt-in, through the existing authenticated host connection.
export function pageScrollLifecycle(installer,compile,installed=()=>{}){
 let controller;
 return {
  update(preferences,source){
   if(preferences?.enabled!==true){controller?.destroy();controller=undefined;return false;}
   try{
    if(!installer&&typeof source==='string')installer=compile(source);
    if(!installer)return false;
    if(controller)controller.update(preferences);else controller=installer(preferences);
    installed();return true;
   }catch{controller?.destroy();controller=undefined;return false;}
  },
  destroy(){controller?.destroy();controller=undefined;},
 };
}

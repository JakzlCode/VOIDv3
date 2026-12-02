// Observe the browser's scroll position. No input synthesis or return animation.
export function nativeScrollSnapshot(raw,extent,viewport,reversed=false){
 const maximum=Math.max(0,extent-viewport),minimum=reversed?-maximum:0;
 raw=Number.isFinite(raw)?raw:minimum;
 const bounded=Math.max(minimum,Math.min(minimum+maximum,raw));
 return {position:bounded-minimum,maximum,minimum,overscroll:bounded-raw};
}

// scrollHeight/clientHeight are rounded; scrollTop can retain subpixel values.
export const SCROLL_EDGE_TOLERANCE=1;
export const atScrollBoundary=(state,delta)=>delta<0?state.position<=SCROLL_EDGE_TOLERANCE:delta>0&&state.maximum-state.position<=SCROLL_EDGE_TOLERANCE;

export const nativeElasticMode=(look,reduced=false)=>look.elasticScrolling!==false&&look.elasticity!==0&&!reduced?'on':'off';
// WebKit's native bounce also works without a touchscreen (desktop Safari).
// Do not layer a second movement/return over a native-capable scroll engine.
export const prefersNativeElastic=(environment=globalThis)=>!!environment.CSS?.supports?.('-webkit-overflow-scrolling','touch');
export function visualViewportBounds(environment=globalThis){
 const view=environment.visualViewport,left=view?.offsetLeft||0,top=view?.offsetTop||0,width=view?.width||environment.innerWidth,height=view?.height||environment.innerHeight;
 return {left,top,width,height,right:left+width,bottom:top+height};
}

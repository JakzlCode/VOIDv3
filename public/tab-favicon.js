// Icons emitted by the proxy or restored from settings are bounded PNG data.
// Measure the visible bounds in the same square used to display the image.
const centers=new Map();
let canvas;
export function positionTabFavicon(image){
 const glyph=image.parentElement,source=image.getAttribute('src');
 if(!glyph||!source||!image.naturalWidth||!image.naturalHeight)return;
 let center=centers.get(source);
 if(!center){
  const size=32;
  canvas??=image.ownerDocument.createElement('canvas');
  canvas.width=canvas.height=size;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  if(!context)return;
  const scale=size/Math.max(image.naturalWidth,image.naturalHeight);
  const width=image.naturalWidth*scale,height=image.naturalHeight*scale;
  context.drawImage(image,(size-width)/2,(size-height)/2,width,height);
  let pixels;
  try{pixels=context.getImageData(0,0,size,size).data;}catch{return;}
  let left=size,right=-1,top=size,bottom=-1;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(pixels[(y*size+x)*4+3]>20){
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  center=right<0?[0,0]:[(size-left-right-1)/4,(size-top-bottom-1)/4];
  if(centers.size>=64)centers.delete(centers.keys().next().value);
  centers.set(source,center);
 }
 glyph.style.setProperty('--favicon-x',center[0]+'px');
 glyph.style.setProperty('--favicon-y',center[1]+'px');
}

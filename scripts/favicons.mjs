// Derive favicons from the exact application logo; never redraw or distort it.
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {browserPath} from '../tests/browser-path.mjs';
const browser=await chromium.launch({headless:true,executablePath:browserPath()});
try{
 const page=await browser.newPage(),wrappers={};
 for(const variant of ['white','black','light-purple','dark-purple']){
  const source='data:image/png;base64,'+Buffer.from(await readFile(`public/assets/void-logo-${variant}.png`)).toString('base64');
  const result=await page.evaluate(async source=>{
   const image=new Image();image.src=source;await image.decode();
   const probe=document.createElement('canvas');probe.width=image.naturalWidth;probe.height=image.naturalHeight;
   const context=probe.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);
   const pixels=context.getImageData(0,0,probe.width,probe.height).data;
   let left=probe.width,top=probe.height,right=-1,bottom=-1;
   for(let y=0;y<probe.height;y++)for(let x=0;x<probe.width;x++)if(pixels[(y*probe.width+x)*4+3]){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
   const scale=56/Math.max(right-left+1,bottom-top+1),width=probe.width*scale,height=probe.height*scale;
   const x=32-(left+right+1)/2*scale,y=32-(top+bottom+1)/2*scale;
   const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><image x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet" href="${source}"/></svg>`;
   const pngs={};for(const size of [16,32,48]){const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,x*size/64,y*size/64,width*size/64,height*size/64);pngs[size]=canvas.toDataURL('image/png').split(',')[1];}
   return {svg,pngs,sourceSize:[probe.width,probe.height],bounds:[left,top,right,bottom]};
  },source);
  await writeFile(`public/assets/void-favicon-${variant}.svg`,result.svg+'\n');
  wrappers[variant]=(result.svg+'\n').split(source.slice(source.indexOf(',')+1));
  for(const [size,png] of Object.entries(result.pngs))await writeFile(`public/assets/void-favicon-${variant}-${size}.png`,Buffer.from(png,'base64'));
  console.log(variant,JSON.stringify({source:result.sourceSize,visibleBounds:result.bounds}));
 }
 await writeFile('scripts/favicon-wrappers.json',JSON.stringify(wrappers,null,2)+'\n');
}finally{await browser.close();}

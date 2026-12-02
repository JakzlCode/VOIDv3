import {logoConfiguration} from './logo-config.js';
import {createLogoSource,logoTheme} from './logo-sources.js';
import {logoVariants,normalizeLogoChoice,resolveLogoVariant} from './logo-variants.js';

const listeners=new Set(),watched=new WeakSet();let activeSource,logoChoice='auto',logoAccent='#9b6dff',customSource=logoConfiguration.mode==='github';
function backgroundColor(element){
 if(!globalThis.document||typeof getComputedStyle!=='function')return [16,13,24];
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const context=canvas.getContext('2d');if(!context)return [16,13,24];
 // Read painted ancestor surfaces; transparent image pixels never acquire a backdrop.
 const composite=[0,0,0];let coverage=0;
 for(let node=element||document.body;node;node=node.parentElement){const color=getComputedStyle(node).backgroundColor;context.clearRect(0,0,1,1);context.fillStyle=color;context.fillRect(0,0,1,1);const rgba=context.getImageData(0,0,1,1).data,weight=rgba[3]/255*(1-coverage);for(let i=0;i<3;i++)composite[i]+=rgba[i]*weight;coverage+=weight;if(coverage>=.999)break;}
 return composite.map((value,index)=>value+[16,13,24][index]*(1-coverage));
}
const effectiveTheme=(theme,element)=>logoTheme(theme,['light','paper','purple','void','midnight'].includes(theme)?undefined:backgroundColor(element));
function loadImage(url,signal){return new Promise((resolve,reject)=>{
 const image=new Image();let timer;
 const finish=error=>{clearTimeout(timer);signal.removeEventListener('abort',abort);image.onload=image.onerror=null;if(error){image.removeAttribute('src');reject(error);}else resolve();};
 const abort=()=>finish(new Error('Logo request canceled.'));
 if(signal.aborted){abort();return;}
 image.onload=()=>image.naturalWidth&&image.naturalHeight?finish():finish(new Error('This logo has no image dimensions.'));
 image.onerror=()=>finish(new Error('This logo could not be loaded.'));
 signal.addEventListener('abort',abort,{once:true});
 timer=setTimeout(()=>finish(new Error('Logo request timed out.')),8000);image.referrerPolicy='no-referrer';image.src=url;
});}
const source=createLogoSource(logoConfiguration,{load:typeof Image==='function'?loadImage:undefined,onChange:()=>{
 if(globalThis.document)updateBranding();
}});
function selectedVariant(theme,element,choice=logoChoice){
 const known=['light','paper','purple','void','midnight'].includes(theme);
 return resolveLogoVariant(choice,{theme,accent:logoAccent,background:known?undefined:backgroundColor(element)});
}
export function defaultFaviconLinks(){
 // Browser chrome has its own color scheme, independent of VOID III's theme.
 let dark=false;try{dark=!!globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches;}catch{}
 const assets=logoVariants.find(item=>item.value===(dark?'white':'black'));
 return [...assets.pngs,{href:assets.favicon,type:'image/svg+xml',sizes:'any'}];
}
export function logoPath(theme=globalThis.document?.documentElement?.dataset.theme||'purple',variant='main',choice=logoChoice){
 const current=selectedVariant(theme,undefined,choice).asset;
 return variant==='favicon'?(logoVariants.find(item=>item.asset===current)?.favicon||current):current;
}
export function setLogoAppearance({logo,accent}={}){logoChoice=normalizeLogoChoice(logo);if(accent)logoAccent=accent;}
export function onLogoChange(listener){listeners.add(listener);return()=>listeners.delete(listener);}
export function setLogoConfiguration(configuration){customSource=configuration.mode==='github';source.configure(configuration);}
export function updateBranding(root=document){for(const image of root.querySelectorAll('img[data-brand]')){
 if(!watched.has(image)){watched.add(image);image.referrerPolicy='no-referrer';image.addEventListener('error',()=>{
  const current=image.getAttribute('src');source.reject(current);
  const fallback=source.embedded(effectiveTheme(image.dataset.brandTheme||document.documentElement.dataset.theme||'purple',image.parentElement));if(current!==fallback)image.src=fallback;
 });}
 const theme=image.dataset.brandTheme||document.documentElement.dataset.theme||'purple',variant=selectedVariant(theme,image.parentElement,image.dataset.brandLogo||logoChoice);
 if(image.getAttribute('src')!==variant.asset){
  if(image.dataset.brand==='loading'){
   const [x,y]=variant.inkCenter;image.style.setProperty('--ink-x',-x+'%');image.style.setProperty('--ink-y',-y+'%');
  }
  image.src=variant.asset;
 }
}
 const next=logoPath();if(next!==activeSource){activeSource=next;for(const listener of listeners)listener();}
}
if(globalThis.document&&typeof MutationObserver==='function'){
 new MutationObserver(()=>updateBranding()).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','style']});
 globalThis.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change',()=>updateBranding());
 document.addEventListener('transitionend',event=>{if(event.propertyName==='background-color'&&event.target.matches('body,html,.internal-page,.sidebar'))updateBranding();});
}

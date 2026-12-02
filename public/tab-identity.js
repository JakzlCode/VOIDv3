import {onLogoChange,defaultFaviconLinks} from './branding.js';
const svgData=source=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(source);
export const tabPresets=[
 ['default','VOID III','#9b6dff'],['google','Google','#4285f4'],['docs','Google Docs','#4285f4'],
 ['classroom','Google Classroom','#218c64'],['drive','Google Drive','#e5ad20'],['slides','Google Slides','#dba321'],
 ['sheets','Google Sheets','#218b59'],['gmail','Gmail','#d94a45'],['word','Word','#2862bb','Microsoft Word'],
 ['powerpoint','PowerPoint','#c45a39','Microsoft PowerPoint'],['excel','Excel','#237b55','Microsoft Excel'],['onedrive','OneDrive','#367acb','Microsoft OneDrive'],
 ['teams','Microsoft Teams','#7064b9'],['blank','Untitled','transparent','Blank'],
].map(([value,title,color,label])=>({value,title,label:label||title,color}));
const productIcons={
 google:'/assets/tab-icons/google.png',docs:'/assets/tab-icons/docs.png',classroom:'/assets/tab-icons/classroom.png',
 drive:'/assets/tab-icons/drive.png',slides:'/assets/tab-icons/slides.png',sheets:'/assets/tab-icons/sheets.png',gmail:'/assets/tab-icons/gmail.png',
 word:'/assets/tab-icons/word.svg',powerpoint:'/assets/tab-icons/powerpoint.svg',excel:'/assets/tab-icons/excel.svg',
 onedrive:'/assets/tab-icons/onedrive.svg',teams:'/assets/tab-icons/teams.svg',
};
export const defaultTabAppearance=()=>({preset:'default',title:'VOID III',icon:'default',upload:null});
export function normalizeTabAppearance(value={}){
 if(!value||typeof value!=='object')value={};
 const preset=tabPresets.some(p=>p.value===value.preset)||value.preset==='custom'?value.preset:'default';
 const upload=typeof value.upload==='string'&&value.upload.length<=100000&&/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value.upload)?value.upload:null;
 return {preset,title:preset==='default'&&value.title===atob('bmZtcw==')?'VOID III':typeof value.title==='string'?value.title.replace(/[\u0000-\u001f\u007f]/g,'').slice(0,120):'VOID III',icon:tabPresets.some(p=>p.value===value.icon)?value.icon:value.icon==='upload'&&upload?'upload':'default',upload};
}
export function tabIcon(value){
 if(value.icon==='upload'&&value.upload)return value.upload;
 if(value.icon==='default')return defaultFaviconLinks().at(-1).href;
 const preset=tabPresets.find(p=>p.value===value.icon)||tabPresets[0];
 if(preset.value==='blank')return svgData('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"/>');
 return productIcons[preset.value]||defaultFaviconLinks().at(-1).href;
}
let appliedAppearance;
function refreshDefaultIcon(){if(appliedAppearance?.icon==='default'){
 applyTabAppearance(appliedAppearance);
 const preview=document.querySelector('.host-tab-preview img');if(preview)preview.src=tabIcon(appliedAppearance);
}}
onLogoChange(refreshDefaultIcon);
export function watchTabColorScheme(){
 let media;try{media=globalThis.matchMedia?.('(prefers-color-scheme: dark)');}catch{}
 if(!media)return()=>{};
 if(typeof media.addEventListener==='function'){
  media.addEventListener('change',refreshDefaultIcon);return()=>media.removeEventListener('change',refreshDefaultIcon);
 }
 if(typeof media.addListener==='function'){
  media.addListener(refreshDefaultIcon);return()=>media.removeListener(refreshDefaultIcon);
 }
 return()=>{};
}
let appliedDescriptors;
let appliedDocument;
export function applyTabAppearance(value){
 appliedAppearance=value;
 const title=value.title.trim()||'Untitled';
 if(document.title!==title)document.title=title;
 const icons=value.icon==='default'?defaultFaviconLinks():null;
 const href=icons?.at(-1).href||tabIcon(value);
 const type=href.startsWith('data:')?href.slice(5,href.search(/[;,]/)):({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',ico:'image/x-icon',avif:'image/avif',svg:'image/svg+xml'})[new URL(href,document.baseURI).pathname.split('.').at(-1).toLowerCase()];
 const descriptors=icons||[{href,type,sizes:'any'}];
 if(appliedDocument===document && appliedDescriptors?.length===descriptors.length &&
    descriptors.every(({href,type,sizes},i)=>href===appliedDescriptors[i].href &&
      type===appliedDescriptors[i].type && sizes===appliedDescriptors[i].sizes))return;
 appliedDocument=document;
 appliedDescriptors=descriptors;
 // Update the complete set together. Theme/branding changes never reset a cloak.
 document.querySelectorAll('link[rel~="icon"]').forEach(link=>link.remove());
 for(const descriptor of descriptors){const link=document.createElement('link');link.rel='icon';link.href=descriptor.href;link.sizes=descriptor.sizes;if(descriptor.type)link.type=descriptor.type;document.head.append(link);}
}
export function safeSvg(source){
 const doc=new DOMParser().parseFromString(source,'image/svg+xml');
 if(doc.querySelector('parsererror')||doc.documentElement.localName!=='svg')throw new Error('This SVG is not valid.');
 const tags=new Set(['svg','g','path','rect','circle','ellipse','line','polyline','polygon','text','tspan','defs','linearGradient','radialGradient','stop','clipPath','title','desc']);
 const attrs=new Set(['xmlns','viewBox','width','height','x','y','x1','y1','x2','y2','cx','cy','r','rx','ry','d','points','fill','fill-rule','stroke','stroke-width','stroke-linecap','stroke-linejoin','opacity','fill-opacity','stroke-opacity','transform','id','offset','stop-color','stop-opacity','gradientUnits','gradientTransform','fx','fy','clip-path','font-family','font-size','font-weight','text-anchor']);
 for(const node of doc.querySelectorAll('*')){
  if(!tags.has(node.localName))throw new Error('Use a static SVG without scripts, animation or embedded content.');
  for(const attr of node.attributes){if(!attrs.has(attr.name)||/url\s*\(/i.test(attr.value)&&!/^url\(#[\w-]+\)$/.test(attr.value))throw new Error('This SVG contains unsupported styling or external resources.');}
 }
 doc.documentElement.setAttribute('xmlns','http://www.w3.org/2000/svg');
 doc.documentElement.setAttribute('width','64');doc.documentElement.setAttribute('height','64');
 return new XMLSerializer().serializeToString(doc);
}
export async function loadTabIcon(file){
 if(file.size>2000000)throw new Error('Choose an image smaller than 2 MB.');
 const ext=file.name.split('.').at(-1).toLowerCase();
 if(!['png','jpg','jpeg','svg','ico'].includes(ext))throw new Error('Choose a PNG, JPEG, SVG or ICO image.');
 const blob=ext==='svg'?new Blob([safeSvg(await file.text())],{type:'image/svg+xml'}):file;
 const url=URL.createObjectURL(blob);
 try{const image=new Image();image.src=url;await image.decode();if(!image.naturalWidth||image.naturalWidth>4096||image.naturalHeight>4096)throw new Error('Choose an image no larger than 4096 × 4096.');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const context=canvas.getContext('2d');const scale=Math.min(64/image.naturalWidth,64/image.naturalHeight),w=image.naturalWidth*scale,h=image.naturalHeight*scale;context.drawImage(image,(64-w)/2,(64-h)/2,w,h);return canvas.toDataURL('image/png');
 }catch(error){throw new Error(error.message.includes('4096')?error.message:'This image could not be decoded. Try PNG or JPEG.');}finally{URL.revokeObjectURL(url);}
}

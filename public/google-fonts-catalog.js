import {revision,packedFamilies} from './google-fonts-snapshot.js';

export {revision as googleFontsRevision};
export const googleFontCategories={
 SANS_SERIF:'Sans Serif',SERIF:'Serif',MONOSPACE:'Monospace',DISPLAY:'Display',HANDWRITING:'Handwriting',SYMBOLS:'Symbols',OTHER:'Other',
};
let catalog;
export function getGoogleFonts(){
 return catalog??=(async()=>{
  const bytes=Uint8Array.from(atob(packedFamilies),c=>c.charCodeAt(0));
  const data=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  const ids=new Set();
  return data.map(([folder,name,categories,file,weights,italic,licenseFile,range,style])=>{
   const slug=folder.split('/')[1],id=ids.has(slug)?folder.replace('/','-'):slug;
   ids.add(id);
   const base='https://raw.githubusercontent.com/google/fonts/'+revision+'/'+folder+'/';
   return Object.freeze({id,name,categories:categories.length?categories:['OTHER'],file,source:base+encodeURIComponent(file),license:licenseFile?base+licenseFile:'https://github.com/google/fonts/tree/'+revision+'/'+folder,
    licenseLabel:folder.split('/')[0].toUpperCase(),weight:weights.join(' '),weightLabel:[...new Set(range)].join('–'),italic,style,variable:file.includes('[')});
  }).sort((a,b)=>a.name.localeCompare(b.name));
 })().catch(error=>{catalog=null;throw error;});
}

export function filterGoogleFonts(catalog,query,category){
 const term=query.trim().toLowerCase();
 return catalog.filter(font=>(!category||font.categories.includes(category))&&font.name.toLowerCase().includes(term));
}

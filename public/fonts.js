import {importedFonts,importedFontId,loadImportedFont,keepSelectedFonts} from './font-library.js';
export const fontDefaults={font:'sf',addressFont:'jetbrains'};
export const fonts = [
  { value:'sf', label:'SF Pro', family:'"SF Pro Display", "SF Pro Text", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', author:'Apple', license:'System font; not bundled' },
  { value:'inter', label:'Inter', family:'"Inter", sans-serif', author:'Rasmus Andersson' },
  { value:'jetbrains', label:'JetBrains Mono', family:'"JetBrains Mono", monospace', author:'JetBrains' },
  { value:'geist', label:'Geist', family:'"Geist", sans-serif', author:'Vercel' },
  { value:'manrope', label:'Manrope', family:'"Manrope", sans-serif', author:'Mikhail Sharanda' },
  { value:'dm-sans', label:'DM Sans', family:'"DM Sans", sans-serif', author:'Colophon Foundry' },
  { value:'ibm-plex-sans', label:'IBM Plex Sans', family:'"IBM Plex Sans", sans-serif', author:'IBM' },
  { value:'roboto', label:'Roboto', family:'"Roboto", sans-serif', author:'Christian Robertson' },
  { value:'open-sans', label:'Open Sans', family:'"Open Sans", sans-serif', author:'Steve Matteson' },
  { value:'system', label:'System Default', family:'system-ui, -apple-system, "Segoe UI", sans-serif', author:'Device system font', license:'Not bundled' },
];

export const validFont=value=>fonts.some(font=>font.value===value)||importedFontId(value);
export const fontOptions=(selected=[])=>{
 const list=[...fonts,...importedFonts.values()];
 for(const value of selected)if(importedFontId(value)&&!list.some(f=>f.value===value))list.push({value,label:'Imported font (unavailable)',family:'system-ui, sans-serif'});
 return list;
};
export const fontFamily=value=>fonts.find(font=>font.value===value)?.family||(importedFontId(value)?'"VOID-'+value+'", system-ui, sans-serif':fonts[0].family);
let selection='';
export function prepareSelectedFonts(values){
 const next=JSON.stringify(values);if(next===selection)return;selection=next;keepSelectedFonts(values);
 for(const value of new Set(values))if(importedFontId(value))loadImportedFont(value).catch(()=>{});
}

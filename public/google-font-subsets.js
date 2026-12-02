import {anonymousFontRequest,downloadFontBytes} from './google-font-download.js';

const limit=512*1024;
const glyphs=text=>new Set(Array.from(text).filter(char=>/[\p{L}\p{M}\p{N}\p{P}\p{S}]/u.test(char)).map(char=>char.codePointAt(0)));
function coverage(range){
 if(!range)return ()=>true;
 const spans=range.matchAll(/U\+([\da-f?]+)(?:-([\da-f]+))?/gi);
 const values=Array.from(spans,([,start,end])=>[parseInt(start.replaceAll('?','0'),16),parseInt(end||start.replaceAll('?','f'),16)]);
 return code=>values.some(([low,high])=>low<=code&&code<=high);
}

export function fontPreviewSubsets(css,text){
 const remaining=glyphs(text),parts=[];
 // Traverse in reverse to match CSS's precedence for overlapping ranges.
 for(const [,rule] of [...css.matchAll(/@font-face\s*\{([^{}]*)\}/gi)].reverse()){
  const src=rule.match(/url\(\s*(['"]?)(https:\/\/fonts\.gstatic\.com\/[^)'"\s]+)\1\s*\)\s*format\(\s*['"]?(woff2|woff|truetype)['"]?\s*\)/i);
  if(!src)continue;
  const unicodeRange=rule.match(/unicode-range\s*:\s*([^;]+)/i)?.[1]?.trim();
  const covers=coverage(unicodeRange);
  const covered=[...remaining].filter(covers);
  if(!covered.length&&remaining.size)continue;
  for(const glyph of covered)remaining.delete(glyph);
  parts.push({url:src[2],file:'preview.'+(src[3]==='truetype'?'ttf':src[3]),unicodeRange,covers});
  if(!remaining.size)break;
 }
 if(remaining.size||!parts.length||parts.length>16)throw new Error('No preview subset covers this sample.');
 return parts.reverse();
}

export async function loadGoogleFontSubset(font,family,text,signal){
 const weights=font.weight.split(' ').map(Number),weight=Math.max(weights[0],Math.min(weights.at(-1),400));
 const url=new URL('https://fonts.googleapis.com/css2');
 url.searchParams.set('family',font.name+':wght@'+weight);
 // Only the family and weight leave the application. Choose the script ranges locally.
 const response=await fetch(url,anonymousFontRequest(signal));
 if(!response.ok)throw new Error('The Google Fonts preview is unavailable.');
 const css=await response.text();
 if(css.length>256*1024)throw new Error('The Google Fonts preview metadata is too large.');
 const parts=fontPreviewSubsets(css,text),faces=[];
 let available=limit;
 for(const {url,file,unicodeRange} of parts){
  const bytes=await downloadFontBytes(url,file,available,signal);
  available-=bytes.byteLength;
  faces.push(await new FontFace(family,bytes,{weight:String(weight),...(unicodeRange?{unicodeRange}:{})}).load());
 }
 return {faces,weight,covers:text=>[...glyphs(text)].every(code=>parts.some(part=>part.covers(code)))};
}

import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

// Original interlocking V geometry; the reference raster and watermark are never used as assets.
export const brandPaths=['M26 13H14L48 79L54.8 66','M26 13H34L58 56L82 13H68L57 33'];
export async function writeBrandAssets(root){
 for(const [names,color]of [[['void-mark','void-compact','favicon'],'#9b6dff'],[['void-midnight'],'#b4a0df'],[['void-paper'],'#40235e']]){
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none" stroke="${color}" stroke-width="8" stroke-linejoin="miter" stroke-linecap="butt">${brandPaths.map(d=>`<path d="${d}"/>`).join('')}</svg>\n`;
  for(const name of names)await writeFile(root+`/public/assets/${name}.svg`,svg);
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await writeBrandAssets(resolve(import.meta.dirname,'..'));

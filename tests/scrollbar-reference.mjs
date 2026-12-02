import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';

export const referencePath='candidates/search-selector/VOID-III.html';
export const referenceHash='7e63efe0c39d9f95a7495a12e611430ead0141b1cb41c60c8f5ac5312c2dda3d';
const modules=['scrolling.js','scroll-geometry.js','scroll-layer.js','scroll-updates.js','native-scroll.js','mouse-elastic.js','system-rubber-band.js','spring.js','elasticity.js','page-scrolling.js','page-scrolling-preferences.js','scrolling.css','page-scrolling.css'];
const cached=new Map();
export function referenceSources(){return archivedSources(referencePath,referenceHash);}
export function archivedSources(path,expectedHash){
 if(!cached.has(path))cached.set(path,(async()=>{
  const bytes=await readFile(path);assert.equal(createHash('sha256').update(bytes).digest('hex'),expectedHash);
  const html=bytes.toString(),prefix='data:application/x-xz;base64,',at=html.indexOf(prefix)+prefix.length;
  assert(at>=prefix.length);const archive=Buffer.from(html.slice(at,html.indexOf('</template>',at)),'base64');
  return new Map(modules.map(file=>{const name='public/'+file;return [name,execFileSync('tar',['-xOJf','-',name],{input:archive,maxBuffer:1024*1024}).toString()];}));
 })());
 return cached.get(path);
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {logoVariants} from '../public/logo-variants.js';
const {PNG}=createRequire(import.meta.url)('playwright-core/lib/utilsBundle');

for(const variant of logoVariants)test('loading pivot matches the visible pixels of the '+variant.value+' logo',async()=>{
 const {data,width,height}=PNG.sync.read(await readFile(new URL('../public'+variant.asset,import.meta.url)));
 let mass=0,x=0,y=0;for(let i=0;i<width*height;i++){const a=data[4*i+3];mass+=a;x+=a*(i%width+.5);y+=a*(Math.floor(i/width)+.5);}
 for(const [actual,expected] of [[100*x/mass/width,variant.inkCenter[0]],[100*y/mass/height,variant.inkCenter[1]]])assert(Math.abs(actual-expected)<.01);
});

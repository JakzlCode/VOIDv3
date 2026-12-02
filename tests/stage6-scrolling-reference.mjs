import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
export const referencePath='candidates/stage6-2/VOID-III.html';
export const referenceHash='94088b594dd95fe6e0a4ccc0321b3b99a1d5948d4c49289c6dec49840df93a92';
export const scrollingFiles=['scrolling.js','scroll-geometry.js','native-scroll.js','elastic-input.js','system-rubber-band.js','spring.js','elasticity.js','scroll-layer.js','scrolling.css','page-scrolling.js','page-scrolling.css','page-scrolling-preferences.js','components/scrolling-warning.js','design-tokens.js'].map(n=>'public/'+n);
// Source excerpt from referenceHash. This keeps historical standalone files out of a checkout.
export async function stage6Sources() {
 const bytes=await readFile(new URL('./fixtures/stage6-scrolling.json',import.meta.url));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),'1d950060ac182c7f19bc751e65521bb5b5eb8e918c6d5c78b5af042e698d07d2');
 return new Map(Object.entries(JSON.parse(bytes)));
}

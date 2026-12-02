import assert from 'node:assert/strict';
import test from 'node:test';
import {fontPreviewSubsets} from '../public/google-font-subsets.js';

const rule=(name,range,domain='fonts.gstatic.com')=>`@font-face{
  src:url(https://${domain}/s/${name}.woff2) format('woff2');
  unicode-range:${range};
}`;
const latin=rule('latin','U+0000-00FF');
const greek=rule('greek','U+0370-03FF');
const cyrillic=rule('cyrillic','U+04??');

test('font previews fetch only subsets that cover the sample and respect rule priority',()=>{
 const css=latin+greek+cyrillic+rule('preferred','U+0041');
 const sources=text=>fontPreviewSubsets(css,text).map(info=>new URL(info.url).pathname);
 assert.deepEqual(sources('Aa / 123'),['/s/latin.woff2','/s/preferred.woff2']);
 assert.deepEqual(sources('ΩЖ Ж'),['/s/greek.woff2','/s/cyrillic.woff2']);
 assert.throws(()=>sources('猫'),/No preview subset/);
});

test('font preview metadata cannot send downloads to unapproved domains or formats',()=>{
 assert.throws(()=>fontPreviewSubsets(rule('unexpected','U+0000-00FF','assets.example.com'),'Aa'),/No preview subset/);
 assert.throws(()=>fontPreviewSubsets(latin.replace("format('woff2')","format('svg')"),'Aa'),/No preview subset/);
});

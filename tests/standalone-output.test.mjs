import test from 'node:test';
import assert from 'node:assert/strict';
import {insertBeforeClosingTag,validateStandaloneOutput} from '../scripts/standalone-output.mjs';

const template='<!doctype html><html><head></head><body><main></main></body></html>';
test('standalone packaging preserves minifier dollar identifiers and replacement-like string contents',()=>{
 const code='let $=true,J=new Set; $&&!J.has($)&&J.add($); const text="price $& $1 $` $\\\'";';
 const payload=`<script type="module">${code}</script>`;
 const output=insertBeforeClosingTag(template,'</body>',payload);
 assert(output.includes(payload));validateStandaloneOutput(output);
 const broken=template.replace('</body>',payload+'</body>');
 assert.throws(()=>validateStandaloneOutput(broken),/Generated standalone script is invalid/);
});
test('styles are inserted literally, without interpreting replacement instructions',()=>{
 const css='<style>.example::after{content:"$& $` $\'"}</style>';
 const output=insertBeforeClosingTag(template,'</head>',css);
 assert(output.includes(css));assert.equal(output.split('</head>').length,2);
});
test('the final artifact check rejects missing, duplicate and invalid startup modules',()=>{
 assert.throws(()=>validateStandaloneOutput(template),/one inline module/);
 const good=insertBeforeClosingTag(template,'</body>','<script type="module">await Promise.resolve();</script>');
 validateStandaloneOutput(good);
 assert.throws(()=>validateStandaloneOutput(insertBeforeClosingTag(good,'</body>','<script type="module">;</script>')),/one inline module/);
 assert.throws(()=>validateStandaloneOutput(insertBeforeClosingTag(template,'</body>','<script type="module">let bad = ;</script>')),/Build stopped before replacing/);
 assert.throws(()=>insertBeforeClosingTag('missing','</body>','content'),/Missing standalone template tag/);
});

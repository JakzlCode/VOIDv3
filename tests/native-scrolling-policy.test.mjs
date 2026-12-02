import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parse} from 'acorn';
import {simple} from 'acorn-walk';
import {ScrollArea} from '../public/scrolling.js';

const source=await readFile(new URL('../public/scrolling.js',import.meta.url),'utf8');
const ast=parse(source,{ecmaVersion:'latest',sourceType:'module'});
const controller=ast.body.find(node=>node.type==='ExportNamedDeclaration'&&node.declaration?.id?.name==='ScrollArea').declaration;

test('normal input, scroll observation, and painting cannot cancel or write the native scroll position',()=>{
 const methods=new Set(['wheel','touchStart','touchMove','touchEnd','scrolled','update','applyBounce','resetBounce']);
 for(const method of controller.body.body.filter(method=>methods.has(method.key.name))){
  simple(method.value.body,{
   CallExpression(node){if(node.callee.type==='MemberExpression')assert(!['preventDefault','scrollTo','scrollBy'].includes(node.callee.property.name),`${method.key.name} must not cancel or synthesize native scrolling`);},
   AssignmentExpression(node){if(node.left.type==='MemberExpression')assert(!['scrollTop','scrollLeft'].includes(node.left.property.name),`${method.key.name} must not clamp native scrolling`);},
  });
 }
 assert.equal(ScrollArea.prototype.boundary,undefined);assert.equal(ScrollArea.prototype.writeScrollTop,undefined);
});

test('only the explicit reversal transaction and scrollbar controls can cancel input or forward movement',()=>{
 const cancellation=new Set(['reverseWheel','layerWheel','dragStart','dragMove','jumpToTrack','key']);
 const positionWrites=new Set(['forwardWheel','dragMove','jumpToTrack','key']);
 for(const method of controller.body.body)simple(method.value.body,{
  CallExpression(node){if(node.callee.type!=='MemberExpression')return;const name=node.callee.property.name;
   if(name==='preventDefault')assert(cancellation.has(method.key.name),method.key.name);
   if(['scrollTo','scrollBy'].includes(name))assert(positionWrites.has(method.key.name),method.key.name);
  },
  AssignmentExpression(node){if(node.left.type==='MemberExpression'&&['scrollTop','scrollLeft'].includes(node.left.property.name))assert(positionWrites.has(method.key.name),method.key.name);},
 });
 const reversal=ScrollArea.prototype.reverseWheel.toString();
 assert(reversal.indexOf('event.cancelable')<reversal.indexOf('event.preventDefault'));
 assert(reversal.indexOf('this.applyBounce')<reversal.indexOf('event.preventDefault'));
 assert(reversal.indexOf('event.defaultPrevented')<reversal.indexOf('this.forwardWheel'));
});

test('gesture controllers contain no independent release timer, position clamp, or competing animation loop',async()=>{
 for(const name of ['scrolling.js','system-rubber-band.js']){
  const text=await readFile(new URL(`../public/${name}`,import.meta.url),'utf8'),tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
  const classes=tree.body.filter(node=>node.type==='ExportNamedDeclaration'&&node.declaration?.type==='ClassDeclaration');
  for(const declaration of classes)simple(declaration.declaration,{
   CallExpression(node){const name=node.callee.name??node.callee.property?.name;assert(!['setTimeout','setInterval','requestAnimationFrame'].includes(name));},
  });
  assert(!/scriptedScrollEnd|writeScrollTop/.test(text));
 }
});

test('native edge affordances remain enabled without an input-driver override; disabled elasticity stays scoped',async()=>{
 const css=await readFile(new URL('../public/scrolling.css',import.meta.url),'utf8'),page=await readFile(new URL('../public/page-scrolling.css',import.meta.url),'utf8');
 for(const text of [css,page]){
  assert.match(text,/-webkit-overflow-scrolling:touch/);
  assert.match(text,/native-elastic=off[^\n]+overscroll-behavior-y:none/);assert(!text.includes('data-elastic-driver='));
 }
 assert.match(css,/native-elastic=on[^\n]+overscroll-behavior-y:auto/);
 assert.doesNotMatch(page,/native-elastic=on[^\n]+overscroll-behavior-y:auto/,'Keep a website’s authored scroll behavior');
 const settings=await readFile(new URL('../public/settings.css',import.meta.url),'utf8');assert.match(settings,/\.settings-panel\{[^}]*overflow:auto/);
});

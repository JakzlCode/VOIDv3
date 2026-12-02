import test from 'node:test';
import assert from 'node:assert/strict';
import {filterGoogleFonts,getGoogleFonts,googleFontCategories} from '../public/google-fonts-catalog.js';
const googleFonts=await getGoogleFonts();
import {downloadGoogleFont} from '../public/google-font-download.js';
import {deleteImportedFont,fontLimits} from '../public/font-library.js';
import {trackGeometry} from '../public/scroll-geometry.js';
const previousDocument=globalThis.document;
globalThis.document={createElement:()=>({})};
const {panicControls}=await import('../public/privacy-settings.js');
if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;

test('the Google Fonts catalog supports name and category filters using unique published families',()=>{
 assert(new Set(googleFonts.map(font=>font.id)).size===googleFonts.length);
 assert(googleFonts.length>2000);
 assert(filterGoogleFonts(googleFonts,' SPACE ','MONOSPACE').some(font=>font.name==='Space Mono'));
 assert(filterGoogleFonts(googleFonts,'Datatype','MONOSPACE').length>0);
 for(const font of googleFonts){
  assert(font.categories.some(category=>Object.hasOwn(googleFontCategories,category)));
  assert.match(font.source,/^https:\/\/raw\.githubusercontent\.com\/google\/fonts\/[a-f0-9]{40}\/(ofl|apache|ufl)\/[a-z0-9_]+\/.+\.(ttf|otf|woff2)$/);
 }

});

test('font downloads are scoped, omit credentials, enforce a stream size limit, and reject invalid binaries',async()=>{
 const font=googleFonts[0],controller=new AbortController(),data=new Uint8Array(44);
 data[1]=1;
 const result=await downloadGoogleFont(font,controller.signal,async(url,options)=>{
  assert.equal(url,font.source);
  assert.deepEqual(options,{mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
  return new Response(data);
 });
 assert.equal(result.byteLength,44);
 await assert.rejects(downloadGoogleFont({...font},controller.signal),/not in the Google Fonts catalog/);
 await assert.rejects(downloadGoogleFont(font,null,async()=>new Response('broken',{status:503})),/download failed/);
 await assert.rejects(downloadGoogleFont(font,null,async()=>new Response('bad format')),/supported font/);
 const oversized=new Response(new Uint8Array(44),{headers:{'Content-Length':String(fontLimits.catalogFile+1)}});
 await assert.rejects(downloadGoogleFont(font,null,async()=>oversized),/64 MB download limit/);
 const overrun=new Response(new ReadableStream({start(c){const bytes=new Uint8Array(1024*1024);for(let i=0;i<65;i++)c.enqueue(bytes);c.close();}}));
 await assert.rejects(downloadGoogleFont(font,null,async()=>overrun),/64 MB download limit/);
 await assert.rejects(deleteImportedFont('inter'),/Built-in fonts cannot be deleted/);
});

test('curved geometry follows inset CSS corners only during an active overscroll',()=>{
 const resting=trackGeometry(400,350,18,'y',0,100);
 assert.doesNotMatch(resting.path,/ A /);
 for(const offset of [-40,-10,-1,1,10,40]){
  const pulled=trackGeometry(400,350,18,'y',offset,100);
  assert.equal((pulled.path.match(/ A /g)||[]).length,1);
  assert.equal(pulled.restingLength,resting.restingLength);
 }
 assert.doesNotMatch(trackGeometry(400,350,18,'x',40,100).path,/ A /);
 assert.doesNotMatch(trackGeometry(400,350,0,'y',40,100).path,/ A /);
});

test('Panic Key guidance uses the same scoped markup in Settings and Quick Access',()=>{
 const original=panicControls(),quick=panicControls({prefix:'quick-'});
 assert.match(original,/id="panic-close-help" hidden/);
 assert.match(quick,/id="quick-panic-close-help" hidden/);
 assert.match(original,/Command \+ W.*Ctrl \+ W/);
 assert.match(original,/no supported setting/);
});

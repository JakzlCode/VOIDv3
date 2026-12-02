import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
const source=(await build({stdin:{contents:"import {rasterizeIcon,cleanIconSVG,iconCandidates} from './engine/site-icons.js';globalThis.icons={rasterizeIcon,cleanIconSVG,iconCandidates};",resolveDir:process.cwd()},bundle:true,format:'iife',write:false})).outputFiles[0].text;
const browser=await chromium.launch({headless:true,executablePath:browserPath()}),page=await browser.newPage(),results=[];
try{
 await page.setContent('<!doctype html><h1>Icon decoder</h1>');await page.addScriptTag({content:source});
 const data=await page.evaluate(async()=>{
  const doc=new DOMParser().parseFromString('<link rel="shortcut icon" href="../first.ico"><link rel="icon" sizes="32x32" href="./icon.png"><link rel="apple-touch-icon" href="/touch.png">','text/html');
  const candidates=icons.iconCandidates(doc,'https://example.com/assets/');
  const evil='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" onload="window.iconScriptRan=true"><script>window.iconScriptRan=true</script><foreignObject><div>Invalid</div></foreignObject><use href="https://example.com/resource.svg#x"/><rect width="32" height="32" fill="purple"/></svg>';
  const cleaned=icons.cleanIconSVG(evil);
  const urls=[],revoked=[],create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);URL.createObjectURL=blob=>{const url=create(blob);urls.push(url);return url;};URL.revokeObjectURL=url=>{revoked.push(url);revoke(url);};
  const svg=await icons.rasterizeIcon(new TextEncoder().encode(evil));
  const canvas=document.createElement('canvas');canvas.width=canvas.height=4;canvas.getContext('2d').fillRect(0,0,4,4);
  const bytes=type=>Uint8Array.from(atob(canvas.toDataURL(type).split(',')[1]),c=>c.charCodeAt(0));
  const png=bytes('image/png'),jpeg=bytes('image/jpeg');
  const ico=new Uint8Array(22+png.length),view=new DataView(ico.buffer);view.setUint16(2,1,true);view.setUint16(4,1,true);ico[6]=ico[7]=4;view.setUint16(10,1,true);view.setUint16(12,32,true);view.setUint32(14,png.length,true);view.setUint32(18,22,true);ico.set(png,22);
  const formats=[];for(const [name,body] of [['PNG',png],['JPEG',jpeg],['ICO',ico]]){const result=await icons.rasterizeIcon(body);const image=new Image();image.src=result;await image.decode();formats.push({name,width:image.naturalWidth,height:image.naturalHeight,data:result.startsWith('data:image/png;base64,')});}
  let invalid=false,oversized=false;try{await icons.rasterizeIcon(new TextEncoder().encode('<html>Failure</html>'));}catch{invalid=true;}
  try{await icons.rasterizeIcon(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="5000" height="1"/>'));}catch{oversized=true;}
  return {candidates,cleaned,scriptRan:!!window.iconScriptRan,svg:svg.startsWith('data:image/png;base64,'),formats,invalid,oversized,created:urls.length,revoked:revoked.length};
 });
 assert.deepEqual(data.candidates,['https://example.com/assets/icon.png','https://example.com/first.ico','https://example.com/touch.png']);results.push({name:'declared relative icons resolve against the original document base and size preferences',passed:true});
 assert(!/script|foreignObject|onload|https:\/\/example.com\/resource/.test(data.cleaned));assert(!data.scriptRan&&data.svg);results.push({name:'SVG scripts, embedded documents and external references are removed before rasterization',passed:true});
 assert(data.formats.every(item=>item.width===32&&item.height===32&&item.data));results.push({name:'PNG, JPEG and ICO decode to bounded browser-supported PNG tab icons',passed:true});
 assert(data.invalid&&data.oversized);results.push({name:'invalid responses and oversized image dimensions are rejected',passed:true});
 assert.equal(data.created,data.revoked);results.push({name:'successful and failed decodes revoke every temporary object URL',passed:true});console.log('PASS',results.length,'favicon decoder checks');
}catch(error){console.error(error.stack);process.exitCode=1;results.push({passed:false,error:error.message});}
finally{await writeFile('test-results/favicon-decoding.json',JSON.stringify({results},null,2));await browser.close();}

// Build-time only. Keep large byte strings outside the executable module.
import {parse} from 'acorn';
import {losslessPng} from './png-idat.mjs';
import {full} from 'acorn-walk';
import {gzipSync} from 'node:zlib';
import {packSource,sourceHelpers} from './packed-source.mjs';
import {validateStandaloneOutput} from './standalone-output.mjs';

const literal=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const modulePattern=/<script type="module">([\s\S]*?)<\/script>/;
const pngPrefix='data:image/png;base64,';
function replaceSpans(source,edits){
 let position=0;const parts=[];
 for(const [start,end,value] of edits.sort((a,b)=>a[0]-b[0])){
  if(start<position)throw Error('Overlapping package spans');
  parts.push(source.slice(position,start),value);position=end;
 }
 return parts.join('')+source.slice(position);
}
function svgParts(url){
 const xml=Buffer.from(url.split(',')[1],'base64').toString();
 const image=xml.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
 if(!image)return null;
 const left='data:image/svg+xml,'+encodeURIComponent(xml.slice(0,image.index)+pngPrefix);
 const right=encodeURIComponent(xml.slice(image.index+image[0].length));
 const compressed=losslessPng(Buffer.from(image[1],'base64')).toString('base64');
 return {left,right,png:image[0],compressed:pngPrefix+compressed,encoded:left+compressed+right};
}
export function compactPackage(input){
 validateStandaloneOutput(input);
 const match=modulePattern.exec(input);
 const [opening,tail]=[input.slice(0,match.index),input.slice(match.index+match[0].length)];
 const source=match[1],ast=parse(source,{ecmaVersion:'latest',sourceType:'module'});
 const loaders=[];
 full(ast,n=>{
  if(n.type==='FunctionDeclaration'&&!n.params.length&&n.end-n.start<1000&&source.slice(n.start,n.end).includes('failed to load wasm binary file at'))loaders.push(n);
 });
 const values=[];full(ast,node=>{if(node.type==='Literal'&&typeof node.value==='string')values.push(node);});
 const slots=[],setup=[],edits=[],refs=new Map(),carriers=[];
 const put=(value,expression)=>{const id=setup.length;setup.push('const voidAsset'+id+'='+expression+';');refs.set(value,'voidAsset'+id);return 'voidAsset'+id;};
 function carrier(value){
  if(!/^data:[\w.+/-]+(?:;charset=[\w-]+)?;base64,[A-Za-z0-9+/=]+$/.test(value))throw Error('Invalid inert asset');
  const id='void-payload-'+carriers.length;
  carriers.push({id,value});
  return 'document.getElementById('+literal(id)+').content.textContent';
 }
 let head=opening.replace(/<style>([\s\S]*?)<\/style>/,(_tag,css)=>'<style>'+slot(css,'document.head.querySelector("style").textContent')+'</style>');
 function slot(value,read){
  const marker='@@VOID_PACKAGE_SLOT_'+slots.length+'@@';
  slots.push({marker,value,read});return marker;
 }
 let linkIndex=0;
 head=head.replace(/href="(data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+)"/g,(_attr,url)=>{
  const {left,right,png,encoded}=svgParts(url);
  const ref=put(url,'document.head.querySelectorAll(\'link[rel~="icon"]\')['+(linkIndex++)+'].getAttribute("href")');
  put(png,literal(pngPrefix)+'+'+ref+'.slice('+left.length+',-'+right.length+')');
  return 'href="'+slot(encoded,ref)+'"';
 });
 for(const node of values){
  const value=node.value;
  if(!value.startsWith('data:image/svg+xml;base64,')||refs.has(value)||value.length<50000)continue;
  const wrapped=svgParts(value);if(!wrapped)continue;
  const png=refs.get(wrapped.png)||put(wrapped.png,carrier(wrapped.compressed));
  put(value,literal(wrapped.left)+'+'+png+'.slice('+pngPrefix.length+')+'+literal(wrapped.right));
 }
 // Large logos without an SVG wrapper also belong outside executable JavaScript.
 for(const {value} of values){
  if(!value.startsWith(pngPrefix)||value.length<50000||refs.has(value))continue;
  const bytes=Buffer.from(value.slice(pngPrefix.length),'base64');
  put(value,carrier(pngPrefix+losslessPng(bytes).toString('base64')));
 }
 // Download-only properties stay lazy, including fonts' license files.
 const downloadObject=ast.body.flatMap(n=>n.declarations||[]).find(d=>d.id.name==='embeddedFiles')?.init;
 if(downloadObject?.type!=='ObjectExpression')throw Error('Missing embedded file directory');
 const wasm=values.filter(n=>n.value.startsWith('data:application/octet-stream;base64,')&&n.value.length>1000000);
 if(wasm.length!==1||loaders.length!==1)throw Error('Unexpected pinned libcurl WASM bootstrap');
 const compressed=gzipSync(Buffer.from(wasm[0].value.split(',')[1],'base64'),{level:9});
 const binary=carrier('data:application/wasm+gzip;base64,'+compressed.toString('base64'));
 // Keep libcurl's single-file initialization and native error handling. Replace
 // only the binary loader, so fetch never parses a multi-megabyte data URL.
 edits.push([wasm[0].start,wasm[0].end,literal('data:application/octet-stream;base64,')]);
 edits.push([loaders[0].body.start,loaders[0].body.end,'{return voidWasm()}']);
 const shared=[...refs].filter(([v])=>v.startsWith(pngPrefix)).map(([v,id])=>[v,'voidDecode('+id+')']);
 const fonts=opening.match(/data:font\/woff2;base64,[A-Za-z0-9+/=]+/g)||[];
 fonts.forEach((font,i)=>shared.push([font,'voidDecode(fonts['+i+'])']));
 const downloads=new Map(downloadObject.properties.map(p=>[p.key.value,p.value.value]));
 const archive=downloads.get('/source.tar.gz');downloads.delete('/source.tar.gz');
 const packed=packSource(archive,wasm[0].value,shared,downloads);
 const helpers=sourceHelpers(binary,carrier(packed.value),packed.restore);
 for(const prop of downloadObject.properties){
  const name=prop.key.value;
  const expr=name==='/source.tar.gz'?'null':packed.files.has(name)?literal(packed.files.get(name)):carrier(prop.value.value);
  edits.push([prop.start,prop.end,literal(name)+':'+expr]);
 }
 for(const node of values){
  const expr=refs.get(node.value);if(expr)edits.push([node.start,node.end,expr]);
 }
 let code=replaceSpans(source,edits);
 const eager="globalThis.__VOID_DOCUMENT__='<!doctype html>'+document.documentElement.outerHTML;";
 const original="const value=embeddedFiles[href],comma=value.indexOf(','),bytes=decodeDownload(value.slice(comma+1)),url=URL.createObjectURL(new Blob([bytes],{type:value.slice(5,value.indexOf(';'))}));";
 if(!code.includes(eager)||!code.includes(original))throw Error('Unknown standalone bootstrap');
 code=code.replace(eager,'').replace("document.addEventListener('click',event=>","document.addEventListener('click',async event=>")
  .replace(original,'const url=URL.createObjectURL(await voidDownload(embeddedFiles[href]));');
 const templates=carriers.map(({id,value})=>'<template id="'+id+'">'+slot(value,'document.getElementById('+literal(id)+').content.textContent')+'</template>').join('');
 const moduleSlot=slot(null,'document.querySelector(\'script[type="module"]\').textContent');
 const skeleton=head+templates+'<script type="module">'+moduleSlot+'</script>'+tail;
 // The original shell contains no browsing state. Assemble it only on an explicit blank-tab action.
 const fragments=skeleton.split(/(@@VOID_PACKAGE_SLOT_\d+@@)/g);
 const byMarker=new Map(slots.map(s=>[s.marker,s]));
 // Snapshot immutable carrier text nodes and the initial favicon strings. No live page DOM is serialized.
 const refsForShell=slots.map(({read})=>read.endsWith('.textContent')?read.slice(0,-12):read);
 const segments=fragments.map(part=>{
   const s=byMarker.get(part);return s?'voidShellParts['+slots.indexOf(s)+']'+(s.read.endsWith('.textContent')?'.textContent':''):literal(part);
 });
 const prelude=setup.join('\n')+'\nconst voidShellParts=['+refsForShell.join(',')+'];\nObject.defineProperty(globalThis,"__VOID_DOCUMENT__",{configurable:true,get(){return ['+segments.join(',')+'].join("")}});\n';
 byMarker.get(moduleSlot).value=prelude+helpers+code;
 const html=fragments.map(part=>byMarker.get(part)?.value??part).join('');
 validateStandaloneOutput(html);
 return html;
}

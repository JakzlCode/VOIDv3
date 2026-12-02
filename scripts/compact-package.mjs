// Build-time only. Keep large byte strings outside the executable module.
import {parse} from 'acorn';
import {losslessPng} from './png-idat.mjs';
import {full} from 'acorn-walk';
import {spawnSync} from 'node:child_process';
import {gunzipSync} from 'node:zlib';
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
export function compressSource(url){
 const tar=gunzipSync(Buffer.from(url.split(',')[1],'base64'));
 const result=spawnSync('xz',['-6','--stdout'],{input:tar,maxBuffer:tar.length+1048576});
 if(result.status!==0)throw Error('xz is required on the build machine: '+(result.error?.message||result.stderr));
 const check=spawnSync('xz',['-dc'],{input:result.stdout,maxBuffer:tar.length+1024});
 if(check.status!==0||!check.stdout.equals(tar))throw Error('Corresponding source archive failed byte-for-byte verification');
 return 'data:application/x-xz;base64,'+result.stdout.toString('base64');
}

export function compactPackage(input){
 validateStandaloneOutput(input);
 const match=modulePattern.exec(input);
 const [opening,tail]=[input.slice(0,match.index),input.slice(match.index+match[0].length)];
 const source=match[1],ast=parse(source,{ecmaVersion:'latest',sourceType:'module'});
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
 const seenDownloads=new Map();
 for(const prop of downloadObject.properties){
  const name=prop.key.value,old=prop.value.value;
  const value=name==='/source.tar.gz'?compressSource(old):old;
  let expr=seenDownloads.get(value);if(!expr){expr=carrier(value);seenDownloads.set(value,expr);}
  edits.push([prop.start,prop.end,'get '+literal(name)+'(){return '+expr+'}']);
 }
 for(const node of values){
  let expr=refs.get(node.value);
  if(node.value.startsWith('data:application/octet-stream;base64,')&&node.value.length>1000000)expr=carrier(node.value);
  if(expr)edits.push([node.start,node.end,expr]);
 }
 let code=replaceSpans(source,edits);
 const eager="globalThis.__VOID_DOCUMENT__='<!doctype html>'+document.documentElement.outerHTML;";
 if(!code.includes(eager))throw Error('Unknown blank-document bootstrap');
 code=code.replace(eager,'').replaceAll('/source.tar.gz','/source.tar.xz').replaceAll('void-iii-source.tar.gz','void-iii-source.tar.xz');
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
 byMarker.get(moduleSlot).value=prelude+code;
 const html=fragments.map(part=>byMarker.get(part)?.value??part).join('');
 validateStandaloneOutput(html);
 return html;
}

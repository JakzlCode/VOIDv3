import {gzipSync,gunzipSync} from 'node:zlib';

// Store the source tar with holes for resources already available to the app.
// The offsets address uncompressed bytes, never names, paths or user settings.
export function packSource(archive,wasm,resources,notices){
 const tar=gunzipSync(Buffer.from(archive.split(',')[1],'base64'));
 const holes=[],files=new Map();
 for(const [name,url] of notices){
  const bytes=Buffer.from(url.split(',')[1],'base64'),start=tar.indexOf(bytes);
  if(start>=0)files.set(name,[start,bytes.length,url.slice(5,url.indexOf(';'))]);
 }
 const omit=(bytes,read)=>{
  const pos=tar.indexOf(bytes);
  if(pos<0)return;
  holes.push({pos,length:bytes.length,read});
  tar.fill(0,pos,pos+bytes.length);
 };
 omit(Buffer.from(wasm.split(',')[1]),'new TextEncoder().encode(voidBase64(await voidWasm()))');
 for(const [url,read] of resources)omit(Buffer.from(url.split(',')[1],'base64'),read);
 const value='data:application/x-void-source;base64,'+gzipSync(tar,{level:9}).toString('base64');
 const restore=holes.map(({pos,length,read})=>'put('+pos+','+length+','+read+');').join('\n');
 return {value,files,restore};
}

// These helpers are serialized into the standalone bootstrap. Only a user
// download expands the archive. Keep the WASM instance in the original glue.
export function voidDecode(url){return decodeDownload(url.slice(url.indexOf(',')+1))}
export async function voidInflate(url){
 const stream=new Blob([voidDecode(url)]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Uint8Array(await new Response(stream).arrayBuffer());
}
export function voidBase64(bytes){
 if(bytes.toBase64)return bytes.toBase64();
 const parts=[];
 for(let p=0;p<bytes.length;p+=24576)parts.push(btoa(String.fromCharCode(...bytes.subarray(p,p+24576))));
 return parts.join('');
}
export async function voidDownload(value){
 if(typeof value==='string')return new Blob([voidDecode(value)],{type:value.slice(5,value.indexOf(';'))});
 const tar=await voidInflate(voidArchive());
 if(value){
  const [start,length,type]=value;
  return new Blob([tar.subarray(start,start+length)],{type});
 }
 const put=(pos,length,bytes)=>{
  if(bytes.length!==length)throw Error('Source resource length changed');
  tar.set(bytes,pos);
 };
 await voidRestore(put);
 return new Response(new Blob([tar]).stream().pipeThrough(new CompressionStream('gzip')),
  {headers:{'Content-Type':'application/gzip'}}).blob();
}
export function sourceHelpers(wasm,archive,restore){
 return [voidDecode,voidInflate,voidBase64,voidDownload].map(f=>f.toString()).join('\n')+
 '\nfunction voidWasm(){return voidInflate('+wasm+')}function voidArchive(){return '+archive+'}'+
 '\nasync function voidRestore(put){const fonts=document.head.querySelector("style").textContent.match(/data:font\\/woff2;base64,[A-Za-z0-9+\\/=]+/g);'+restore+'}\n';
}

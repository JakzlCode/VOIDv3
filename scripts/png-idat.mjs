// Build-time recompression only. Keep every filtered scanline and ancillary chunk.
import {inflateSync,deflateSync,crc32} from 'node:zlib';
export function pngContent(bytes){
 const chunks=[],idat=[];
 for(let offset=8;offset<bytes.length;){
  const size=bytes.readUInt32BE(offset),end=offset+12+size;
  if(end>bytes.length)throw Error('Truncated PNG');
  const chunk=bytes.subarray(offset,end),type=chunk.toString('ascii',4,8);
  if(type==='IDAT')idat.push(chunk.subarray(8,-4));
  chunks.push({type,chunk});offset=end;
 }
 return {chunks,filtered:inflateSync(Buffer.concat(idat)),compressedBytes:idat.reduce((n,b)=>n+b.length,0)};
}
export function losslessPng(bytes){
 const {chunks,filtered,compressedBytes}=pngContent(bytes);
 const compressed=deflateSync(filtered,{level:9});
 if(compressed.length>=compressedBytes)return bytes;
 const chunk=Buffer.alloc(12+compressed.length);
 chunk.writeUInt32BE(compressed.length);chunk.write('IDAT',4);compressed.copy(chunk,8);
 chunk.writeUInt32BE(crc32(chunk.subarray(4,-4)),chunk.length-4);
 let inserted=false;const out=[bytes.subarray(0,8)];
 for(const item of chunks){
  if(item.type!=='IDAT')out.push(item.chunk);
  else if(!inserted){out.push(chunk);inserted=true;}
 }
 return Buffer.concat(out);
}

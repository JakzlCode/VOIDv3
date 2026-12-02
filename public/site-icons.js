// Site icons cross the proxy boundary only after decoding into a small PNG.
export function safeSiteIcon(value){
 if(typeof value!=='string'||value.length>24000||!/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value))return null;
 try{
  const bytes=atob(value.slice(value.indexOf(',')+1));
  if(bytes.length<24||[137,80,78,71,13,10,26,10].some((byte,index)=>bytes.charCodeAt(index)!==byte)||bytes.slice(12,16)!=='IHDR')return null;
  const dimension=offset=>[0,1,2,3].reduce((sum,index)=>sum*256+bytes.charCodeAt(offset+index),0);
  return dimension(16)>0&&dimension(16)<=64&&dimension(20)>0&&dimension(20)<=64?value:null;
 }catch{return null;}
}
export function siteOrigin(value){try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)?url.origin:null;}catch{return null;}}

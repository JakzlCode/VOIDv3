// Host navigation only. The proxy's separate URL rules continue to apply to websites.
export function panicDestination(input){
 if(typeof input!=='string')return null;
 const value=input.trim();
 if(!value||value.length>2048||/[\u0000-\u001f\u007f]/.test(value))return null;
 try{
  const filePath=path=>path.split('/').map(encodeURIComponent).join('/');
  if(/^[a-z]:[\\/]/i.test(value))return new URL('file:///'+value.slice(0,2)+filePath(value.slice(2).replaceAll('\\','/'))).href;
  if(value.startsWith('/')&&!value.startsWith('//'))return new URL('file://'+filePath(value)).href;
  const explicit=/^(https?:\/\/|file:\/\/)/i.test(value);
  if(!explicit&&!/^[\p{L}\d-]+(?:\.[\p{L}\d-]+)+(?::\d+)?(?:[/?#]|$)/u.test(value))return null;
  const url=new URL(explicit?value:'https://'+value);
  if(url.username||url.password)return null;
  if(url.protocol==='file:')return !url.hostname&&url.pathname!=='/'?url.href:null;
  return ['http:','https:'].includes(url.protocol)&&url.hostname?url.href:null;
 }catch{return null;}
}

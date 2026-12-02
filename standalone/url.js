export function destination(value,base) {
 const url=new URL(value,base);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new Error('Only HTTP and HTTPS addresses without credentials are supported.');
 const host=url.hostname.toLowerCase();if(host==='localhost'||host.endsWith('.localhost')||host.endsWith('.local')||host.endsWith('.internal')||!host.includes('.')||/^[\d.]+$/.test(host)||host.includes(':')||url.port&&!['80','443'].includes(url.port))throw new Error('Private addresses, direct IP addresses and non-web ports are unavailable.');
 return url.href;
}
export function dataURL(bytes,type='application/octet-stream'){
 if(typeof bytes==='string')bytes=new TextEncoder().encode(bytes);
 if(!(bytes instanceof Uint8Array))bytes=new Uint8Array(bytes);
 const prefix=`data:${type};base64,`;
 if(typeof bytes.toBase64==='function')return prefix+bytes.toBase64();
 let text='';
 for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));
 return prefix+btoa(text);
}
export const json=value=>JSON.stringify(value).replace(/</g,'\\u003c');

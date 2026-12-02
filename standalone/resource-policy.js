import {ProxyFailure} from './network-policy.js';
export function checkResourceCors(response,source,credentials='same-origin'){
 if(new URL(response.url).origin===new URL(source).origin)return;
 const headers=new Headers(response.headers),allow=headers.get('access-control-allow-origin');
 if(allow!=='*'&&allow!==new URL(source).origin||credentials==='include'&&(allow==='*'||headers.get('access-control-allow-credentials')!=='true'))throw new ProxyFailure('cors','The resource does not permit this page origin.');
}
export async function verifyIntegrity(bytes,metadata){
 if(!metadata)return;
 const tokens=String(metadata).trim().split(/\s+/).map(token=>/^(sha256|sha384|sha512)-([A-Za-z0-9+/_-]+={0,2})(?:\?.*)?$/.exec(token)).filter(Boolean);
 if(!tokens.length)return;const strongest=tokens.map(t=>t[1]).sort().at(-1);
 const digest=new Uint8Array(await crypto.subtle.digest(strongest.replace('sha','SHA-'),bytes));let binary='';for(const b of digest)binary+=String.fromCharCode(b);const value=btoa(binary).replace(/=+$/,'');
 if(!tokens.some(t=>t[1]===strongest&&t[2].replace(/-/g,'+').replace(/_/g,'/').replace(/=+$/,'')===value))throw new ProxyFailure('integrity','The resource failed its integrity check.');
}

import {suffixRules} from './public-suffix-rules.js';
const exact=new Set(),wildcard=new Set(),exceptions=new Set();
for(const rule of suffixRules.split('\n')){if(rule.startsWith('!'))exceptions.add(rule.slice(1));else if(rule.startsWith('*.'))wildcard.add(rule.slice(2));else exact.add(rule);}
export function publicSuffix(host){
 const labels=host.toLowerCase().split('.');let count=1;
 for(let i=0;i<labels.length;i++){const suffix=labels.slice(i).join('.');if(exceptions.has(suffix))return labels.slice(i+1).join('.');if(exact.has(suffix))count=Math.max(count,labels.length-i);if(i>0&&wildcard.has(suffix))count=Math.max(count,labels.length-i+1);}
 return labels.slice(-count).join('.');
}
export function domainMatches(host,domain){return host===domain||host.endsWith('.'+domain);}
export function pathMatches(path,cookiePath){return path===cookiePath||path.startsWith(cookiePath.endsWith('/')?cookiePath:cookiePath+'/');}
export function cookieDomain(host,attribute){
 if(!attribute)return {domain:host,hostOnly:true};
 let domain=attribute.replace(/^\./,'').toLowerCase();
 if(!domain||/[\s/:@%\\?#]/.test(domain)||domain.endsWith('.'))return null;
 try{domain=new URL('https://'+domain).hostname;}catch{return null;}
 if(!domainMatches(host,domain))return null;
 if(publicSuffix(domain)===domain)return domain===host?{domain,hostOnly:true}:null;
 return {domain,hostOnly:false};
}
export function cookiePairValid(name,value){return typeof name==='string'&&typeof value==='string'&&!!name&&!/[\x00-\x20\x7f()<>@,;:\\"/\[\]?={}]/.test(name)&&!/[\x00-\x1f\x7f;]/.test(value)&&(name.length+value.length)<=4096;}
export function storageItems(items){
 if(!items||typeof items!=='object'||Array.isArray(items)||![Object.prototype,null].includes(Object.getPrototypeOf(items)))throw new Error('Invalid site storage.');
 const result=Object.create(null);let size=0,count=0;
 for(const key of Object.keys(items)){const value=items[key];if(typeof value!=='string'||++count>10000||(size+=key.length+value.length)>2000000)throw new Error('Site storage exceeds its limit.');result[key]=value;}
 return result;
}

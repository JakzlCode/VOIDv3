import {storage} from '../public/persistence.js';
import {cookieDomain,cookiePairValid,domainMatches,pathMatches,publicSuffix,storageItems} from './cookie-policy.js';
export class SiteSession {
 constructor(){
  const cookies=storage.read('standalone-cookies',[]),local=storage.read('standalone-sites',{});
  // Invalid persisted records are ignored in memory; valid preferences/data are not reset.
  this.cookies=Array.isArray(cookies)?cookies.filter(c=>c&&cookiePairValid(c.name,c.value)&&typeof c.domain==='string'&&typeof c.path==='string'&&c.path.startsWith('/')&&c.domain===c.domain.toLowerCase()&&!/[\s/:@%\\?#]/.test(c.domain)&&!c.domain.endsWith('.')&&(c.hostOnly||publicSuffix(c.domain)!==c.domain)&&(c.expires===null||Number.isFinite(c.expires)&&c.expires>Date.now())).slice(-3000):[];
  this.local=Object.create(null);this.session=Object.create(null);
  if(local&&typeof local==='object'&&!Array.isArray(local))for(const [origin,items]of Object.entries(local))try{const u=new URL(origin);if(['http:','https:'].includes(u.protocol)&&u.origin===origin)this.local[origin]=storageItems(items);}catch{}
 }
 setCookie(url,line,script=false){
  if(typeof line!=='string'||line.length>8192||/[\x00-\x1f\x7f]/.test(line))return;
  const u=new URL(url),parts=line.split(';'),pair=parts.shift(),equal=pair.indexOf('=');if(equal<1)return;
  const attributes=Object.fromEntries(parts.map(p=>{const i=p.indexOf('=');return [(i<0?p:p.slice(0,i)).trim().toLowerCase(),i<0?'':p.slice(i+1).trim()];}));
  const scope=cookieDomain(u.hostname,attributes.domain);if(!scope)return;const {domain,hostOnly}=scope;
  const path=attributes.path?.startsWith('/')?attributes.path:u.pathname.slice(0,u.pathname.lastIndexOf('/'))||'/';
  const item={name:pair.slice(0,equal).trim(),value:pair.slice(equal+1),domain,path,hostOnly,secure:'secure'in attributes,httpOnly:!script&&'httponly'in attributes,expires:null};
  if(!cookiePairValid(item.name,item.value)||script&&'httponly'in attributes||item.secure&&u.protocol!=='https:')return;
  if(item.name.startsWith('__Secure-')&&!item.secure||item.name.startsWith('__Host-')&&(!item.secure||'domain'in attributes||attributes.path!=='/'))return;
  const old=this.cookies.find(c=>c.name===item.name&&c.domain===domain&&c.path===path);if(script&&old?.httpOnly)return;
  // An insecure response may not overwrite, delete, or shadow an existing Secure cookie.
  if(u.protocol!=='https:'&&this.cookies.some(c=>c.secure&&c.name===item.name&&(c.expires===null||c.expires>Date.now())&&(domainMatches(domain,c.domain)||domainMatches(c.domain,domain))&&pathMatches(path,c.path)))return;
  if('max-age'in attributes&&/^-?\d+$/.test(attributes['max-age'])&&Number.isFinite(Number(attributes['max-age'])))item.expires=Date.now()+Number(attributes['max-age'])*1000;else if(Number.isFinite(Date.parse(attributes.expires)))item.expires=Date.parse(attributes.expires);
  this.cookies=this.cookies.filter(c=>!(c.name===item.name&&c.domain===domain&&c.path===path)&&(c.expires===null||c.expires>Date.now()));if(item.expires===null||item.expires>Date.now())this.cookies.push(item);this.cookies=this.cookies.slice(-3000);storage.write('standalone-cookies',this.cookies);
 }
 cookieHeader(url,script=false){if(!this.cookies.length)return '';const u=new URL(url);return this.cookies.filter(c=>(c.hostOnly?u.hostname===c.domain:domainMatches(u.hostname,c.domain))&&pathMatches(u.pathname,c.path)&&(!c.secure||u.protocol==='https:')&&(!script||!c.httpOnly)&&(c.expires===null||c.expires>Date.now())).sort((a,b)=>b.path.length-a.path.length).map(c=>c.name+'='+c.value).join('; ');}
 snapshot(url,tabId){const origin=new URL(url).origin;return {cookies:this.cookieHeader(url,true),local:this.local[origin]||{},session:this.session[tabId]?.[origin]||{}};}
 write(url,tabId,kind,items){
  if(!['local','session'].includes(kind))throw new Error('Invalid storage kind.');
  const origin=new URL(url).origin,validated=storageItems(items),target=kind==='local'?this.local:(this.session[tabId]??=Object.create(null));
  if(!Object.hasOwn(target,origin)&&Object.keys(target).length>=1000)throw new Error('Site storage origin limit reached.');
  target[origin]=validated;if(kind==='local')storage.write('standalone-sites',this.local);
 }
 clear(){this.cookies=[];this.local=Object.create(null);this.session=Object.create(null);storage.remove('standalone-cookies');storage.remove('standalone-sites');}
}

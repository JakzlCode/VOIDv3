import {isInternal,internalRoute} from './utils.js';

export function addressDisplay(value,full=true){
 if(isInternal(value)){
  const prefix='void://';
  if(full)return {prefix,primary:value.slice(prefix.length),suffix:''};
  return {primary:internalRoute(value).slice(prefix.length)};
 }
 try{
  const url=new URL(value);
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)return {primary:value};
  // Host includes the port and every label, including www. Keep encoded paths
  // and the browser's ASCII form of internationalized hostnames.
  const prefix=url.protocol+'//';
  return {
   prefix:full?prefix:'',
   primary:url.host+(full||url.pathname!=='/'?url.pathname:''),
   suffix:full?url.href.slice(prefix.length+url.host.length+url.pathname.length):'',
  };
 }catch{return {primary:value};}
}

// Independent HTTP adapter for https://github.com/tomphttp/specifications/blob/master/BareServerV3.md
import {Transport} from './transport.js';
import {bareRoot} from '../public/transport-config.js';
import {ProxyFailure,deadline,retryDelay,withSignal} from './network-policy.js';

const invalid=()=>new ProxyFailure('bare','Invalid Bare v3 response. Check the endpoint and CORS exposure of X-Bare headers.');
const limit=65536,chunk=3072,key='x-bare-headers';
function envelope(target,headers){
 const url=new URL(target);url.hash='';
 const fields=new Headers({'x-bare-url':url.href});
 // Framing and compression are negotiated on the server's HTTP hop.
 const forwarded=new Headers(headers);
 for(const name of ['accept-encoding','content-length','connection','keep-alive','transfer-encoding','upgrade','proxy-connection','proxy-authorization','te','trailer'])forwarded.delete(name);
 const json=JSON.stringify({...Object.fromEntries(forwarded),Host:url.host}).replace(/[^ -~]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
 if(json.length>limit)throw new ProxyFailure('resource','Request headers exceed the Bare transport limit.');
 if(json.length<=chunk)fields.set(key,json);
 else for(let i=0;i<json.length;i+=chunk)fields.set(key+'-'+i/chunk,';'+json.slice(i,i+chunk));
 return fields;
}
function decode(response,method){
 const h=response.headers,status=h.get('x-bare-status');
 if(!/^[2-5]\d\d$/.test(status))throw invalid();
 let json=h.get(key);
 const parts=[...h.keys()].filter(k=>k.startsWith(key+'-'));
 if(parts.length){
  if(json!==null||parts.length>Math.ceil(limit/chunk))throw invalid();
  json='';
  for(let i=0;i<parts.length;i++){
   const part=h.get(key+'-'+i);
   if(!part?.startsWith(';'))throw invalid();
   json+=part.slice(1);
  }
 }
 if(!json||json.length>limit)throw invalid();
 const fields=JSON.parse(json),headers=new Headers(),raw_headers=[];
 if(!fields||typeof fields!=='object'||Array.isArray(fields))throw invalid();
 for(const [name,values] of Object.entries(fields)){
  for(const value of Array.isArray(values)?values:[values]){
   if(typeof value!=='string'||raw_headers.length>=1024||/[\r\n\0]/.test(value))throw invalid();
   headers.append(name,value);raw_headers.push([name,value]);
  }
 }
 const empty=method==='HEAD'||[204,205,304].includes(+status);
 if(empty)response.body?.cancel().catch(()=>{});
 return {status:+status,statusText:h.get('x-bare-status-text')||'',headers,raw_headers,body:empty?null:response.body};
}

export class BareTransport extends Transport {
 constructor(jar,changed,options={}){
  super(jar,changed,options);
  this.root=bareRoot(options.endpoint);
  this.endpoint=this.root?new URL(this.root).origin:'';
  this.client={fetch:async(url,init)=>{
   const headers=envelope(url,init.headers);
   // Node HTTP does not automatically frame DELETE payloads. Forward only
   // the browser-computed length of this transfer, never a website value.
   if(init.method==='DELETE'&&init.body!=null)headers.set('x-bare-forward-headers','content-length');
   const res=await this.send(this.root+'v3/',{...init,headers});
   if(init.method==='OPTIONS'&&[200,204].includes(res.status)&&!res.headers.has('x-bare-status'))
    throw new ProxyFailure('unsupported','This Bare relay handled OPTIONS locally instead of forwarding the request.');
   try{return decode(res,init.method);}
   catch{res.body?.cancel().catch(()=>{});throw invalid();}
  }};
 }
 get capabilities(){return {protocol:'bare-v3',http:true,websocket:false};}
 socket(){throw new ProxyFailure('unsupported','Bare v3 Only does not support website WebSockets. Select Wisp Only.');}
 diagnostics(){return {...super.diagnostics(),ready:this.state==='CONNECTED',endpoint:this.endpoint,error:this.problem?.message};}
 async send(url,init){
  if(Date.now()<this.retryAt)throw new ProxyFailure('rate-limit','Bare server cooldown active. Retry later.');
  let response;
  try{response=await fetch(url,{...init,credentials:'omit',redirect:'error',mode:'cors',cache:'no-store',referrerPolicy:'no-referrer'});}
  catch{init.signal.throwIfAborted();throw new ProxyFailure('bare','Bare request failed. Check server availability, TLS and CORS permissions.');}
  if(response.ok)return response;
  response.body?.cancel().catch(()=>{});
  if(response.status===429||response.status===503){
   const delay=response.headers.get('retry-after'),now=Date.now();
   const requested=/^\d+$/.test(delay)?Number(delay)*1000:Date.parse(delay)-now;
   this.retryAt=Math.max(this.retryAt||0,now+Math.max(retryDelay(delay),Number.isFinite(requested)?requested:0));
   throw new ProxyFailure('rate-limit','Bare server temporarily unavailable. Retry later.');
  }
  throw new ProxyFailure('bare','Bare server rejected the request (HTTP '+response.status+').');
 }
 ensure({manual=false}={}){
  if(this.disposed)return Promise.reject(this.epoch.signal.reason);
  if(this.recovering)return this.recovering;
  if(this.state==='CONNECTED'&&!manual)return Promise.resolve();
  if(this.problem&&!manual)return Promise.reject(this.problem);
  if(this.state==='CONNECTED')this.setState('DISCONNECTED');
  this.problem=null;this.unsupported=false;
  const scope=deadline(this.limits.health,this.epoch.signal,new ProxyFailure('bare','Bare endpoint check timed out.'));
  this.recovering=Promise.resolve().then(async()=>{
   scope.signal.throwIfAborted();
   if(!this.root)throw new ProxyFailure('bare','Set an authorized Bare server URL in Advanced settings.');
   const start=performance.now(),response=await this.send(this.root,{signal:scope.signal});
   const data=JSON.parse(new TextDecoder().decode(await this.readBody(response,limit,scope.signal)));
   scope.signal.throwIfAborted();
   if(!Array.isArray(data?.versions)||!data.versions.includes('v3')){this.unsupported=Array.isArray(data?.versions);throw invalid();}
   this.initializationMs=performance.now()-start;this.lastConnected=Date.now();
   this.connectionPhase='ready';this.setState('CONNECTED');
  }).catch(error=>{
   if(this.disposed)throw this.epoch.signal.reason;
   this.problem=error instanceof ProxyFailure?error:invalid();
   this.connectionPhase='failed';this.setState('UNAVAILABLE');this.rejectQueued(this.problem);throw this.problem;
  }).finally(()=>{scope.dispose();this.recovering=null;if(this.state==='CONNECTED')this.drain();});
  this.connectionPhase='initializing';this.setState('CONNECTING');
  return this.recovering;
 }
 async exchange(operation,signal){
  const combined=AbortSignal.any([signal,this.epoch.signal]);
  return withSignal(()=>operation(this.client,combined),combined);
 }
 retire(reason){this.epoch.abort(reason);this.generation++;}
}

import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
const b=await build({stdin:{contents:(await readFile(new URL('../standalone/transport.js',import.meta.url),'utf8')).replace("import {libcurl} from 'libcurl.js/bundled';",'const libcurl={};')+"\nexport {fetchPolicy,exposedResponse,unsafeHeaders} from './cors-policy.js';",resolveDir:new URL('../standalone',import.meta.url).pathname},bundle:true,platform:'node',format:'esm',write:false});
export const {Transport,relayEndpoints,fetchPolicy,exposedResponse,unsafeHeaders}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text+'\n//# sourceURL=void-stage1-fixture.mjs').toString('base64'));
export const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return{promise,resolve,reject};};
export const curlError=code=>new Error(`Request failed with error code ${code}: fixture`);
export function fixture(options={}){
 const calls=[],sessions=[],sockets=[],changes=[],events=new EventTarget(),navigator={onLine:true},document=new EventTarget();document.visibilityState='visible';
 const plans=new Map(),engine={ready:false,loads:0,endpoint:'',wisp:{wisp_connections:{}},load_wasm:async()=>{engine.loads++;engine.ready=true;},set_websocket(endpoint){engine.endpoint=endpoint;changes.push(endpoint);}};
 const config=endpoint=>plans.get(endpoint)||{};
 class Socket extends EventTarget{
  constructor(endpoint){super();this.endpoint=endpoint;this.readyState=0;sockets.push(this);queueMicrotask(()=>{if(this.readyState===3)return;if(config(endpoint).probe==='hang')return;if(config(endpoint).probe==='fail'){this.onerror?.(new Event('error'));return;}this.readyState=1;this.onopen?.();});}
  close(){if(this.readyState===3)return;this.readyState=3;queueMicrotask(()=>{this.onclose?.();this.dispatchEvent(new Event('close'));});}
 }
 class HTTPSession{
  constructor(){this.endpoint=engine.endpoint;this.closed=0;this.limits=null;sessions.push(this);if(!engine.wisp.wisp_connections[this.endpoint]){const link=new EventTarget();link.connected=true;link.connecting=false;link.ws=new Socket(this.endpoint);link.ws.addEventListener('close',()=>{link.connected=false;link.dispatchEvent(new Event('close'));});engine.wisp.wisp_connections[this.endpoint]=link;}}
  set_connections(...args){this.limits=args;}
  async fetch(url,init={}){calls.push({endpoint:this.endpoint,url,init,session:this});const plan=config(this.endpoint);if(url==='https://example.com/'){if(plan.health)return plan.health({url,init,session:this,engine});return new Response('<title>Example Domain</title><h1>Example Domain</h1>',{headers:{'Content-Type':'text/html'}});}return plan.request?plan.request({url,init,session:this,engine}):new Response('ok');}
  close(){this.closed++;}
 }
 engine.HTTPSession=HTTPSession;
 const jar=options.jar||{cookieHeader:()=>'',setCookie(){}};
 const transport=new Transport(jar,options.changed||(()=>{}),{engine,WebSocket:Socket,events,navigator,document,random:()=>.5,limits:{probe:20,health:35,cycle:500,request:400,queue:600,retry:1,...options.limits}});
 const disconnect=()=>{const link=engine.wisp.wisp_connections[transport.endpoint];link.connected=false;link.ws.close();};
 return{transport,engine,calls,sessions,sockets,changes,events,navigator,document,plans,disconnect};
}
export async function until(condition,ms=1200){const start=Date.now();while(!condition()){if(Date.now()-start>ms)throw new Error('Fixture condition timed out');await pause(2);}}

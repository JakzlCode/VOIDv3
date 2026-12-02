import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { build } from 'esbuild';
import { buildPageScrollingSource } from '../scripts/page-scrolling.mjs';

export const fixtureOrigin = 'https://void-ui-fixture.test';
export const site = 'https://fixture.example';
const main = `<!doctype html><title>Fixture main</title><style>body{margin:0;font:16px sans-serif}p,section{margin:12px} iframe{margin:10px;border:4px solid black;width:380px;height:180px;transform:scale(.85);transform-origin:top left}</style>
<section id="background">Page background</section><p><a id="target" href="/destination">A real link</a></p><p><img id="image" src="/pixel.svg" width="50" height="32" alt="A rendered image"></p>
<p id="selection">Selected fixture words</p><p><input id="editing" value="Keep my edit"></p><p id="site-menu">Site menu takes precedence</p><p id="stopped">Stop propagation</p>
<iframe id="nested" src="/nested"></iframe><iframe id="unsupported" src="data:text/html,${encodeURIComponent('<p id="native">No renderer bridge</p>')}"></iframe>
<script>window.addEventListener('contextmenu',event=>{if(event.target.id==='site-menu'){event.preventDefault();event.target.dataset.open='true';}if(event.target.id==='stopped')event.stopPropagation();});</script>`;
const nested = `<!doctype html><title>Fixture nested</title><style>body{margin:0} .space{height:20px} a{display:block;height:270px;padding-left:12px}</style><div class="space"></div><a id="nested-target" href="/nested-destination">Nested link</a><div class="space"></div><script>window.addEventListener('load',()=>window.scrollTo(0,100));</script>`;
const other = `<!doctype html><title>Fixture destination</title><p id="destination">Destination</p>`;
const pack = new Map([
  ['/',[main,'text/html;charset=utf-8']],['/nested',[nested,'text/html;charset=utf-8']],
  ['/pixel.svg',['<svg xmlns="http://www.w3.org/2000/svg" width="50" height="32"><rect fill="red" width="50" height="32"/></svg>','image/svg+xml']],
]);

export async function standaloneFixture(context, { pageScrolling = false, pendingPath = null } = {}) {
 const root=resolve('public');
 const pages=Object.fromEntries(pack);
 const pageScrollSource=pageScrolling?await buildPageScrollingSource(resolve('.')):'';
 if(pageScrolling)pages['/scrolling']=[`<!doctype html><title>Scrolling fixture</title><style>
  .example{height:130px;width:330px;border:1px solid black;border-radius:18px;overflow:auto;margin:15px}
  .example>p{height:540px;margin:0}.hidden-scrollbar::-webkit-scrollbar{display:none}
 </style><div id="eligible" class="example"><p>Scrollable website panel</p></div>
 <div id="optout" class="example hidden-scrollbar"><p>Intentional native scrollbar opt-out</p></div>`,'text/html'];
 const transport=`export class Transport {
  constructor(jar,changed,{relayConfig}={}){this.config=relayConfig;this.endpoint='wss://fixture.example/';this.queue=[];this.active=0;this.completed=0;}
  async initialize(){}
  async ensure(){}
  diagnostics(){return {state:'CONNECTED',config:this.config,relays:[]};}
  async configure(config){this.config=config;}
  configureScheduling(value){this.scheduling=value;}
  async fetch(url){
   const path=new URL(url).pathname; (window.fixtureRequests??=[]).push(path);
   if(path===${JSON.stringify(pendingPath)})return new Promise(()=>{});
   const [html,type]=${JSON.stringify(pages)}[path]||[${JSON.stringify(other)},'text/html;charset=utf-8'];
   return {url,status:200,headers:[['content-type',type]],bytes:new TextEncoder().encode(html).buffer,timings:{}};
  }
 }`;
 const bundle=(await build({entryPoints:['public/app.js'],bundle:true,format:'esm',minify:true,write:false,plugins:[{name:'ui-test-fixture',setup(plugin){
  plugin.onResolve({filter:/^void:page-scrolling$/},()=>({path:'scrolling',namespace:'fixture'}));
  plugin.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export default '+JSON.stringify(pageScrollSource)+';'}));
  plugin.onResolve({filter:/^\.\/proxy\.js$/},args=>args.importer===resolve(root,'app.js')?{path:resolve('standalone/proxy.js')}:null);
  plugin.onLoad({filter:/standalone\/proxy\.js$/},async args=>({loader:'js',contents:(await readFile(args.path,'utf8')).replace('return new StandaloneProxy(element,options);','return globalThis.fixtureProxy = new StandaloneProxy(element,options);')}));
  plugin.onLoad({filter:/standalone\/transport\.js$/},()=>({loader:'js',contents:transport}));
 }}]})).outputFiles[0].text;
 const types={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',png:'image/png',ico:'image/x-icon',woff2:'font/woff2'};
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==fixtureOrigin)return route.abort();
  if(url.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:bundle});
  if(url.pathname==='/leave')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Left VOID III</title>'});
  const path=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!path.startsWith(root+sep))return route.abort();
  try{return route.fulfill({contentType:types[path.split('.').at(-1)]||'application/octet-stream',body:await readFile(path)});}
  catch{return route.fulfill({status:404,body:''});}
 });
}

export function website(page) { return page.frameLocator('#engine').frameLocator('iframe:not([hidden])'); }
export async function openWebsite(page, path = '/') {
 await page.locator('#address').fill(site+path);
 await page.locator('#address').press('Enter');
 await website(page).locator(path==='/'?'#background':'#destination').waitFor();
}

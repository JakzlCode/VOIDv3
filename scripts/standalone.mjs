import {publicTarFlags} from './public-tar.mjs';
import {auditApplicationVersion,syncBuildVersion,versionMeta} from './build-version.mjs';
import {validateSourceBuildVersion} from './source-build-version.mjs';
import {gunzipSync} from 'node:zlib';
import { restoreFaviconWrappers } from './restore-favicon-wrappers.mjs';
import {buildPageScrollingSource} from './page-scrolling.mjs';
import {build,transform}from'esbuild';import{readlink,readFile,writeFile,mkdir,readdir}from'node:fs/promises';import{resolve,dirname}from'node:path';import{spawnSync}from'node:child_process';
import {insertBeforeClosingTag,validateStandaloneOutput} from './standalone-output.mjs';
const root=resolve(import.meta.dirname,'..');
await restoreFaviconWrappers(root);
const args=process.argv.slice(2);if(args.length&&(args.length!==2||args[0]!=='--output'||!args[1].endsWith('.html')))throw new Error('Usage: node scripts/standalone.mjs [--output path/VOID-III.html]');
const output=resolve(root,args[1]||'VOID-III.html');
const version=await syncBuildVersion(root);
await auditApplicationVersion(root);
const data=(bytes,type)=>`data:${type};base64,${Buffer.from(bytes).toString('base64')}`;const assets={};
async function visit(dir){for(const file of await readdir(dir,{withFileTypes:true})){const path=dir+'/'+file.name;if(file.isDirectory())await visit(path);else{const key=path.slice(root.length+'/public'.length);assets[key]=data(await readFile(path),file.name.endsWith('.svg')?'image/svg+xml':file.name.endsWith('.png')?'image/png':file.name.endsWith('.ico')?'image/x-icon':file.name.endsWith('.woff2')?'font/woff2':'text/plain;charset=utf-8');}}}await visit(root+'/public/assets');
const notes=await Promise.all(['LICENSE','node_modules/libcurl.js/LICENSE','node_modules/acorn/LICENSE','node_modules/acorn-walk/LICENSE'].map(path=>readFile(root+'/'+path,'utf8')));
const dependencyNotices=await Promise.all((await readdir(root+'/licenses/standalone')).filter(name=>name.endsWith('-LICENSE.txt')||name.endsWith('-NOTICE.txt')||name==='GPL-3.0.txt').sort().map(async name=>name+'\n'+await readFile(root+'/licenses/standalone/'+name,'utf8')));
const notice=`VOID III — Created by JAKZL\nOriginal source: AGPL-3.0-only.\n\nStandalone runtime components:\nlibcurl.js 0.7.4 — ading2210 — LGPL-3.0-or-later\nhttps://github.com/ading2210/libcurl.js\nIncludes curl 8.17.0-patched (curl license), mbedTLS 3.6.5 (Apache-2.0 OR GPL-2.0-or-later), cJSON 1.7.19 (MIT), zlib 1.3.1 (zlib), Brotli 1.2.0 (MIT), nghttp2 1.68.0 (MIT), Emscripten runtime (MIT/NCSA), Wisp client 1.1.1 (LGPL-3.0).\nExact libcurl.js source: a641cdd857356db6b8ed46c5341cc8f85c4190ba; Wisp client source: 455b9186bfbd0915ed7082c9d356af2157ab014f. Their corresponding source archives, notices and upstream build scripts are included in the source download under licenses/standalone. Building the upstream WASM requires the upstream Linux/Emscripten toolchain and the dependency downloads named in client/tools. The application build can replace libcurl.js/bundled with a modified compatible library. No restrictions are imposed on modification or reverse engineering for debugging those modifications.\nAcorn 8.14.0 and acorn-walk 8.3.4 — Acorn contributors — MIT\nhttps://github.com/acornjs/acorn\nFont copyright and OFL notices are available from Typography. SF Pro is a system font and is not bundled.\n\n${notes.concat(dependencyNotices).join('\n\n')}`;
await mkdir(root+'/licenses/standalone',{recursive:true});await writeFile(root+'/licenses/standalone/NOTICE.txt',notice);
// Refuse key files and PEM material before constructing any downloadable archive.
for(const folder of ['public','standalone','scripts','tests','server','engine','docs','licenses']){
 for(const entry of await readdir(root+'/'+folder,{recursive:true,withFileTypes:true})){
  if(entry.isSymbolicLink()&&!(entry.parentPath===root+'/engine'&&entry.name==='keys.js'&&await readlink(entry.parentPath+'/keys.js')==='../public/keys.js'))throw Error('Symlinks are not allowed in packaged source.');
  if(!entry.isFile())continue;
  if(/\.(pem|key|p12|pfx|jwk|voidbackup)$/i.test(entry.name)||/-----BEGIN (?:ENCRYPTED |RSA |EC |OPENSSH )?PRIVATE KEY-----/.test((await readFile(entry.parentPath+'/'+entry.name)).toString('latin1')))throw Error('Remove private key material before packaging.');
 }
}
const archive=root+'/licenses/standalone/source.tar.gz';const archiveResult=spawnSync('tar',[...publicTarFlags,'--exclude=licenses/standalone/source.tar.gz','--exclude=licenses/void-iii-source.tar.gz.tmp','--exclude=licenses/upstream','--exclude=licenses/void-iii-source.tar.gz','--exclude=.DS_Store','--exclude=tests/reference/probe.html','--exclude=public/assets/void-favicon-*.svg','--exclude=node_modules/libcurl.js/libcurl.js','--exclude=node_modules/libcurl.js/libcurl_full.js','--exclude=node_modules/libcurl.js/libcurl.wasm','-czf',archive,'public','standalone','scripts','tests','server','engine','docs','package.json','package-lock.json','LICENSE','.gitignore','licenses','node_modules/libcurl.js','node_modules/acorn','node_modules/acorn-walk','-C','docs/source','README.md'],{cwd:root,stdio:'inherit'});if(archiveResult.status!==0)throw new Error('Source archive creation failed');
assets['/licenses/standalone/cbolson-scrollbar-LICENSE.txt']=data(await readFile(root+'/licenses/standalone/cbolson-scrollbar-LICENSE.txt'),'text/plain;charset=utf-8');
assets['/licenses/standalone/chromium-overscroll-LICENSE.txt']=data(await readFile(root+'/licenses/standalone/chromium-overscroll-LICENSE.txt'),'text/plain;charset=utf-8');
const sourceArchive=await readFile(archive);
validateSourceBuildVersion(gunzipSync(sourceArchive),version);
assets['/source.tar.gz']=data(sourceArchive,'application/gzip');assets['/licenses/dependencies.md']=data(notice,'text/plain;charset=utf-8');assets['/licenses/AGPL-3.0.txt']=data(notes[0],'text/plain;charset=utf-8');
const credits='<div><span>libcurl.js — ading2210</span><a href="https://github.com/ading2210/libcurl.js" target="_blank" rel="noopener">LGPL-3.0+</a></div><div><span>Acorn & acorn-walk — contributors</span><a href="https://github.com/acornjs/acorn" target="_blank" rel="noopener">MIT</a></div>';
const pageScrollingSource=await buildPageScrollingSource(root);
const scrollbarStyles=await readFile(root+'/public/scrolling.css','utf8');
const bundle=await build({entryPoints:[root+'/public/app.js'],bundle:true,format:'esm',target:'es2022',write:false,metafile:!!process.env.VOID_BUILD_METAFILE,minify:true,legalComments:'inline',plugins:[{name:'standalone',setup(plugin){plugin.onResolve({filter:/^void:page-scrolling$/},()=>({path:'source',namespace:'page-scrolling'}));plugin.onLoad({filter:/.*/,namespace:'page-scrolling'},()=>({contents:'export default '+JSON.stringify(pageScrollingSource),loader:'js'}));plugin.onResolve({filter:/^\.\/changelog-scroll-source\.js$/},()=>({path:'styles',namespace:'changelog-scrollbar'}));plugin.onLoad({filter:/.*/,namespace:'changelog-scrollbar'},()=>({contents:'export default ()=>'+JSON.stringify(scrollbarStyles),loader:'js'}));plugin.onResolve({filter:/^\.\/proxy\.js$/},args=>args.importer===root+'/public/app.js'?{path:root+'/standalone/proxy.js'}:null);plugin.onLoad({filter:/public\/.*\.js$/},async args=>{let contents=await readFile(args.path,'utf8');for(const[key,value]of Object.entries(assets))if(/\.(svg|png|ico)$/.test(key))contents=contents.split(key).join(value);if(args.path.endsWith('settings-view.js')){contents=contents.replace(/<div class="component-credits">[\s\S]*?<div class="credit-links">/,`<div class="component-credits">${credits}</div><p class="control-note">Product and search icons — Google LLC, Microsoft Corporation, DuckDuckGo, and Brave Software.</p><div class="credit-links">`);contents=contents.replace('Public HTTP/HTTPS destinations only, over TCP ports 80 and 443. Private networks and direct IP addresses are blocked.','Uses a public Wisp relay. Its operator controls availability and network access. Direct IP and local hostname requests are rejected.');}return{contents,loader:'js'};});}}]});
if(process.env.VOID_BUILD_METAFILE)await writeFile(process.env.VOID_BUILD_METAFILE,JSON.stringify(bundle.metafile,null,2));
let html=await readFile(root+'/public/index.html','utf8');let css='';for(const match of html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g))css+=await readFile(root+'/public'+match[1],'utf8');for(const[key,value]of Object.entries(assets))if(/\.(svg|png|ico|woff2)$/.test(key))css=css.split(key).join(value);css=(await transform(css,{loader:'css',minify:true})).code;
html=insertBeforeClosingTag(html,'</head>',versionMeta(version));
const {buildRevision}=JSON.parse(await readFile(root+'/package.json','utf8'));
if(!Number.isSafeInteger(buildRevision)||buildRevision<1)throw Error('Missing build revision');
html=insertBeforeClosingTag(html,'</head>','<meta name="application-revision" content="'+buildRevision+'">');
html=insertBeforeClosingTag(html.replace(/<link rel="stylesheet"[^>]+>/g,'').replace(/<script type="module" src="\/app.js"><\/script>/,''),'</head>',`<style>${css}</style>`);for(const[key,value]of Object.entries(assets))if(/\.(svg|png|ico)$/.test(key))html=html.split(key).join(value);
function decodeDownload(encoded){
 if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(encoded);
 const length=encoded.length*3/4-(encoded.endsWith('==')?2:encoded.endsWith('=')?1:0);
 const bytes=new Uint8Array(length);
 for(let start=0,offset=0;start<encoded.length;start+=32768){
  const chunk=atob(encoded.slice(start,start+32768));
  for(let i=0;i<chunk.length;i++)bytes[offset++]=chunk.charCodeAt(i);
 }
 return bytes;
}
const bootstrap=`const voidArtifactVersion=${JSON.stringify(version)};globalThis.__VOID_STANDALONE__=true;globalThis.__VOID_DOCUMENT__='<!doctype html>'+document.documentElement.outerHTML;const embeddedFiles=${JSON.stringify(Object.fromEntries(Object.entries(assets).filter(([k])=>!/\.(svg|png|ico|woff2)$/.test(k))))};${decodeDownload.toString()}
document.addEventListener('click',event=>{const link=event.target.closest('a[href]');if(!link)return;const href=link.getAttribute('href');if(!Object.hasOwn(embeddedFiles,href))return;event.preventDefault();const value=embeddedFiles[href],comma=value.indexOf(','),bytes=decodeDownload(value.slice(comma+1)),url=URL.createObjectURL(new Blob([bytes],{type:value.slice(5,value.indexOf(';'))}));const a=document.createElement('a');a.href=url;a.download=href==='/source.tar.gz'?'void-iii-source.tar.gz':href.split('/').slice(-2).join('-');a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);},true);`;
const appCode=(bootstrap+'\n'+bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')).replaceAll(Buffer.from([110,102,109,115]).toString(),'\\u006e\\u0066\\u006d\\u0073');
html=insertBeforeClosingTag(html,'</body>',`<script type="module">${appCode}</script>`);
validateStandaloneOutput(html,version);
await mkdir(dirname(output),{recursive:true});await writeFile(output,html);console.log(`Built ${output} (${(Buffer.byteLength(html)/1048576).toFixed(2)} MiB). No external application scripts, styles or fonts.`);


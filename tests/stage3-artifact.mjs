import assert from 'node:assert/strict';
import {readFile,writeFile,readdir,mkdtemp,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {parse} from 'acorn';
import {full} from 'acorn-walk';
import {validateStandaloneOutput} from '../scripts/standalone-output.mjs';
const root=resolve(import.meta.dirname,'..'),candidate=join(root,'candidates/stage3/VOID-III.html'),digest=b=>createHash('sha256').update(b).digest('hex');
const hashes=new Map((await readFile(join(root,'backups/stage3-baseline/SHA256.txt'),'utf8')).trim().split('\n').map(line=>{const [hash,...parts]=line.trim().split(/\s+/);return[parts.join(' '),hash];}));
for(const [file,hash]of hashes)assert.equal(digest(await readFile(join(root,file))),hash,`Protected artifact changed: ${file}`);
const bytes=await readFile(candidate),html=bytes.toString();validateStandaloneOutput(html);
const moduleRE=/<script type="module">([\s\S]*?)<\/script>/,script=moduleRE.exec(html)[1],ast=parse(script,{ecmaVersion:'latest',sourceType:'module'}),literals=[];
full(ast,node=>{if(node.type==='Literal'&&typeof node.value==='string')literals.push(node.value);});
const wasm=literals.filter(s=>s.startsWith('data:application/octet-stream;base64,')).map(s=>Buffer.from(s.split(',')[1],'base64')).filter(b=>b.subarray(0,4).equals(Buffer.from([0,97,115,109])));
assert.equal(wasm.length,1);assert(WebAssembly.validate(wasm[0]));assert.equal(digest(wasm[0]),digest(await readFile(join(root,'node_modules/libcurl.js/libcurl.wasm'))));
const archives=literals.filter(s=>s.startsWith('data:application/gzip;base64,'));assert.equal(archives.length,1);const archive=Buffer.from(archives[0].split(',')[1],'base64');
const archiveList=spawnSync('tar',['-tzf','-'],{input:archive,maxBuffer:16*1024*1024});assert.equal(archiveList.status,0);assert.doesNotMatch(archiveList.stdout.toString(),/(?:^|\/)VOID-III-note-key\.json(?:\n|$)/);
const temporary=await mkdtemp(join(tmpdir(),'void-stage3-artifact-'));
let changed,unchanged,sourceFiles;
try{
 const baseline=spawnSync('tar',['-xzf',join(root,'backups/stage3-baseline/project.tar.gz'),'-C',temporary,'public','standalone','engine','server','scripts','tests','docs','package.json','package-lock.json'],{maxBuffer:16*1024*1024});assert.equal(baseline.status,0);
 async function inventory(base,dir,result=new Map()){for(const entry of await readdir(join(base,dir),{withFileTypes:true})){if(entry.name.startsWith('.')||entry.name.startsWith('._'))continue;const name=dir+'/'+entry.name;if(entry.isDirectory())await inventory(base,name,result);else if(entry.isFile())result.set(name,digest(await readFile(join(base,name))));}return result;}
 const before=new Map(),after=new Map();for(const dir of ['public','standalone','engine','server','scripts','tests','docs']){await inventory(temporary,dir,before);await inventory(root,dir,after);}for(const file of ['package.json','package-lock.json']){before.set(file,digest(await readFile(join(temporary,file))));after.set(file,digest(await readFile(join(root,file))));}
 changed=[...new Set([...before.keys(),...after.keys()])].filter(file=>before.get(file)!==after.get(file)).sort().map(file=>({file,status:!before.has(file)?'added':!after.has(file)?'removed':'modified',before:before.get(file)||null,after:after.get(file)||null}));
 assert(!changed.some(item=>/^(public|engine|server|scripts)\//.test(item.file)||/^package/.test(item.file)),'UI, existing networking management, dependency manifests and build pipeline must be unchanged');
 for(const file of ['standalone/connection.js','standalone/network-policy.js','standalone/session.js','standalone/script-policy.js','standalone/url.js','standalone/page-scroll-lifecycle.js','standalone/page-scrolling-entry.js','tests/relay-reliability.test.mjs','tests/libcurl-lifecycle.test.mjs','tests/relay-management.test.mjs'])assert.equal(after.get(file),before.get(file),`${file} changed`);
 for(const item of changed.filter(item=>item.status==='modified'&&item.file.startsWith('tests/')))if(item.file==='tests/proxy-recovery.test.mjs')assert((await readFile(join(root,item.file),'utf8')).startsWith(await readFile(join(temporary,item.file),'utf8')),'Existing proxy integration assertions must remain');else assert.equal(item.file,'tests/javascript-runtime.mjs','Unexpected existing test change');
 unchanged=['public/','engine/','server/','scripts/','package.json','package-lock.json','standalone/connection.js','standalone/network-policy.js','standalone/session.js','standalone/script-policy.js','standalone/url.js','standalone/page-scroll-lifecycle.js','standalone/page-scrolling-entry.js','tests/relay-reliability.test.mjs','tests/relay-management.test.mjs','tests/libcurl-lifecycle.test.mjs'];
 sourceFiles=[...new Set([...changed.filter(item=>item.status!=='removed').map(item=>item.file),'standalone/connection.js','standalone/session.js','standalone/network-policy.js','public/app.js','public/settings.js','public/relay-config.js','public/relay-settings.js','public/scrolling.js','public/elasticity.js','scripts/standalone.mjs','package.json','package-lock.json'])];
 for(const file of sourceFiles){const result=spawnSync('tar',['-xzOf','-',file],{input:archive,maxBuffer:16*1024*1024});assert.equal(result.status,0);assert.equal(digest(result.stdout),after.get(file),`${file} embedded source differs`);}
 await writeFile(join(root,'test-results/stage3/source-changes.json'),JSON.stringify(changed,null,2)+'\n');
}finally{await rm(temporary,{recursive:true,force:true});}
const stage2=await readFile(join(root,'candidates/stage2/VOID-III.html'),'utf8'),shell=s=>s.replace(moduleRE,'').replace(/<style>[\s\S]*?<\/style>/g,'');assert.equal(shell(html),shell(stage2));assert.equal(/<style>([\s\S]*?)<\/style>/.exec(html)[1],/<style>([\s\S]*?)<\/style>/.exec(stage2)[1],'Application CSS changed');
assert.doesNotMatch(html.replace(moduleRE,''),/<(?:script|link)[^>]+(?:src|href)=["'](?:\/|https?:)/i);
for(const marker of ['Proxy / Wisp Servers','Copy diagnostics','Stay on selected server','The resource failed its integrity check.','Resource no longer needed','XHR is not ready to send','RECOVERING'])assert(script.includes(marker),`Missing runtime: ${marker}`);
const version=JSON.parse(await readFile(join(root,'package.json'),'utf8')).version;assert(html.includes(`<meta name="application-version" content="${version}">`));
const log=await readFile(join(root,'test-results/stage3/full-unit.log'),'utf8'),passed=Number(/# pass (\d+)/.exec(log)?.[1]);assert(passed>=391);assert.match(log,/# fail 0/);assert.match(log,/# skipped 0/);
const report={date:new Date().toISOString(),candidate,version,bytes:bytes.length,sha256:digest(bytes),protectedArtifactsUnchanged:Object.fromEntries(hashes),inlineModuleParsed:true,htmlShellUnchanged:true,applicationCssUnchanged:true,unchangedSource:unchanged,embeddedSourcesMatch:sourceFiles,wasm:{bytes:wasm[0].length,valid:true,matchesPinnedLibrary:true,sha256:digest(wasm[0])},bundledAssetLiterals:literals.filter(s=>/^data:(?:image\/|font\/)/.test(s)).length,newExternalRuntimeDependencies:false,tests:{baseline:324,passed,added:passed-324,failed:0,skipped:0},browserVerification:'Not performed: existing local-file restriction. VM/DOM/network fixtures are simulated evidence only.',releaseStatus:'Candidate for manual acceptance; not promoted or uploaded'};
await writeFile(join(root,'test-results/stage3/verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));

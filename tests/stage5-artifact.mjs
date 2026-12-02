import assert from 'node:assert/strict';
import {readFile,writeFile,readdir,mkdtemp,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {parse} from 'acorn';
import {full} from 'acorn-walk';
import {validateStandaloneOutput} from '../scripts/standalone-output.mjs';
const root=resolve(import.meta.dirname,'..'),candidate=join(root,'candidates/stage5/VOID-III.html'),digest=b=>createHash('sha256').update(b).digest('hex');
const hashes=new Map((await readFile(join(root,'backups/stage5-baseline/SHA256.txt'),'utf8')).trim().split('\n').map(line=>{const [hash,...parts]=line.trim().split(/\s+/);return[parts.join(' '),hash];}));
for(const [file,hash]of hashes)assert.equal(digest(await readFile(join(root,file))),hash,`Protected artifact changed: ${file}`);
const bytes=await readFile(candidate),html=bytes.toString();validateStandaloneOutput(html);
const moduleRE=/<script type="module">([\s\S]*?)<\/script>/,script=moduleRE.exec(html)[1],ast=parse(script,{ecmaVersion:'latest',sourceType:'module'}),literals=[];
full(ast,node=>{if(node.type==='Literal'&&typeof node.value==='string')literals.push(node.value);});
const wasm=literals.filter(s=>s.startsWith('data:application/octet-stream;base64,')).map(s=>Buffer.from(s.split(',')[1],'base64')).filter(b=>b.subarray(0,4).equals(Buffer.from([0,97,115,109])));
assert.equal(wasm.length,1);assert(WebAssembly.validate(wasm[0]));assert.equal(digest(wasm[0]),digest(await readFile(join(root,'node_modules/libcurl.js/libcurl.wasm'))));
const archives=literals.filter(s=>s.startsWith('data:application/gzip;base64,'));assert.equal(archives.length,1);const archive=Buffer.from(archives[0].split(',')[1],'base64');
const archiveList=spawnSync('tar',['-tzf','-'],{input:archive,maxBuffer:16*1024*1024});assert.equal(archiveList.status,0);assert.doesNotMatch(archiveList.stdout.toString(),/(?:^|\/)VOID-III-note-key\.json(?:\n|$)/);
const temporary=await mkdtemp(join(tmpdir(),'void-stage5-artifact-'));
let changed,sourceFiles,oldTests=0;
try{
 const extracted=spawnSync('tar',['-xzf',join(root,'backups/stage5-baseline/project.tar.gz'),'-C',temporary,'public','standalone','engine','server','scripts','tests','docs','package.json','package-lock.json'],{maxBuffer:16*1024*1024});assert.equal(extracted.status,0);
 async function inventory(base,dir,result=new Map()){for(const entry of await readdir(join(base,dir),{withFileTypes:true})){if(entry.name.startsWith('.')||entry.name.startsWith('._'))continue;const name=dir+'/'+entry.name;if(entry.isDirectory())await inventory(base,name,result);else if(entry.isFile())result.set(name,digest(await readFile(join(base,name))));}return result;}
 const before=new Map(),after=new Map();for(const dir of ['public','standalone','engine','server','scripts','tests','docs']){await inventory(temporary,dir,before);await inventory(root,dir,after);}for(const file of ['package.json','package-lock.json']){before.set(file,digest(await readFile(join(temporary,file))));after.set(file,digest(await readFile(join(root,file))));}
 changed=[...new Set([...before.keys(),...after.keys()])].filter(file=>before.get(file)!==after.get(file)).sort().map(file=>({file,status:!before.has(file)?'added':!after.has(file)?'removed':'modified',before:before.get(file)||null,after:after.get(file)||null}));
 assert(!changed.some(item=>/^(engine|server)\//.test(item.file)||/^package/.test(item.file)),'Existing engine/backend and manifests must be unchanged');
 const updatedAssertions=new Set(['tests/custom-search.test.mjs','tests/logo-customization.test.mjs','tests/search-icons.test.mjs','tests/search-management.test.mjs','tests/settings.test.mjs','tests/settings-stars.mjs']);
 for(const [file,hash]of before)if((file.startsWith('tests/')&&!updatedAssertions.has(file))||file.startsWith('scripts/')){assert.equal(after.get(file),hash,`Existing test/build script changed: ${file}`);if(file.startsWith('tests/'))oldTests++;}
 for(const file of updatedAssertions){const text=await readFile(join(root,file),'utf8'),prior=await readFile(join(temporary,file),'utf8');assert.equal((text.match(/test\(/g)||[]).length,(prior.match(/test\(/g)||[]).length);assert(!/test\.(skip|todo)/.test(text));}
 for(const file of ['standalone/connection.js','standalone/network-policy.js','standalone/session.js','standalone/cors-policy.js','standalone/cookie-policy.js','standalone/resource-cache.js','standalone/transport.js','standalone/fetch.js','standalone/public-suffix-rules.js','standalone/script-policy.js','standalone/url.js','standalone/page-scroll-lifecycle.js','standalone/page-scrolling-entry.js','standalone/javascript.js','standalone/xhr.js','standalone/resource-syntax.js','standalone/resource-policy.js'])assert.equal(after.get(file),before.get(file),`${file} changed`);
 sourceFiles=[...new Set([...changed.filter(item=>item.status!=='removed').map(item=>item.file),'standalone/connection.js','standalone/network-policy.js','public/app.js','public/settings.js','public/relay-config.js','public/relay-settings.js','public/scrolling.js','public/elasticity.js','scripts/standalone.mjs','package.json','package-lock.json','licenses/standalone/public-suffix-list.dat','licenses/standalone/public-suffix-list-LICENSE.txt','licenses/standalone/public-suffix-list-NOTICE.txt'])];
 for(const file of sourceFiles){const result=spawnSync('tar',['-xzOf','-',file],{input:archive,maxBuffer:16*1024*1024});assert.equal(result.status,0);assert.equal(digest(result.stdout),digest(await readFile(join(root,file))),`${file} embedded source differs`);}
 await writeFile(join(root,'test-results/stage5/source-changes.json'),JSON.stringify(changed,null,2)+'\n');
}finally{await rm(temporary,{recursive:true,force:true});}
const prior=await readFile(join(root,'candidates/stage4/VOID-III.html'),'utf8');
 const shell=s=>s.replace(moduleRE,'').replace(/<style>[\s\S]*?<\/style>/g,'');
 const normalizeShell=s=>shell(s).replace(/<div class="address-tools">[\s\S]*?<\/form>/,'</form>').replace(/<button[^>]+id="(?:fullscreen-tab|exit-fullscreen|bookmark-current|quick-settings-button)"[^>]*>[\s\S]*?<\/button>/g,'').replace('allow="encrypted-media *; fullscreen *" allowfullscreen','allow="encrypted-media *"').replace('id="browser-sidebar" ','').replace('id="home-button" aria-label="Home"','id="home-button"').replace('id="settings-button" aria-label="Settings"','id="settings-button"');assert.equal(normalizeShell(html),normalizeShell(prior),'Unexpected shell modification beyond the approved address/fullscreen controls');
 const addressForm=shell(html).match(/<form id="address-form"[\s\S]*?<\/form>/)[0];
 for(const id of ['fullscreen-tab','quick-settings-button','logs-button','bookmark-current','address-tools-toggle']){assert.equal((shell(html).match(new RegExp('id="'+id+'"','g'))||[]).length,1);assert(addressForm.includes('id="'+id+'"'));}
 assert.equal((shell(html).match(/id="exit-fullscreen"/g)||[]).length,1);assert.equal((shell(html).match(/id="browser-sidebar"/g)||[]).length,1);

assert.doesNotMatch(html.replace(moduleRE,''),/<(?:script|link)[^>]+(?:src|href)=["'](?:\/|https?:)/i);
for(const marker of ['Proxy / Wisp Servers','Copy diagnostics','Stay on selected server','The resource failed its integrity check.','Resource no longer needed','XHR is not ready to send','RECOVERING','Invalid page request.','Too many queued page requests.','Cross-origin embedded documents are unavailable','Public Suffix List contributors','audio-state','Fullscreen Tab','Logs','-Based Shortcuts'])assert(script.includes(marker),`Missing runtime: ${marker}`);
const version=JSON.parse(await readFile(join(root,'package.json'),'utf8')).version;assert(html.includes(`<meta name="application-version" content="${version}">`));
const log=await readFile(join(root,'test-results/stage5/full-unit.log'),'utf8'),passed=Number(/# pass (\d+)/.exec(log)?.[1]);assert(passed>=491);assert.match(log,/# fail 0/);assert.match(log,/# skipped 0/);
const report={clientDate:'2026-11-06',candidate,version,bytes:bytes.length,sha256:digest(bytes),protectedArtifactsUnchanged:Object.fromEntries(hashes),inlineModuleParsed:true,htmlShellChangesLimitedToApprovedControls:true,applicationCssUpdated:true,existingTestFilesUnchanged:oldTests,embeddedSourcesMatch:sourceFiles,wasm:{bytes:wasm[0].length,valid:true,matchesPinnedLibrary:true,sha256:digest(wasm[0])},bundledAssetLiterals:literals.filter(s=>/^data:(?:image\/|font\/)/.test(s)).length,newExternalRuntimeDependencies:false,tests:{baseline:450,passed,added:passed-450,failed:0,skipped:0},browserVerification:'Not performed: existing local-file restriction; Node/VM/DOM/network fixtures only.',releaseStatus:'Ready for manual acceptance; not promoted or uploaded'};
await writeFile(join(root,'test-results/stage5/verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({...report,embeddedSourcesMatch:sourceFiles.length},null,2));

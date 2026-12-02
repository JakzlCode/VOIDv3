import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {parse} from 'acorn';
import {full} from 'acorn-walk';
import {validateStandaloneOutput} from '../scripts/standalone-output.mjs';
const root=resolve(import.meta.dirname,'..'),candidate=resolve(root,'candidates/stage2/VOID-III.html');
const digest=b=>createHash('sha256').update(b).digest('hex');
const baseline=new Map((await readFile(resolve(root,'backups/stage2-baseline/SHA256.txt'),'utf8')).trim().split('\n').map(line=>{const [hash,...parts]=line.trim().split(/\s+/);return[parts.join(' '),hash];}));
for(const file of ['VOID-III.html','candidates/stage1/VOID-III.html','backups/stage2-baseline/project.tar.gz'])assert.equal(digest(await readFile(resolve(root,file))),baseline.get(file),`${file} changed`);
const bytes=await readFile(candidate),html=bytes.toString();validateStandaloneOutput(html);
const moduleRE=/<script type="module">([\s\S]*?)<\/script>/,script=moduleRE.exec(html)[1],ast=parse(script,{ecmaVersion:'latest',sourceType:'module'}),literals=[];
full(ast,node=>{if(node.type==='Literal'&&typeof node.value==='string')literals.push(node.value);});
const wasm=literals.filter(s=>s.startsWith('data:application/octet-stream;base64,')).map(s=>Buffer.from(s.split(',')[1],'base64')).filter(b=>b.subarray(0,4).equals(Buffer.from([0,97,115,109])));
assert.equal(wasm.length,1);assert.equal(WebAssembly.validate(wasm[0]),true);assert.equal(digest(wasm[0]),digest(await readFile(resolve(root,'node_modules/libcurl.js/libcurl.wasm'))));
const archives=literals.filter(s=>s.startsWith('data:application/gzip;base64,'));assert.equal(archives.length,1);const archive=Buffer.from(archives[0].split(',')[1],'base64');
const sourceFiles=['standalone/connection.js','standalone/network-policy.js','standalone/transport.js','standalone/proxy.js','standalone/renderer.js','standalone/session.js','standalone/page-runtime.js','standalone/javascript.js','public/app.js','public/settings.js','public/settings-view.js','public/settings.css','public/setting-definitions.js','public/relay-config.js','public/relay-diagnostics.js','public/relay-settings.js','scripts/standalone.mjs','tests/relay-reliability.test.mjs','tests/proxy-recovery.test.mjs','tests/libcurl-lifecycle.test.mjs','tests/relay-management.test.mjs','tests/stage2-artifact.mjs','docs/stage2-wisp-management.md'];
for(const file of sourceFiles){const r=spawnSync('tar',['-xzOf','-',file],{input:archive,maxBuffer:16*1024*1024});assert.equal(r.status,0);assert.equal(digest(r.stdout),digest(await readFile(resolve(root,file))),`${file} embedded source must match`);}
const unchanged=['standalone/transport.js','standalone/network-policy.js','standalone/renderer.js','standalone/session.js','standalone/page-runtime.js','standalone/javascript.js','public/index.html','public/scrolling.js','public/elasticity.js','public/page-scrolling.js','public/bookmarks.js','public/tab-identity.js','public/appearance.js','public/search.js','scripts/standalone.mjs','package.json','package-lock.json','tests/relay-reliability.test.mjs','tests/libcurl-lifecycle.test.mjs'];
for(const file of unchanged){const before=spawnSync('tar',['-xzOf',resolve(root,'backups/stage2-baseline/project.tar.gz'),file],{maxBuffer:16*1024*1024});assert.equal(before.status,0);assert.equal(digest(before.stdout),digest(await readFile(resolve(root,file))),`${file} should be unchanged`);}
const beforeCss=spawnSync('tar',['-xzOf',resolve(root,'backups/stage2-baseline/project.tar.gz'),'public/settings.css'],{maxBuffer:16*1024*1024});assert.ok((await readFile(resolve(root,'public/settings.css'),'utf8')).startsWith(beforeCss.stdout.toString()),'Existing settings CSS must be preserved');
const stage1=(await readFile(resolve(root,'candidates/stage1/VOID-III.html'))).toString(),shell=s=>s.replace(moduleRE,'').replace(/<style>[\s\S]*?<\/style>/g,'');assert.equal(shell(html),shell(stage1),'HTML shell/branding unchanged');
for(const marker of ['Proxy / Wisp Servers','Copy diagnostics','Stay on selected server','Automatically fall back','Relay testing cancelled.','RECOVERING','The HTTP session has been retired.'])assert.ok(script.includes(marker),`Missing runtime: ${marker}`);
assert.doesNotMatch(html.replace(moduleRE,''),/<(?:script|link)[^>]+(?:src|href)=["'](?:\/|https?:)/i);
const report={date:new Date().toISOString(),candidate,bytes:bytes.length,sha256:digest(bytes),originalReleaseUnchanged:true,stage1CandidateUnchanged:true,baselineSnapshotUnchanged:true,inlineModuleParsed:true,htmlShellUnchanged:true,existingSettingsCssPreserved:true,wasm:{bytes:wasm[0].length,valid:true,matchesPinnedLibrary:true,sha256:digest(wasm[0])},bundledAssetLiterals:literals.filter(s=>/^data:(?:image\/|font\/)/.test(s)).length,embeddedSourcesMatch:sourceFiles,unchangedCoreFiles:unchanged,newExternalFrontendDependencies:false,browserValidation:'Not performed: existing local-file browser restriction; no workaround used.',releaseAccepted:false};
await writeFile(resolve(root,'test-results/stage2/verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));

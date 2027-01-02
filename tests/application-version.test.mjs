import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {auditApplicationVersion,readBuildVersion,syncBuildVersion,versionMeta,versionModule} from '../scripts/build-version.mjs';
import {validateStandaloneOutput} from '../scripts/standalone-output.mjs';
import {updateLatestCandidate} from '../scripts/latest-candidate.mjs';
import {VERSION} from '../public/version.js';
import {migrateSettings} from '../public/settings.js';
import {sharedPreferences} from '../public/appearance-sync.js';
import {copyableRelayDiagnostics} from '../public/relay-diagnostics.js';
import {changelogHistory,changelogVersionLabel} from '../public/changelog-history.js';

test('application metadata and exports use the package version, independently of settings and history',async()=>{
 assert.equal(VERSION,(await readBuildVersion(process.cwd())).split('-')[0]);
 await auditApplicationVersion(process.cwd());
 const settings=migrateSettings({applicationVersion:'0.0.0',version:999,appearance:{applicationVersion:'0.0.0'}});
 assert(!Object.hasOwn(settings,'applicationVersion'));
 assert(!Object.keys(sharedPreferences(settings)).some(key=>/version/i.test(key)));
 assert.equal(JSON.parse(copyableRelayDiagnostics({applicationVersion:'0.0.0'})).applicationVersion,VERSION);
 assert(changelogHistory.some(entry=>entry.version==='1.4.2'));
 assert(changelogHistory.some(entry=>entry.version==='1.4.3'));
 assert.equal(changelogVersionLabel(1),'v1.0.0');
});

test('future package version changes regenerate the module and lock metadata',async t=>{
 const root=await mkdtemp(join(tmpdir(),'void-version-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'public'));
 const pkg=join(root,'package.json'),lock=join(root,'package-lock.json'),module=join(root,'public','version.js');
 await writeFile(lock,JSON.stringify({version:'1.0.0',packages:{'':{version:'1.0.0'},'node_modules/site':{version:'7.6.5'}}}));
 for(const version of ['1.4.4','1.5.0']){
  await writeFile(pkg,JSON.stringify({version}));
  assert.equal(await syncBuildVersion(root),version);
  assert.equal(await readFile(module,'utf8'),versionModule(version));
  const data=JSON.parse(await readFile(lock,'utf8'));
  assert.equal(data.version,version);assert.equal(data.packages[''].version,version);assert.equal(data.packages['node_modules/site'].version,'7.6.5');
 }
});

test('packaging rejects a stale, duplicated or missing version stamp',()=>{
 const html=(version,stamp)=>'<head>'+version+'</head><body><script type="module">const voidArtifactVersion='+JSON.stringify(stamp)+';</script></body>';
 const meta=versionMeta('1.4.4');
 validateStandaloneOutput(html(meta,'1.4.4'),'1.4.4');
 for(const bad of [html(meta,'1.4.3'),html(versionMeta('1.4.3'),'1.4.4'),html(meta+"<meta content='1.4.2' name='application-version'>",'1.4.4'),html('','1.4.4'),html(meta,'1.4.4').replace('const ','let ')]){
  assert.throws(()=>validateStandaloneOutput(bad,'1.4.4'),/does not match/);
 }
});

test('latest is published atomically from the exact verified candidate bytes',async t=>{
 const root=await mkdtemp(join(tmpdir(),'void-latest-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const latest=join(root,'latest.html'),candidate=join(root,'candidate.html'),version='1.5.0';
 const html=`<head>${versionMeta(version)}</head><script type="module">const voidArtifactVersion="${version}";</script>`;
 const sha256=createHash('sha256').update(html).digest('hex');
 await writeFile(latest,'original');await writeFile(candidate,html);
 await assert.rejects(updateLatestCandidate(root,candidate,{version:'1.4.4',sha256}),/metadata does not match/);
 await assert.rejects(updateLatestCandidate(root,candidate,{version,sha256:'incorrect'}),/validated SHA-256/);
 assert.equal(await readFile(latest,'utf8'),'original');
 assert.equal(await updateLatestCandidate(root,candidate,{version,sha256}),latest);
 assert.deepEqual(await readFile(latest),await readFile(candidate));
});

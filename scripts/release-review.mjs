import {checkAppSite} from './site-gate.mjs';
// An offline gate. None of these operations accept signing credentials.
import {readFile,realpath} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {origins,releasePath,validateRelease,compare,verifyArtifact,verifyManifest} from '../public/update-protocol.js';
import {releaseKeys} from '../public/update-trust.js';
import {validateStandaloneOutput} from './standalone-output.mjs';
import {validateSourceBuildVersion} from './source-build-version.mjs';
const root=resolve(import.meta.dirname,'..');
const load=async f=>JSON.parse(await readFile(f,'utf8'));
const hash=data=>createHash('sha256').update(data).digest('hex');
const guard=(v,why)=>{if(!v)throw Error(why)};
export function scan(data){
 const text=data.toString('latin1');
 guard(!/-----BEGIN (?:ENCRYPTED |EC |RSA |OPENSSH )?PRIVATE KEY-----|(?:github_pat_|gh[pousr]_|sk-live-)[a-zA-Z0-9_-]{18,}|(?:^|[^\w])AKIA[A-Z0-9]{16}\b|\/Users\/(?!hidden\/|Test%20Person\/)[a-z0-9._-]+\/|\/private\/var\/folders\/|\.codex\/attachments|(?:api_key|client_secret|access_token)["']?\s*[:=]\s*["'][A-Za-z0-9_+./-]{18,}/.test(text),'Sensitive material requires review');
}
export async function inspect(file){
 const pkg=await load(join(root,'package.json')),version=pkg.version,sequence=pkg.buildRevision;
 const data=await readFile(file);
 validateStandaloneOutput(data.toString('utf8'),version);
 const proof=await load(join(root,'test-results','v'+version,dirname(await realpath(file)).split('/').at(-1)+'-integrity.json'));
 const tar=gunzipSync(await readFile(join(root,'licenses/standalone/source.tar.gz')));
 guard(proof.sha256===hash(data)&&proof.bytes===data.length&&proof.applicationVersion===version&&proof.sourceTarSHA256===hash(tar)&&proof.downloadEntries===13&&proof.blankDocumentRoundTrip,'Missing or mismatched packaging evidence');
 validateSourceBuildVersion(tar,version);
 const files=spawnSync('tar',['-tf','-'],{input:tar});
 guard(files.status===0&&!/(^|\/)(?:\.git|\.env|\.ssh|backups|\.codex|VOID-III-note-key\.json|[^/\n]+\.(?:key|pem|p12|log))(?:$|\/)/mi.test(files.stdout.toString()),'Private path in archive');
 scan(data);scan(tar);
 guard(data.includes('name="application-revision" content="'+sequence+'"'),'Missing revision');
 const pins=Object.values(releaseKeys);
 guard(pins.length===1&&data.includes(pins[0])&&hash(Buffer.from(pins[0],'base64url'))==='eb603ae65da2f46977ec48e1cc8ac33c0191f236c7c9282dbf84190febfecc44','Unexpected signing identity');
 return {version,sequence,size:data.length,sha256:hash(data),sourceTarSHA256:hash(tar)};
}
export async function review(file,approval,site){
 const info=await inspect(file),a=await load(approval);
 const {version,sequence,size,sha256}=info;
 guard(!version.includes('-')&&sequence>5&&size<7000000,'Expected a stable release after RC.5');
 for(const k in info)guard(info[k]===a[k],'Release approval mismatch');
 guard(a.approved===true&&a.channel==='stable'&&a.auditComplete===true,'Explicit approval required');
 const {changes,history,published}=a;
 const url=origins[0]+releasePath(version,sequence);
 const r=validateRelease({schema:2,app:'void-iii',channel:'stable',minUpdater:2,version,sequence,size,sha256,published,url,changes,history});
 await verifyArtifact(await readFile(file),r,'0.0.0');
 // The previous signed envelope binds the complete published timeline.
 if(a.previous){
  const prev=await verifyManifest(await readFile(resolve(dirname(approval),a.previous),'utf8'),releaseKeys);
  guard(prev.sequence<sequence&&compare(prev.version,version)<=0&&prev.published<=published,'Release order invalid');
  assert.deepEqual(history,[{version:prev.version,sequence:prev.sequence,changes:prev.changes},...prev.history]);
 }else guard(version==='1.5.0'&&history.length===0&&a.firstRelease===true,'Previous signed release required');
 const siteInfo=await load(join(site,'release-info.json'));
 assert.deepEqual(siteInfo,{version,sequence,size,sha256,published,url,changes});
 await checkAppSite(site,r,scan);
 const changelog=(await import('../public/changelog-history.js')).changelogHistory;
 guard(changelog[0].version===version&&changelog[0].date===published.slice(0,10),'Release entry missing');
 assert.deepEqual(changelog[0].changes,changes);
 scan(Buffer.from(JSON.stringify(r)));
 return r;
}
if(process.argv[1]===import.meta.filename){
 const [action,file,...rest]=process.argv.slice(2);
 if(action==='inspect')console.log(await inspect(file));
 else if(action==='review'){await review(file,...rest);console.log('Local review passed. No signing performed.')}
 else throw Error('Use inspect or review');
}

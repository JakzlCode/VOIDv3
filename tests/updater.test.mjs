import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {compare,origins,releasePath,bytes,encode,digest,validateRelease,verifyManifest,verifyArtifact,applicable,readOfficial,replaceFile,maxArtifact,maxManifest} from '../public/update-protocol.js';
import {signRelease} from '../scripts/release.mjs';
import {seal,unseal,validateBackup} from '../public/update-recovery.js';
import {recoverInterruptedRestore} from '../public/persistence.js';
import {defaultSettings,migrateSettings} from '../public/settings.js';
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const pins={test:encode(publicKey.export({format:'der',type:'spki'}))},current='1.5.0-stage2.1',v='1.5.0';
const html=Buffer.from('<!doctype html><html><head><title>VOID III</title><meta name="application-version" content="'+v+'"><meta name="application-revision" content="1"></head><body>'+' '.repeat(1500)+'<script type="module">const voidArtifactVersion="'+v+'";</script></body></html>');
const text=await signRelease(html,v,1,['<script>bad()</script>'],'test',privateKey,pins),release=await verifyManifest(text,pins);
test('SemVer stable, prerelease, metadata, numeric ordering and malformed identifiers',()=>{
 for(const [a,b] of [['1.10.0','1.9.9'],[v,current],['1.5.0-stage1c.10','1.5.0-stage1c.2'],[current,'1.5.0-stage1c.1']])assert.equal(compare(a,b),1);
 assert.equal(compare(v+'+foo',v),0);
 for(const bad of ['01.0.0','1.2','1.0.0-01','1.0.0-a..b','a','1.2.3/'])assert.throws(()=>compare(v,bad));
});
test('reject tampered signature, payload, wrong pin, key injection and ambiguous envelopes',async()=>{
 const [h,p,s]=JSON.parse(text).jws.split('.');
 const forged=encode(bytes(JSON.stringify({alg:'ES256',kid:'test',typ:'void-iii+jws',jwk:'forged'})));
 for(const jws of [h+'.'+p+'.'+s.slice(1),h+'.'+p+'A.'+s,forged+'.'+p+'.'+s])await assert.rejects(verifyManifest(JSON.stringify({jws}),pins));
 for(const keys of [{},{test:encode(generateKeyPairSync('ec',{namedCurve:'prime256v1'}).publicKey.export({type:'spki',format:'der'}))}])await assert.rejects(verifyManifest(text,keys));
 for(const invalid of [' '.repeat(maxManifest+1),text.replace('{','{"jws":"fake",'),'{'])await assert.rejects(verifyManifest(invalid,pins));
});
test('signed metadata still requires stable identity and exact URL',async()=>{
 for(const patch of [{app:'other'},{channel:'dev'},{version:current},{url:origins[0]+'.example'+releasePath(v,1)},{url:release.url+'?a=1'},{sequence:0},{schema:1},{minUpdater:1},{size:maxArtifact+1},{published:'bad'},{changes:[{}]},{sha256:'abc'}]){
  const msg=JSON.parse(text).jws.split('.')[0]+'.'+encode(bytes(JSON.stringify({...release,...patch})));
  await assert.rejects(verifyManifest(JSON.stringify({jws:msg+'.'+encode(sign('sha256',bytes(msg),{key:privateKey,dsaEncoding:'ieee-p1363'}))}),pins));
 }
});
test('reject replay, downgrade and sequence forks',async()=>{
 assert(applicable(release,current));assert(!applicable(release,v));
 assert.throws(()=>applicable(release,current,{...release,sequence:2}));
 assert.throws(()=>applicable(release,current,{...release,changes:['changed']}));
 await assert.rejects(verifyArtifact(html,release,'1.6.0'));
});
test('verify bytes, digest and build identity before writing',async()=>{
 for(const bad of [html.subarray(1),Buffer.alloc(html.length)])await assert.rejects(verifyArtifact(bad,release,current));
 const other=Buffer.from(html.toString().replace('VOID III','Bad app!'));
 await assert.rejects(verifyArtifact(other,{...release,sha256:await digest(other)},current));
});
test('bounded direct requests omit credentials, reject redirects, partial and excessive downloads',async t=>{
 const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
 let response;
 globalThis.fetch=async(url,init)=>{
  assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.equal(init.referrerPolicy,'no-referrer');
  return response;
 };
 const read=signal=>readOfficial(release.url,signal||new AbortController().signal,4);
 for(const body of ['1','12345','1234']){
  response=Object.assign(new Response(body),{});Object.defineProperty(response,'url',{value:release.url});
  if(body.length===4)assert.equal((await read()).length,4);else await assert.rejects(read());
 }
 response=new Response('1234');await assert.rejects(read());
 await assert.rejects(readOfficial('https://other.example/',new AbortController().signal));
});
test('permission, backup, target, write and readback failures cannot report completion',async()=>{
 for(const failure of ['permission','backup','wrong','write','readback','none']){
  let file=bytes('old'),aborted=false,closed=false,backed=false;
  const handle={kind:'file',name:'test.html',getFile:async()=>new Blob([failure==='wrong'?'bad':file]),queryPermission:async()=>failure==='permission'?'denied':'granted',
   createWritable:async()=>({async write(){assert(backed);if(failure==='write')throw Error('disk full');},async abort(){aborted=true;},async close(){closed=true;if(failure!=='readback')file=html;}})};
  const op=replaceFile(handle,file,html,release,current,async()=>{if(failure==='backup')throw Error();backed=true;},()=>{});
  if(failure==='none')await op;else await assert.rejects(op);
  assert.equal(closed,['none','readback'].includes(failure));assert.equal(aborted,failure==='write');
 }
});
test('backup encryption, password rejection, tampering and migration',async()=>{
 const value={schema:1,app:'void-iii',settings:{...defaultSettings(),extensions:{future:'secret-test'},autoUpdates:false},fonts:[],bookmarks:[]};
 const password=crypto.randomUUID(),file=await seal(value,password);
 assert(!(await file.text()).includes('secret-test'));assert.deepEqual((await unseal(file,password)).settings,migrateSettings(value.settings));
 await assert.rejects(unseal(file,crypto.randomUUID()));await assert.rejects(unseal(file.slice(0,-2),password));
 assert.throws(()=>validateBackup({...value,schema:2}));
 const migrated=migrateSettings({restoreTabs:true,appearance:{font:'mono',theme:'bad',elasticity:140}});
 assert.equal(migrated.startup,'restore');assert.equal(migrated.appearance.font,'jetbrains');assert.equal(migrated.appearance.elasticity,140);
 assert.equal(migrated.autoUpdates,true);assert.deepEqual(migrateSettings(migrated),migrated);
});
test('restore journal recovers prior settings without clearing unrelated storage',()=>{
 const data=new Map([['void-iii:restore-journal',JSON.stringify([['local','settings','old'],['session','private-settings:v1',null]])],['other','keep']]);
 const store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 recoverInterruptedRestore(store,store);recoverInterruptedRestore(store,store);
 assert.equal(data.get('void-iii:settings'),'old');assert.equal(data.get('other'),'keep');
});
test('interrupted response and cancellation never yield an artifact',async t=>{
 const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
 globalThis.fetch=async url=>{
  const res=new Response(new ReadableStream({start(controller){controller.enqueue(bytes('a'));controller.error(Error('interrupted'));}}));
  Object.defineProperty(res,'url',{value:url});return res;
 };
 const controller=new AbortController();
 await assert.rejects(readOfficial(release.url,controller.signal,3));controller.abort();
 await assert.rejects(readOfficial(release.url,controller.signal,3));
});
test('unknown disk fields survive known-setting migrations without affecting runtime identity',async()=>{
 const {storage}=await import('../public/persistence.js');
 const {writeSettingsSnapshot}=await import('../public/settings.js');
 storage.write('settings',{version:5,future:{a:15},appearance:{futureStyle:'blue'},applicationVersion:'bogus'});
 writeSettingsSnapshot(defaultSettings());
 const value=storage.read('settings');
 assert.equal(value.future.a,15);assert.equal(value.appearance.futureStyle,'blue');assert(!Object.hasOwn(value,'applicationVersion'));
 storage.remove('settings');
});

test('a signed build can advance within a public version without accepting replays or forks',async()=>{
 const current={version:v,revision:1};
 const data=Buffer.from(html.toString().replace('revision" content="1','revision" content="2'));
 const signed=await signRelease(data,v,2,['New build'],'test',privateKey,pins,[{sequence:1,version:v,changes:['Previous']}]);
 const next=await verifyManifest(signed,pins);
 assert(applicable(next,current,release));
 await verifyArtifact(data,next,current);
 assert(!applicable(next,{version:v,revision:2}));
 assert(!applicable(next,{version:'1.6.0',revision:1}));
 assert(!applicable(next,{version:'1.4.9',revision:3}));
 assert.throws(()=>applicable(release,current,next));
 assert.throws(()=>applicable({...next,sha256:'a'.repeat(64)},current,next));
 await assert.rejects(signRelease(html,v,2,['Wrong revision'],'test',privateKey,pins));
 for(const history of [[{sequence:2,version:v,changes:['duplicate']}],[{sequence:1,version:'1.6.0',changes:['future']}],[{sequence:1,version:v,changes:[{}]}]])
  assert.throws(()=>validateRelease({...next,history}));
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {releaseKeys} from '../public/update-trust.js';
import {STABLE_BUILD,VERSION,BUILD_REVISION} from '../public/version.js';
import {applicable,verifyManifest,releasePath,validateRelease,origins,readOfficial} from '../public/update-protocol.js';

const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url)));
const kid='prod-p256-01',current={version:'1.5.0',revision:3};
const sample={schema:2,app:'void-iii',channel:'stable',version:'1.5.0',sequence:4,minUpdater:2,history:[],published:'2026-01-01T00:00:00.000Z',url:origins[0]+releasePath('1.5.0',4),size:1234,sha256:'a'.repeat(64),changes:['Test']};
test('pin and release gate are compiled independently of preferences',()=>{
 assert(Object.isFrozen(releaseKeys));
 assert.deepEqual(Object.keys(releaseKeys),[kid]);
 assert.equal(createHash('sha256').update(Buffer.from(releaseKeys[kid],'base64url')).digest('hex'),'eb603ae65da2f46977ec48e1cc8ac33c0191f236c7c9282dbf84190febfecc44');
 assert.equal(STABLE_BUILD,!pkg.version.includes('-'));
 assert.equal(VERSION,pkg.version.split('-')[0]);assert.equal(BUILD_REVISION,pkg.buildRevision);
});
test('production rejects a development key even when it claims the production identifier',async()=>{
 const {privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
 const input=encode({alg:'ES256',kid,typ:'void-iii+jws'})+'.'+encode(sample);
 const sig=sign('sha256',Buffer.from(input),{key:privateKey,dsaEncoding:'ieee-p1363'});
 await assert.rejects(verifyManifest(JSON.stringify({jws:input+'.'+sig.toString('base64url')}),releaseKeys),/signature/i);
});
test('release ordering combines a stable public version with a monotonic sequence',()=>{
 for(const version of ['1.5.0','1.5.12','1.10.0','2.0.0'])assert(applicable({...sample,version},current));
 for(const [version,sequence] of [['1.4.10',99],['1.5.0',3],['1.5.0',1],['2.0.0',2]])assert(!applicable({...sample,version,sequence},current));
 assert.throws(()=>applicable(sample,current,{...sample,sequence:5}));
 for(const version of ['1.5.0-rc.3','1.5.0-stage9.1','1.5.0+test'])assert.throws(()=>validateRelease({...sample,version,url:origins[0]+releasePath(version,4)}));
});
test('release path is immutable per revision and avoids Pages HTML redirects',async()=>{
 assert.equal(releasePath('1.5.0',4),'/releases/1.5.0/build-4/VOID-III.bin');
 assert.equal(validateRelease(sample),sample);
 for(const url of [sample.url+'.html',sample.url+'?other',sample.url.replace('https:','http:')]){
  assert.throws(()=>validateRelease({...sample,url}));
  await assert.rejects(readOfficial(url),/Untrusted/);
 }
 assert.throws(()=>validateRelease({...sample,url:origins[0]+releasePath('1.5.0',3)}));
});

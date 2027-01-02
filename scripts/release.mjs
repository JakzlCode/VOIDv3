import {buffer} from 'node:stream/consumers';
// Use a separate offline signing machine. No private key path or bytes in the output.
import {readFile,mkdir,writeFile,stat,realpath} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {sign,createPrivateKey,createPublicKey} from 'node:crypto';
import {releaseKeys} from '../public/update-trust.js';
import {validateStandaloneOutput} from './standalone-output.mjs';
import {readBuildVersion} from './build-version.mjs';
import {origins,releasePath,validateRelease,verifyArtifact,verifyManifest,bytes,encode,digest} from '../public/update-protocol.js';

export async function signRelease(data,version,sequence,changes,kid,key,pins,history=[],published=new Date().toISOString()){
 validateStandaloneOutput(data.toString('utf8'),version);
 const r=validateRelease({schema:2,app:'void-iii',channel:'stable',version,sequence,minUpdater:2,history,
  published,url:origins[0]+releasePath(version,sequence),size:data.length,sha256:await digest(data),changes});
 const pack=v=>encode(bytes(JSON.stringify(v)));
 const message=pack({alg:'ES256',typ:'void-iii+jws',kid})+'.'+pack(r);
 const signature=sign('sha256',bytes(message),{key,dsaEncoding:'ieee-p1363'});
 const text=JSON.stringify({jws:message+'.'+encode(signature)});
 await verifyArtifact(data,await verifyManifest(text,pins),'0.0.0');
 return text;
}
async function run(){
 const [command,file,arg,notes,kid,output]=process.argv.slice(2);
 const root=resolve(import.meta.dirname,'..'),version=await readBuildVersion(root);
 const data=await readFile(file);
 validateStandaloneOutput(data.toString('utf8'),version);
 if(command==='verify'){
  const release=await verifyManifest(await readFile(arg,'utf8'),releaseKeys);
  await verifyArtifact(data,release,'0.0.0');console.log('Verified',release.version,release.sha256);return;
 }
 if(command!=='prepare'||!data.includes(releaseKeys[kid]||'missing-release-pin')||!Object.hasOwn(releaseKeys,kid)||!/^prod-[\w-]+$/.test(kid)||version.includes('-'))throw Error('Expected a stable build and a pinned production key.');
 const {review}=await import('./release-review.mjs');
 const {changes,history,published,sha256,sequence}=await review(file,notes,process.env.VOID_STAGED_SITE);
 if(Number(arg)!==sequence||await digest(data)!==sha256)throw Error('Approval differs');
 const keyFile=await realpath(process.env.VOID_SIGNING_FILE);
 const project=root.includes(sep+'candidates'+sep)?root.split(sep+'candidates'+sep)[0]:root;
 const outside=p=>p!==project&&!p.startsWith(project+sep);
 const out=resolve(output);
 if(!outside(keyFile)||!outside(await realpath(resolve(out,'..'))+sep)||!outside(out)||keyFile.startsWith(out+sep)||((await stat(keyFile)).mode&0o077))throw Error('Use a private external signing file and separate external staging folder.');
 if(process.stdin.isTTY||!(await stat(keyFile)).isFile())throw Error('Use a private passphrase pipe');
 const encrypted=await readFile(keyFile);
 if(!/^-----BEGIN ENCRYPTED\sPRIVATE KEY-----\r?\n/.test(encrypted.toString()))throw Error('Encrypted key required');
 const pass=await buffer(process.stdin);
 let key;
 try{key=createPrivateKey({key:encrypted,passphrase:pass.subarray(0,pass.at(-1)===10?-1:pass.length)});}
 finally{pass.fill(0);}
 if(encode(createPublicKey(key).export({type:'spki',format:'der'}))!==releaseKeys[kid])throw Error('Key mismatch.');
 const text=await signRelease(data,version,Number(arg),changes,kid,key,releaseKeys,history,published);
 await mkdir(out,{mode:0o700});
 const folder=join(out,'website','releases',version,'build-'+Number(arg));
 await mkdir(folder,{recursive:true});
 await writeFile(join(folder,'VOID-III.bin'),data,{flag:'wx'});
 await writeFile(join(out,'website','update.json'),text,{flag:'wx'});
 console.log('Local staging only',version,await digest(data));
}
if(process.argv[1]===import.meta.filename)run().catch(()=>{console.error('Release validation failed. Review the signing checklist.');process.exitCode=1;});

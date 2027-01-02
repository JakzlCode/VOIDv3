import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

export async function readBuildVersion(root){
 const {version}=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
 if(!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version))throw new Error('Invalid application version in package.json');
 return version;
}

export const versionModule=(version,revision)=>'// Generated from package.json.\nexport const VERSION='+JSON.stringify(version.split('-')[0])+';\n'+(revision===undefined?'':'export const BUILD_REVISION='+revision+';\nexport const STABLE_BUILD='+!version.includes('-')+';\n');
export const versionMeta=version=>'<meta name="application-version" content="'+version+'">';

export async function syncBuildVersion(root){
 const version=await readBuildVersion(root),file=join(root,'public/version.js');
 const {buildRevision}=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
 if(buildRevision!==undefined&&(!Number.isSafeInteger(buildRevision)||buildRevision<1))throw Error('Invalid build revision');
 const module=versionModule(version,buildRevision);
 if(await readFile(file,'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;})!==module)await writeFile(file,module);
 const lockFile=join(root,'package-lock.json'),lock=JSON.parse(await readFile(lockFile,'utf8'));
 if(lock.version!==version||lock.packages[''].version!==version){
  lock.version=lock.packages[''].version=version;
  await writeFile(lockFile,JSON.stringify(lock,null,2)+'\n');
 }
 return version;
}

// Application code uses VERSION for its own release. Component, wire protocol,
// storage schema, and historical versions are separate and must remain explicit.
export async function auditApplicationVersion(root){
 const markers=/\b(?:VOID III\s+v|(?:Current|Application) version\s+v?|Version\s+v?)\d+\.\d+\.\d+\b|\bapplicationVersion\s*:\s*["']\d+\.\d+\.\d+|\bdata-(?:application-)?version\s*=\s*["']v?\d+\.\d+\.\d+|\bcontent\s*:\s*["']v\d+\.\d+\.\d+/i;
 for(const directory of ['public','standalone','server']){
  const files=await readdir(join(root,directory),{withFileTypes:true,recursive:true});
  for(const file of files){
   if(!file.isFile()||!/\.(?:js|mjs|html|css)$/.test(file.name)||file.name==='changelog-history.js')continue;
   const path=join(file.parentPath,file.name);
   if(markers.test(await readFile(path,'utf8')))throw new Error('Hardcoded current-version marking in '+path);
  }
 }
}

if(process.argv[1]&&import.meta.filename===process.argv[1])await syncBuildVersion(join(import.meta.dirname,'..'));

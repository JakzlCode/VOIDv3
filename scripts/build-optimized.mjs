import {spawnSync} from 'node:child_process';
import {constants} from 'node:fs';
import {mkdtemp,readFile,writeFile,mkdir,rm,copyFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {parseArgs} from 'node:util';
import {readBuildVersion} from './build-version.mjs';
import {compactPackage} from './compact-package.mjs';
import {writeReadmeBuild} from './readme-build.mjs';
import { updateLatestCandidate } from './latest-candidate.mjs';

const root=resolve(import.meta.dirname,'..');
const [preset,...options]=process.argv.slice(2);
const {values:flags}=parseArgs({args:options,options:{latest:{type:'boolean'},'expect-version':{type:'string'}}});
const version=await readBuildVersion(root);
if(flags['expect-version']!==undefined&&flags['expect-version']!==version){
 throw new Error(`Requested version ${flags['expect-version']} does not match package.json (${version}).`);
}
const versioned=preset==='--release-candidate';
const family=preset==='--stage7-ui-refinements'?'stage7-ui-refinements':preset==='--stage7-settings-ui-reliability'?'stage7-settings-ui-reliability':preset==='--comprehensive-performance-optimization'?'comprehensive-performance-optimization':preset==='--request-scheduler-optimization'?'request-scheduler-optimization':preset==='--tab-context-menu-order'?'tab-context-menu-order':preset==='--exit-confirmation-website-tabs'?'exit-confirmation-website-tabs':preset==='--wisp-row-spacing'?'wisp-row-spacing':preset==='--wisp-info-spacing'?'wisp-info-spacing':preset==='--centered-dialog-blur'?'centered-dialog-blur':preset==='--blur-preview-version'?'blur-preview-version':versioned?'v'+version:preset==='--popup-motion-alignment'?'popup-motion-alignment':preset==='--context-editor-blur'?'context-editor-blur':preset==='--changelog-milestones'?'changelog-milestones':preset==='--changelog-scroll-sync'?'changelog-scroll-sync':preset==='--changelog-window'?'changelog-window':preset==='--ui-menus-refinement'?'ui-menus-refinement':preset==='--ui-refinement'?'ui-refinement':preset==='--appearance-fonts'?'appearance-fonts':preset==='--exit-confirmation'?'exit-confirmation':preset==='--context-menu'?'context-menu':preset==='--settings-control-scroll'?'settings-control-scroll':preset==='--compact-request-status'?'compact-request-status':preset==='--settings-hover'?'settings-hover':preset==='--focus-request-monitor'?'focus-request-monitor':preset==='--stage6-2-scroll-restored'?'stage6-2-scroll-restored':preset==='--scrollbar-smooth-bend'?'scrollbar-smooth-bend':preset==='--scrollbar-curved-overscroll'?'scrollbar-curved-overscroll':preset==='--scrollbar-restoration'?'scrollbar-restoration':preset==='--scrollbar-overscroll-fix'?'scrollbar-overscroll-fix':preset==='--dual-elastic-scroll'?'dual-elastic-scroll':preset==='--anchored-scrollbar'?'anchored-scrollbar':preset==='--search-selector'?'search-selector':preset==='--hybrid-scroll'?'hybrid-scroll':preset==='--native-scroll'?'native-scroll':preset==='--stage6'?'stage6':'optimization';
const candidateRoot=join(root,'candidates',/^(?:scrollbar-|native-scroll$|hybrid-scroll$|dual-elastic-scroll$|anchored-scrollbar$|stage6-2-scroll-restored$|settings-control-scroll$)/.test(family)?'scrolling':'');
const reports=join(root,'test-results',family);
const temp=await mkdtemp(join(tmpdir(),'void-package-'));
function run(script,args,env=process.env){
 const result=spawnSync(process.execPath,[join(root,script),...args],{cwd:root,stdio:'inherit',env});
 if(result.status!==0)throw new Error(script+' failed');
}

try{
 const intermediate=join(temp,'intermediate.html');
 const candidate=join(temp,'candidate.html');
 const proof=join(temp,'integrity.json');
 const manifest=join(temp,'bundle.json');
 run('scripts/standalone.mjs',['--output',intermediate],{...process.env,VOID_BUILD_METAFILE:manifest});
 await writeFile(candidate,compactPackage(await readFile(intermediate,'utf8')));
 run('tests/optimization-package-check.mjs',[candidate,intermediate,proof,version]);
 const verified=JSON.parse(await readFile(proof,'utf8'));
 const browserReport=join(temp,'version-browser.json');
 if(flags.latest){
  run('tests/application-version-browser.mjs',['--candidate-only',candidate],{...process.env,VOID_VERSION_REPORT:browserReport});
 }
 await mkdir(reports,{recursive:true});
 for(let n=1;;n++){
  const name=n===1?family:family+'-'+n;
  const dir=join(candidateRoot,name);
  await mkdir(dir,{recursive:true});
  const path=join(dir,'VOID-III.html');
  try{await copyFile(candidate,path,constants.COPYFILE_EXCL);}
  catch(error){if(error.code==='EEXIST')continue;throw error;}
  await copyFile(proof,join(reports,name+'-integrity.json'));
  await copyFile(manifest,join(reports,name+'-modules.json'));
  if(flags.latest){
   const latest=await updateLatestCandidate(root,path,{version,sha256:verified.sha256});
   await writeReadmeBuild(root,version,verified.bytes);
   await copyFile(browserReport,join(reports,name+'-staged-version-browser.json'));
   console.log('Verified byte-for-byte latest copy at',latest);
  }
  console.log('Verified candidate saved to',path);
  break;
 }
}finally{
 await rm(temp,{recursive:true,force:true});
}

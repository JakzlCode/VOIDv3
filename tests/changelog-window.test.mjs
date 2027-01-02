import assert from 'node:assert/strict';
import {access} from 'node:fs/promises';
import test from 'node:test';
import {changelogHistory} from '../public/changelog-history.js';
import {changelogMarkup,changelogTrigger} from '../public/components/changelog.js';
import {VERSION} from '../public/version.js';

test('changelog uses the application version and includes the full recorded timeline',()=>{
 const html=changelogMarkup();
 assert.match(changelogTrigger(),/<button [^>]+aria-label="Open changelog"[^>]*><svg/);
 assert(changelogTrigger().includes(`data-tooltip="VOID III v${VERSION} · Open changelog"`));
 assert(html.includes(`Current version ${VERSION}`));
 assert.equal((html.match(/class="changelog-release"/g)||[]).length,changelogHistory.length);
 assert.equal(changelogHistory.at(-1).date,'2026-10-12');
 for(const version of ['1.3.4','1.3.2']){
  assert(changelogHistory.some(entry=>entry.kind==='Recorded release'&&entry.version===version));
 }
});

test('timeline uses verified development versions and preserves the earlier entry sequence',()=>{
 const html=changelogMarkup();
 const labels=[...html.matchAll(/Entry (\d+) · (v1\.\d+\.\d+(?:-(?:stage|rc\.)[^<]+)?)<\/strong>/g)];
 assert.deepEqual(labels.map(([,number])=>Number(number)),changelogHistory.map((_,index)=>changelogHistory.length-index));
 const development=labels.filter(([, ,version])=>version.includes('-')).map(([, ,version])=>version);
 assert.deepEqual(development,changelogHistory.filter(entry=>entry.version?.includes('-')).map(entry=>'v'+entry.version));
 assert.equal(development[0].split('-')[0],'v'+VERSION);
 assert.equal(changelogHistory[0].version,VERSION);assert(!html.includes('Upcoming v'));
 assert.doesNotMatch(html,/v1\.4\.1[12]\b/);
 const historical=labels.slice(1).filter(([, ,version])=>!version.includes('-'))
   .map(([,number,version])=>[Number(number),...version.slice(3).split('.').map(Number)]);
 assert.deepEqual(historical.at(-1),[1,0,0]);
 assert.equal(historical[0][1],4);
 assert(historical.some(([entry,minor,patch])=>entry===17&&minor===2&&patch===10));
 const milestones=historical.toReversed().filter(([, ,patch])=>patch===0).map(([entry])=>changelogHistory.at(-entry).title);
 assert.deepEqual(milestones,[
  'Earliest recorded hosted browser build',
  'Standalone edition',
  'Settings and Quick Access overhaul',
  'Stage 6 website compatibility',
  'Tabs, navigation and appearance refinement',
 ]);
 for(let i=1;i<historical.length;i++){
  const [,minor,patch]=historical[i-1], [,previousMinor,previousPatch]=historical[i];
  assert(minor===previousMinor&&patch===previousPatch+1||minor===previousMinor+1&&patch===0);
 }
 for(const entry of changelogHistory.filter(entry=>entry.version)){
  if(entry.kind==='Development build')assert.match(entry.version,/^\d+\.\d+\.\d+-stage\d+\.\d+$/);
  else if(entry.kind==='Release candidate')assert.match(entry.version,/^\d+\.\d+\.\d+-rc\.[1-9]\d*$/);
  else assert(['Recorded release','Verified build'].includes(entry.kind));
  assert(html.includes('Verified application version v'+entry.version));
 }
});

test('recorded changelog entries are dated newest first and cite project records',async()=>{
 const dates=changelogHistory.flatMap(entry=>entry.date?[entry.date]:[]);
 assert.deepEqual(dates,dates.toSorted().reverse());
 for(const entry of changelogHistory){
  assert(entry.sources.length>0,entry.title);
  assert(entry.changes.every(change=>change.trim()),entry.title);
  for(const path of entry.sources){
   assert.match(path,/^(?:docs\/|tests\/|test-results\/|README\.md$)/);
   // Historical browser outputs remain in the checkout. The downloadable
   // source includes the docs and tests, but omits those outputs.
   if(!path.startsWith('test-results/'))await access(new URL('../'+path,import.meta.url));
  }
 }
});

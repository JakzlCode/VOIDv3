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

test('timeline keeps every entry and adds a unique, consecutive display version',()=>{
 const html=changelogMarkup();
 const labels=[...html.matchAll(/Entry (\d+) · v1\.(\d+)\.(\d+)<\/strong>/g)].map(match=>match.slice(1).map(Number));
 assert.deepEqual(labels.map(([entry])=>entry),changelogHistory.map((_,index)=>changelogHistory.length-index));
 assert.deepEqual(labels.at(-1),[1,0,0]);
 assert.equal(labels[0][1],4);
 assert(labels.some(([entry,minor,patch])=>entry===17&&minor===2&&patch===10));
 const milestones=labels.toReversed().filter(([, ,patch])=>patch===0).map(([entry])=>changelogHistory.at(-entry).title);
 assert.deepEqual(milestones,[
  'Earliest recorded hosted browser build',
  'Standalone edition',
  'Settings and Quick Access overhaul',
  'Stage 6 website compatibility',
  'Tabs, navigation and appearance refinement',
 ]);
 for(let i=1;i<labels.length;i++){
  const [,minor,patch]=labels[i-1], [,previousMinor,previousPatch]=labels[i];
  assert(minor===previousMinor&&patch===previousPatch+1||minor===previousMinor+1&&patch===0);
 }
 for(const entry of changelogHistory.filter(entry=>entry.version)){
  assert(['Recorded release','Verified build'].includes(entry.kind));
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

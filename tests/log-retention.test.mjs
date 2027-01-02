import test from 'node:test';
import assert from 'node:assert/strict';
import {History,matches,report} from '../public/diagnostics.js';
import {LogIndex,logViewport,logJumpDuration} from '../public/log-list.js';
import {migrateSettings} from '../public/settings.js';
import {sharedPreferences} from '../public/appearance-sync.js';
import {logLimitChoices} from '../public/log-retention.js';

test('larger and unlimited retention preferences migrate and sync without changing the default',()=>{
 const limits=[1000,5000,10000,25000,50000,100000,'unlimited'];
 assert.deepEqual(logLimitChoices().map(([value])=>value),limits);
 assert.equal(migrateSettings({}).logLimit,5000);
 for(const logLimit of [100,...limits]){
  const state=migrateSettings({logLimit});
  assert.equal(state.logLimit,logLimit);
  assert.equal(sharedPreferences(state).logLimit,logLimit);
 }
 for(const logLimit of [null,{},Infinity,'100000',0,6000])assert.equal(migrateSettings({logLimit}).logLimit,5000);
});
test('finite rings and Unlimited preserve order through overflows, resizing, grouping and Clear',()=>{
 const log=new History();
 log.resize(100000);
 for(let i=1;i<=120000;i++)log.add('Info','Application','finite '+i);
 assert.equal(log.size,100000);
 assert.equal(log.firstId,20001);
 assert.equal(log.dropped,20000);
 assert.deepEqual(log.values().map(r=>r.id),Array.from({length:100000},(_,i)=>20001+i));
 log.resize('unlimited');
 for(let i=1;i<=55000;i++)log.add('Warn','Application','unlimited '+i);
 assert.equal(log.size,155000);
 assert.equal(log.firstId,20001);
 assert.equal(log.dropped,20000);
 const last=log.add('Warn','Application','unlimited 55000');
 assert.equal(last.count,2);
 assert.equal(log.size,155000);
 log.resize(25000);
 assert.equal(log.firstId,150001);
 assert.equal(log.dropped,150000);
 assert.equal(log.at(24999),last);
 log.clear();
 assert.equal(log.size,0);
 assert.equal(log.dropped,0);
 assert.equal(log.add('Warn','Application','unlimited 55000').count,1);
});
test('filtered rows update incrementally and never retain evicted entries',()=>{
 const log=new History(),index=new LogIndex(log);
 log.resize(1000);
 const params={q:'RESOURCE',scope:'Tab',tab:2,transport:'bare-v3',level:'OK'};
 for(let i=0;i<3000;i++)log.add('OK','Network','resource '+i,{tab:i%3,transport:'bare-v3'});
 index.update(params);
 assert.equal(index.size,334);
 assert.equal(index.at(0).id,2001);
 for(let i=0;i<18000;i++){
  log.add('OK','Network','new '+i,{tab:i%2,transport:'bare-v3'});
  if(i%97===0)index.update(params);
 }
 index.update(params);
 assert.equal(index.size,0);
 const entry=log.add('OK','Network','resource again https://example.org/private',{tab:2,transport:'bare-v3'});
 index.update(params);
 assert.equal(index.firstAfter(entry.id-1),0);
 assert.equal(index.firstAfter(entry.id),1);
 assert(matches(entry,params));
 assert(!report([...index.entries()]).includes('/private'));
 log.clear();
 index.update(params);
 assert.equal(index.size,0);
});
test('log scrolling stays proportional at browser layout limits and jumps cap their duration',()=>{
 const normal=logViewport(100000,26,600,4);
 assert.equal(normal.bottom,2599408);
 assert.equal(normal.toLogical(normal.bottom),normal.bottom);
 const large=logViewport(2000000,26,600,4);
 assert(large.height<2000000*26);
 const mid=large.bottom/2;
 assert(Math.abs(large.toPhysical(large.toLogical(mid))-mid)<.1);
 assert.equal(large.toLogical(large.bottom),52000008-600);
 assert.equal(logJumpDuration(20000,1),logJumpDuration(2000000,1));
 assert(logJumpDuration(60,1)<logJumpDuration(20000,1));
 assert.equal(logJumpDuration(2000000,9),360);
 assert.equal(logJumpDuration(0,0),0);
});

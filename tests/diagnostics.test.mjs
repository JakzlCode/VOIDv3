import {test} from 'node:test';
import assert from 'node:assert/strict';
import {capture,History,clean,matches,report,summary} from '../public/diagnostics.js';
import {pageMessage} from '../standalone/bridge-policy.js';
import {migrateSettings} from '../public/settings.js';
test('console forwarding preserves calls, handles failed assertions and circular structures',()=>{
 const calls=[],events={},received=[],host={console:{},addEventListener:(k,f)=>events[k]=f};
 for(const name of ['log','info','debug','warn','error','trace','assert'])host.console[name]=(...args)=>calls.push(args);
 capture(host,(...values)=>received.push(values));
 const circular={nested:[1,2],get inaccessible(){throw Error()}};circular.ref=circular;
 for(const name in host.console)host.console[name](false,circular,'test');
 host.console.assert(true);
 assert.equal(calls.length,8);assert.equal(received.length,7);assert.match(received[0][1],/nested.*circular.*test/);
 events.error({error:Error('failure')});events.unhandledrejection({reason:'rejected'});
 assert.match(received.at(-1)[1],/rejected/);assert.match(received.at(-2)[1],/failure/);
});
test('log capacity, repeats, eviction, clear, search and filtering',()=>{
 const h=new History();h.resize(10000);
 for(let i=0;i<12000;i++)h.add('OK','Network','result '+i,{tab:2,transport:'wisp'});
 h.add('OK','Network','result 11999',{tab:2,transport:'wisp'});
 assert.equal(h.last.count,2);assert.equal(h.values()[0].id,2001);assert.equal(h.dropped,2000);
 assert(matches(h.last,{q:'Result',scope:'Tab',tab:2,transport:'wisp',level:'OK'}));
 assert(!matches(h.last,{q:'Result',scope:'Tab',tab:1}));assert(matches(h.last,{}));
 h.resize(100);assert.equal(h.values().length,100);h.clear();assert.equal(h.values().length,0);
});
test('website diagnostics cannot select a trusted source, request or action',()=>{
 const m={type:'console-entry',level:'Warn',message:'<img onerror=x>'};assert.equal(pageMessage(m).level,'Warn');
 for(const patch of [{level:'OK'},{source:'Transport'},{requestId:1},{message:'x'.repeat(8193)},{action:'update'}])assert.throws(()=>pageMessage({...m,...patch}));
});
test('exports and summaries suppress credentials, local paths and queries',()=>{
 const h=new History();
 for(const value of ['https://me:hidden@example.org/hidden?hidden','file:///Users/hidden/test.js','Authorization: hidden','Cookie: hidden','private key hidden','password=hidden','API_KEY: hidden','Bearer hidden','?email=hidden'])assert(!clean(value).includes('hidden'));
 assert.equal(clean('GET HTTP 404 https://example.org/a?hidden'),'GET HTTP 404 https://example.org/…');
 assert.equal(clean('Read C:/Users/hidden/file.js:4:7'),'Read [local file]:4:7');
 const r=h.add('Err','Website','test https://example.org/?hidden',{url:'https://a:hidden@site.test/hidden'});
 assert.equal(JSON.parse(report([r],true)).entries[0].origin,'https://site.test');
 for(const text of [report([r]),summary(r,'bare','manual')])assert(!text.includes('hidden'));
});
test('diagnostic preferences survive settings migration without persisting dev mode',()=>{
 const state=migrateSettings({logWidth:365,logFollow:false,logLimit:10000,developer:true});
 assert.equal(state.logWidth,365);assert.equal(state.logFollow,false);assert.equal(state.logLimit,10000);assert(!state.developer);
});

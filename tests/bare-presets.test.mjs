import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bareRoot,bareServers,bareInventory,builtInBare,transportConfig,fromServers} from '../public/transport-config.js';
import {configuration,inventory} from '../public/server-list.js';
import {defaultRelayConfig} from '../public/relay-config.js';
const endpoint='https://one.example/bare/',backup='https://two.example/bare/';
const fixtures=[{name:'One',endpoint},{name:'Two',endpoint:backup}];
test('RC.4 defaults do not contact any unapproved Bare operator',()=>{
 assert.deepEqual(builtInBare,[]);
 assert.deepEqual(transportConfig(),{mode:'wisp',endpoint:''});
 assert.deepEqual(bareServers(transportConfig()),[]);
 assert.equal(bareRoot('http://one.example/'),'');
});
test('displaying a new preset cannot change a saved route, alias or enabled state',()=>{
 const initial=transportConfig({mode:'hybrid',endpoint});
 const rows=bareInventory(bareServers(initial),fixtures);
 assert.deepEqual(rows.map(x=>[x.builtin,x.enabled]),[[true,true],[true,false]]);
 assert.deepEqual(initial,{mode:'hybrid',endpoint});
 rows[0].name='My alias';rows[0].enabled=false;rows[1].enabled=true;
 const saved=fromServers('hybrid',rows);
 assert.equal(saved.endpoint,backup);
 assert.deepEqual(bareInventory(saved.servers,fixtures),rows);
});
test('stored and imported metadata cannot designate an arbitrary server built-in',()=>{
 const saved=transportConfig({mode:'bare',servers:[{endpoint,imported:true,provider:'Example',builtin:true,enabled:true}]});
 const settings={transport:saved,relays:defaultRelayConfig()};
 const rows=inventory(settings);
 assert.equal(rows.at(-1).builtin,undefined);
 assert.equal(rows.at(-1).provider,'Example');
 assert.deepEqual(configuration(settings,rows).transport,saved);
});
test('legacy endpoint, backup and manual mode order survive inventory roundtrip',()=>{
 const cfg=transportConfig({mode:'bare',endpoint,backup});
 const after=fromServers(cfg.mode,bareServers(cfg));
 assert.deepEqual([after.mode,after.endpoint,after.backup],['bare',endpoint,backup]);
 assert.deepEqual(transportConfig(JSON.parse(JSON.stringify(after))),after);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {parseList,configuration,inventory,exportList,speed,maxBytes} from '../public/server-list.js';
import {defaultSettings,migrateSettings} from '../public/settings.js';
const parse=(text,ext='txt')=>parseList(text,'servers.'+ext);
test('CSV handles commas, quoted breaks, doubled quotes, BOM, metadata and mixed protocols',()=>{
 const r=parse('\ufeffName,Endpoint,Provider,Download (Mbps),Upload\r\n"One, ""Test""\nTwo",WSS://one.example,AA,80,1 MiB/s\r\nTwo,https://two.example/v3/,B,,unknown','csv');
 assert.equal(r.servers[0].name,'One, "Test"\nTwo');assert.equal(r.servers[0].download,'10 MB/s');
 assert.equal(r.servers[0].upload,'1.04858 MB/s');assert.equal(r.servers[1].endpoint,'https://two.example/');
 assert.equal(r.servers[1].upload,'unknown');
});
test('provider objects, mixed keys and version lists',()=>{
 const r=parse(JSON.stringify({provider:'Example',urls:[{wisp:'wss://a.example',download_bps:8000000,wisp_version:2}],bare_urls:[{URL:'https://b.example/',bare_versions:['v2','v3']}]}),'json');
 assert.equal(r.bare,1);assert.equal(r.wisp,1);assert.equal(r.servers[0].download,'1 MB/s');assert.equal(r.servers[1].provider,'Example');
});
test('Markdown tables and links',()=>{
 const r=parse('|Server Name| URL |\n|---|---|\n|A|[Relay](wss://a.example)|\n[B](https://b.example/bare/)','md');
 assert.deepEqual(r.servers.map(s=>s.name),['A','B']);
});
test('strict scheme and credential checks, partial import and duplicates',()=>{
 const r=parse('wss://a.example\nwss://A.example:443/\nhttps://b.example/v2/\nws://a.example\nhttp://unsafe.example\nhttps://example.org/?private=1\nbroken\nwss://name@a.example/');
 assert.deepEqual([r.wisp,r.bare,r.duplicates,r.unsupported,r.invalid],[1,0,1,2,4]);
});
test('ambiguous speeds are labels only',()=>{
 for(const [a,b] of [['8 Mbps','1 MB/s'],['8 MB/s','8 MB/s'],['4 Gbps','500 MB/s'],['8000 kbps','1 MB/s'],['64','64'],['unknown','unknown']])assert.equal(speed(a),b);
});
test('empty, malformed, deeply nested and oversized input',()=>{
 assert.equal(parse('').servers.length,0);
 for(const fn of [()=>parse('{','json'),()=>parse('"a','csv'),()=>parse(' '.repeat(maxBytes+1)),()=>parse('[[[[[[[[1]]]]]]]]','json'),()=>parse(Array.from({length:201},(_,i)=>'wss://s'+i+'.example').join('\n'))])assert.throws(fn);
});
test('JSON remains data and does not pollute prototypes',()=>{
 const r=parse('[{"__proto__":{"injected":true},"name":"<script>","url":"wss://ok.example/"},{"url":"javascript:alert(1)"}]','json');
 assert.equal(r.servers.length,1);assert.equal({}.injected,undefined);assert.equal(r.servers[0].enabled,false);
});
test('old preferences, list roundtrip, selective clearing, disable, reenable',()=>{
 const old=migrateSettings({...defaultSettings(),transport:{mode:'hybrid',endpoint:'https://first.example/',backup:'https://second.example/'}});
 const rows=inventory(old),added=parse('wss://a.example\nhttps://b.example/').servers;
 const next=migrateSettings(configuration(old,[...rows,...added]));
 assert.deepEqual(inventory(next).filter(r=>!r.imported),rows);
 const all=inventory(next);assert.equal(all.filter(r=>r.imported&&r.enabled).length,0);
 const round=parseList(exportList(all),'list.json',rows);assert.deepEqual(round.servers,added);
 all.forEach(r=>r.enabled=true);assert.equal(inventory(configuration(next,all)).filter(r=>r.enabled).length,9);
 assert.deepEqual(inventory(configuration(next,all.filter(r=>!r.imported))),rows);
 assert(!exportList([{endpoint:'wss://a.example/?secret'}]).includes('secret'));
 assert.throws(()=>configuration(next,[...rows,rows[0]]));
});

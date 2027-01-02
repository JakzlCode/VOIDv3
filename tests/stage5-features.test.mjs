import test from 'node:test';
import assert from 'node:assert/strict';
import {christmasAvailable} from '../public/snowfall.js';
import {defaultSettings,migrateSettings} from '../public/settings.js';
import {sharedPreferences} from '../public/appearance-sync.js';
import {searchUrl,allSearchEngines} from '../public/search.js';
import {droppedLink} from '../public/link-drop.js';

test('Christmas availability uses the local December boundaries with a Developer Mode override',()=>{
 for(const [year,month,day,expected] of [[2026,11,30,false],[2026,12,1,true],[2026,12,31,true],[2027,1,1,false],[2027,12,1,true]]){
  const date=new Date(year,month-1,day);
  assert.equal(christmasAvailable(date,false),expected);
  assert.equal(christmasAvailable(date,true),true);
 }
});

test('Christmas Mode is off by default and preserves saved Holiday Mode preferences',()=>{
 const defaults=defaultSettings();
 assert.equal(defaults.appearance.holidayMode,false);
 assert.equal(defaults.appearance.holidayIntensity,45);
 const profile=migrateSettings({appearance:{holidayMode:true,holidayIntensity:64}});
 assert.equal(sharedPreferences(profile)['appearance.holidayMode'],true);
 assert.equal(sharedPreferences(profile)['appearance.holidayIntensity'],65);
});

test('DuckDuckGo HTML uses the built-in icon and exact encoded query template',()=>{
 assert.equal(searchUrl('a & b','duckduckgo-html'),'https://html.duckduckgo.com/html/?q=a%20%26%20b');
 assert.equal(searchUrl('abc','duckduckgo'),'https://duckduckgo.com/?q=abc');
 const custom={value:'custom-ddg-legacy',label:'DuckDuckGo HTML',template:'https://example.test/?q=[query]'};
 const engines=allSearchEngines([custom]);
 assert.equal(engines.find(item=>item.value==='duckduckgo-html').icon,engines.find(item=>item.value==='duckduckgo').icon);
 assert(engines.some(item=>item.value===custom.value));
});

test('Drop data prefers a URI-list link and rejects files, commands and malformed URLs',()=>{
 const payload=(fields)=>({types:Object.keys(fields),getData:type=>fields[type]||''});
 assert.equal(droppedLink(payload({'text/uri-list':'# Comment\r\nhttps://example.test/a','text/plain':'ignored'})),'https://example.test/a');
 assert.equal(droppedLink(payload({'text/plain':'example.test/path'})),'https://example.test/path');
 for(const value of ['javascript:alert(1)','data:text/html,body','file:///etc/example','https://@','https://u:p@example.test','https://example.test\\path','just a phrase']){
  assert.equal(droppedLink(payload({'text/plain':value})),null,value);
 }
 assert.equal(droppedLink(payload({Files:'yes','text/plain':'https://example.test/'})),null);
});

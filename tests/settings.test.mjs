import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings,migrateSettings,safeUrl } from '../public/settings.js';
import {scrollingDefaults} from '../public/scroll-geometry.js';
import { defaultTokens } from '../public/design-tokens.js';
import { detectPlatform,formatBinding,legacyShortcuts,preserveTextEditing,keyBinding,shortcutDefaults,validBinding,shortcutConflict } from '../public/keys.js';
import { hsvToRgb,rgbToHsv,rgbToHex,hexToRgb,parseHex } from '../public/color.js';
import { destination,isSearchInput,internalRoute } from '../public/utils.js';
import { searchEngines,searchUrl } from '../public/search.js';
test('legacy preferences migrate without changing appearance or restoration',()=>{
  const settings=migrateSettings({restoreTabs:true,newWindowTabs:false},{theme:'midnight',logo:'auto',accent:'#70bba0',font:'mono',motion:false},true);
  assert.equal(settings.startup,'restore');assert.equal(settings.saveSession,true);assert.equal(settings.newWindowTabs,false);
  assert.deepEqual(settings.appearance,{holidayMode:false,pressFeedback:'highlight',popupBlur:true,theme:'midnight',logo:'auto',accent:'#70bba0',font:'jetbrains',addressFont:'jetbrains',...defaultTokens(),...scrollingDefaults,pageScrollbarsConfigured:false,pageScrollbarsReviewNeeded:false,motion:false,animationSpeed:0,lastAnimationSpeed:90,customAccent:null,customAccents:[]});
  assert.equal(migrateSettings({}, {font:'system'}).appearance.font,'sf');
  assert.equal(internalRoute('void://appearance'),'void://settings/appearance');assert.equal(internalRoute('void://credits'),'void://settings/about');
});
test('HSV conversions round trip colors and validate edited inputs',()=>{
  for(const color of ['#ff0000','#00ff00','#0000ff','#7f28d5','#123456','#ffffff','#000000','#898989'])assert.equal(rgbToHex(hsvToRgb(rgbToHsv(hexToRgb(color)))),color);
  assert.deepEqual(hsvToRgb({h:360,s:1,v:1}),[255,0,0]);assert.equal(parseHex('#abc'),'#aabbcc');assert.equal(parseHex('xyz'),null);
});
test('shortcuts are canonical, platform-specific, and conflict checked',()=>{
  const defaults=shortcutDefaults(true);assert(Object.entries(defaults).every(([id,value])=>value===(id==='duplicateTab'?'Alt+KeyD':null)));
  assert.equal(keyBinding({code:'KeyT',metaKey:true,shiftKey:true}),'Shift+Meta+KeyT');
  assert.equal(shortcutConflict({...defaults,newTab:'Alt+KeyT'},'closeTab','Alt+KeyT'),'newTab');assert.equal(shortcutConflict(defaults,'closeTab','Meta+KeyY'),null);
  assert.equal(validBinding('Control+Shift+KeyY'),true);assert.equal(validBinding('KeyY'),false);assert.equal(validBinding('Meta+Shift+KeyY'),false);assert.equal(validBinding(null,true),true);
});
test('each engine encodes queries and direct URLs bypass search choice',()=>{
  for(const engine of searchEngines){const url=new URL(searchUrl('a & b',engine.value));assert.equal(url.searchParams.get(engine.parameter),'a & b');assert.equal(destination('example.org/path',engine.value),'https://example.org/path');}
  assert.equal(isSearchInput('www.bing.com/search?q=test'),false);assert.equal(isSearchInput('find a website'),true);
  for(const url of ['javascript:alert(1)','data:text/html,hi','https://user:password@example.com'])assert.equal(safeUrl(url),null);
});

test('migration preserves custom bindings, tokens and resolves new default conflicts',()=>{
  const old={version:2,shortcuts:{...legacyShortcuts(true),closeTab:'Alt+KeyT'},appearance:{density:'compact'},searchEngine:'startpage'};
  const current=migrateSettings(old,{},true);
  assert.equal(current.shortcuts.closeTab,'Alt+KeyT');assert.equal(current.shortcuts.newTab,null);assert.equal(current.shortcuts.reopenTab,null);
  assert.equal(current.appearance.density,85);assert.equal(current.searchEngine,'duckduckgo');
  assert.deepEqual(migrateSettings(current,{},true),current);
  const clamped=migrateSettings({appearance:{fontSize:200,radius:-30,sidebarWidth:216}});
  assert.equal(clamped.appearance.fontSize,17);assert.equal(clamped.appearance.radius,0);assert.equal(clamped.appearance.sidebarWidth,216);
});
test('platform labels and ordinary editing use the actual modifier semantics',()=>{
  assert.equal(detectPlatform({platform:'MacIntel'}),'mac');assert.equal(detectPlatform({platform:'Win32'}),'windows');assert.equal(detectPlatform({platform:'Linux x86_64'}),'linux');
  assert.equal(formatBinding('Control+Alt+Meta+KeyT',true),'Control + Option + Command + T');assert.equal(formatBinding('Alt+KeyT',false),'Alt + T');
  const target={closest:()=>true};assert.equal(preserveTextEditing({target,altKey:true,key:'†'}),true);assert.equal(preserveTextEditing({target,ctrlKey:true,code:'KeyV'}),true);assert.equal(preserveTextEditing({target,altKey:true,key:'t'}),false);
});

test('popup blur defaults on and preserves explicit intensity within its bounds',()=>{
  const defaults=defaultSettings().appearance;
  assert.equal(defaults.popupBlur,true);
  assert.equal(defaults.blurIntensity,4);
  const saved=migrateSettings({appearance:{popupBlur:false,blurIntensity:14}});
  assert.equal(saved.appearance.popupBlur,false);
  assert.equal(saved.appearance.blurIntensity,14);
  assert.deepEqual(migrateSettings(saved),saved);
  const legacy=migrateSettings({appearance:{popupBlur:false,blurIntensity:0}}).appearance;
  assert.equal(legacy.blurIntensity,1);
  assert.equal(legacy.popupBlur,false);
  assert.equal(migrateSettings({appearance:{blurIntensity:80}}).appearance.blurIntensity,20);
  assert.equal(migrateSettings({appearance:{blurIntensity:-2}}).appearance.blurIntensity,1);
});

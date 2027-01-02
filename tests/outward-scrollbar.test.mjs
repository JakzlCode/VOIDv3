// The scrollbar appearance can evolve while the Stage 6-2 gesture controllers stay intact.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {parse} from 'acorn';
import {stage6Sources,scrollingFiles} from './stage6-scrolling-reference.mjs';
import {defaultSettings,migrateSettings} from '../public/settings.js';
import {definitionsFor,validFavoriteId} from '../public/setting-definitions.js';
import {appearanceKeys} from '../public/instance-appearance.js';
import {sharedPreferences} from '../public/appearance-sync.js';
const reference=await stage6Sources();
for(const [label,names]of [['physics',['system-rubber-band.js','spring.js','elasticity.js']],['native input',['native-scroll.js']],['website preferences',['page-scrolling-preferences.js']],['slider definitions',['design-tokens.js']]])test('Stage 6-2 '+label+' sources are byte-identical to the authoritative archive',async()=>{for(const name of names)assert.equal((await readFile('public/'+name,'utf8')).replace(/^  \{key:'(?:blurIntensity|holidayIntensity)'.+\n/gm,''),reference.get('public/'+name),name);});

test('Stage 6-2 gesture and native scroll methods retain their logic across control and window integration',async()=>{
 const source=await readFile('public/scrolling.js','utf8'),before=reference.get('public/scrolling.js');
 const guard=code=>code.split('\n').find(line=>line.includes('!fromLayer&&!ownsScrollGesture')||line.includes('!fromLayer&&(!ownsScrollGesture'));
 const extract=(code)=>{
  const tree=parse(code,{ecmaVersion:'latest',sourceType:'module'});
  const controller=tree.body.find(node=>node.declaration?.id?.name==='ScrollArea').declaration;
  return Object.fromEntries(controller.body.body.map(method=>[method.key.name,code.slice(method.start,method.end)]));
 };
 const windowBindings=code=>code.replaceAll('this.win.getComputedStyle','getComputedStyle').replaceAll('this.win.performance','performance').replaceAll('prefersNativeElastic(this.win)','prefersNativeElastic()');
 const previous=extract(before),current=extract(windowBindings(source.replace(guard(source),guard(before)).replace('  if(movement&&(!movement.y||Math.abs(movement.x)>Math.abs(movement.y)))return;\n','')));
 for(const method of ['canFallback','scrolled','resetBounce','applyBounce','restoreChild','wheel','layerWheel','reverseWheel','forwardWheel','touchStart','touchMove','touchEnd','cancelGesture','dragStart','dragMove','dragEnd','key','destroy'])assert.equal(current[method],previous[method],method);
 const input=await readFile('public/elastic-input.js','utf8');
 assert.equal(input.replace(/\nexport function controlOwnsWheel\(event,owner\)\{[\s\S]*?\n\}\n/,''),reference.get('public/elastic-input.js'));
});
test('obsolete dual controllers and schedulers are absent from the application source',async()=>{for(const path of ['public/mouse-elastic.js','public/elastic-settings.js','public/scroll-updates.js'])await assert.rejects(access(path));assert.equal(scrollingFiles.length,14);});
test('scrolling settings restore Stage 6-2 defaults and omit all dual-mode fields',()=>{const value=defaultSettings();assert.equal(value.appearance.elasticity,100);assert.equal(value.appearance.bouncebackStrength,120);assert.equal(value.appearance.customScrollbars,true);assert.equal(value.appearance.elasticScrolling,true);assert.equal(Object.hasOwn(value.appearance,'elasticMode'),false);assert.equal(appearanceKeys.has('elasticMode'),false);assert.equal(Object.hasOwn(sharedPreferences(value),'appearance.elasticMode'),false);});
test('migration removes only the obsolete favorite while restoring the original interface preference',()=>{const value=migrateSettings({appearance:{elasticMode:'mouse',elasticity:185,bouncebackStrength:65,customScrollbars:false,theme:'midnight'},starredSettings:['appearance.elasticMode','appearance.elasticity','appearance.customScrollbars','appearance.theme']});assert.equal(value.appearance.elasticity,185);assert.equal(value.appearance.bouncebackStrength,65);assert.equal(value.appearance.customScrollbars,false);assert.equal(value.appearance.theme,'midnight');assert.deepEqual(value.starredSettings,['appearance.elasticity','appearance.customScrollbars','appearance.theme']);assert(!validFavoriteId('appearance.elasticMode'));assert(definitionsFor(value).find(d=>d.id==='appearance.pageScrollbars').experimental);});
test('the original startup warning preference persists without adding a mode-specific warning',()=>{assert.equal(defaultSettings().scrollingWarningDismissed,false);assert.equal(migrateSettings({scrollingWarningDismissed:true,appearance:{elasticMode:'touchpad'}}).scrollingWarningDismissed,true);});

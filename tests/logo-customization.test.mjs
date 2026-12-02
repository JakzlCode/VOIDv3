import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {logoVariants,logoOptions,resolveLogoVariant,normalizeLogoChoice} from '../public/logo-variants.js';
import {contrastRatio,rgbToHex} from '../public/color.js';
import {settings,updateSettings,defaultSettings,migrateSettings} from '../public/settings.js';
import {definitionsFor,isFavoritableSetting} from '../public/setting-definitions.js';
import {validateProfile} from '../public/profile.js';
import {logoPath,setLogoAppearance,updateBranding,defaultFaviconLinks} from '../public/branding.js';
import {applyTabAppearance} from '../public/tab-identity.js';
import {LogoSelector} from '../public/components/logo-selector.js';

const previousDocument=globalThis.document;globalThis.document={createElement:()=>({})};
const {QuickAccess,setSettingValue}=await import('../public/quick-access.js');
if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;

test('remaining logo choices preserve explicit selections and select contrasting automatic assets',()=>{
 assert.deepEqual(logoOptions.map(item=>item.value),['auto','white','black']);
 assert.equal(resolveLogoVariant('auto',{theme:'purple'}).value,'white');assert.equal(resolveLogoVariant('auto',{theme:'midnight'}).value,'white');assert.equal(resolveLogoVariant('auto',{theme:'light'}).value,'black');
 for(const theme of ['purple','midnight','light','custom'])for(const item of logoOptions.slice(1))assert.equal(resolveLogoVariant(item.value,{theme,background:[200,160,220],accent:'#00ff00'}).asset,item.asset);
 for(const background of [[8,9,15],[255,255,255],[120,120,120],[190,140,220]])for(const accent of ['#9b6dff','#70bba0','#ffaa00']){
  const selected=resolveLogoVariant('auto',{theme:'custom',background,accent});assert(contrastRatio(selected.color,rgbToHex(background))>=4.5);
 }
 assert.equal(resolveLogoVariant('auto',{theme:'purple',accent:'#70bba0'}).value,'white');assert.equal(resolveLogoVariant('auto',{theme:'light',accent:'#70bba0'}).value,'black');assert.equal(normalizeLogoChoice('invalid'),'auto');
});
test('logo settings migrate safely, persist in profiles and expose a direct starred Quick Access control',()=>{
 const before=structuredClone(settings);
 try{
  assert.equal(defaultSettings().appearance.logo,'auto');assert.equal(migrateSettings({appearance:{theme:'midnight'}}).appearance.logo,'auto');
  assert.equal(migrateSettings({appearance:{logo:'unknown'}}).appearance.logo,'auto');
  const definition=definitionsFor(settings).find(item=>item.id==='appearance.logo');assert(isFavoritableSetting(definition));assert.equal(definition.kind,'logo');assert(!/light purple|dark purple/i.test(definition.keywords));
  for(const logo of ['light-purple','dark-purple'])assert.equal(migrateSettings({appearance:{logo,theme:'midnight',accent:'#70bba0'}}).appearance.logo,'auto');
  assert(QuickAccess.prototype.control.call({},definition).includes('data-quick-logo="appearance.logo"'));
  setSettingValue(definition,'black');updateSettings({starredSettings:['appearance.logo']});
  const profile=validateProfile({application:'VOID III',version:1,settings,bookmarks:[]});assert.equal(profile.settings.appearance.logo,'black');assert.deepEqual(profile.settings.starredSettings,['appearance.logo']);
  const next=migrateSettings(profile.settings);assert.equal(next.appearance.logo,'black');assert.equal(next.appearance.theme,before.appearance.theme);
 }finally{updateSettings(before);}
});
test('theme preview layers honor their own automatic theme and all reflect a manual logo immediately',t=>{
 const saved=globalThis.document;
 const images=['purple','midnight','light'].map(theme=>({dataset:{brandTheme:theme},value:'',getAttribute(){return this.value;},set src(value){this.value=value;},addEventListener(){}}));
 globalThis.document={documentElement:{dataset:{theme:'purple'}},querySelectorAll:()=>[],querySelector:()=>null};t.after(()=>{setLogoAppearance({logo:'auto'});globalThis.document=saved;});
 const root={querySelectorAll:()=>images};setLogoAppearance({logo:'auto',accent:'#9b6dff'});updateBranding(root);
 assert.deepEqual(images.map(image=>image.value),['white','white','black'].map(value=>logoVariants.find(item=>item.value===value).asset));
 for(const choice of ['white','black']){setLogoAppearance({logo:choice});updateBranding(root);assert(images.every(image=>image.value===resolveLogoVariant(choice).asset));}
 setLogoAppearance({logo:'auto',accent:'#70bba0'});updateBranding(root);assert.deepEqual(images.map(image=>image.value),['white','white','black'].map(value=>logoVariants.find(item=>item.value===value).asset));
});
test('every favicon embeds its exact original PNG and keeps small icon sizes square',async()=>{
 for(const variant of logoOptions.slice(1)){
  const bytes=await readFile('public'+variant.asset),svg=await readFile('public'+variant.favicon,'utf8');
  assert(svg.includes('data:image/png;base64,'+bytes.toString('base64')));assert(svg.includes('preserveAspectRatio="xMidYMid meet"'));assert(!svg.includes('<filter'));
  for(const descriptor of variant.pngs){const png=await readFile('public'+descriptor.href),size=Number(descriptor.sizes.split('x')[0]);assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);assert.equal(png[25],6);}
 }
});
test('the reusable selector shares logo choices including Automatic without a separate reset button',t=>{
 const previous=globalThis.document,before=structuredClone(settings);globalThis.document={documentElement:{dataset:{theme:'purple'}},querySelectorAll:()=>[],querySelector:()=>null};
 t.after(()=>{updateSettings(before);setLogoAppearance({logo:before.appearance.logo,accent:before.appearance.accent});globalThis.document=previous;});
 const buttons=logoOptions.map(option=>({dataset:{logoChoice:option.value},setAttribute(name,value){this[name]=value;}})),host={classList:{add(){}},setAttribute(){},querySelectorAll:selector=>selector==='[data-logo-choice]'?buttons:[],querySelector:()=>null};
 const def=definitionsFor(settings).find(item=>item.id==='appearance.logo');let selector;
 selector=new LogoSelector(host,{value:'auto',onChange:value=>{setSettingValue(def,value);setLogoAppearance({logo:settings.appearance.logo});selector.setValue(settings.appearance.logo);}});
 assert.equal(buttons.filter(button=>button['aria-pressed']==='true').length,1);assert(!host.innerHTML.includes('data-logo-reset'));assert(!host.innerHTML.includes('Reset to Automatic'));assert(!/\bid=/.test(host.innerHTML));
 const black=buttons.find(button=>button.dataset.logoChoice==='black'),automatic=buttons.find(button=>button.dataset.logoChoice==='auto');
 host.onclick({target:{closest:query=>query==='[data-logo-choice]'?black:null}});assert.equal(settings.appearance.logo,'black');assert.equal(black['aria-pressed'],'true');
 host.onclick({target:{closest:query=>query==='[data-logo-choice]'?automatic:null}});assert.equal(settings.appearance.logo,'auto');assert.equal(automatic['aria-pressed'],'true');selector.destroy();assert.equal(host.onclick,null);
});
test('the default host favicon stays black independently of UI logo choices while cloaking keeps priority',t=>{
 const saved=globalThis.document,links=[];
 const doc={documentElement:{dataset:{theme:'purple'}},baseURI:'file:///VOID-III.html',title:'',querySelector:()=>null,querySelectorAll:selector=>selector==='link[rel~="icon"]'?[...links]:[],createElement:()=>({remove(){links.splice(links.indexOf(this),1);}}),head:{append:link=>links.push(link)}};
 globalThis.document=doc;t.after(()=>{setLogoAppearance({logo:'auto'});globalThis.document=saved;});
 const appearance={preset:'default',title:'VOID III',icon:'default'};
 setLogoAppearance({logo:'light-purple'});applyTabAppearance(appearance);assert.equal(links.length,4);assert(links.some(link=>link.href===logoVariants[1].favicon));assert.equal(doc.title,'VOID III');
 setLogoAppearance({logo:'black'});updateBranding();assert.equal(links.length,4);assert(links.some(link=>link.href===logoVariants[1].favicon));assert.equal(defaultFaviconLinks().length,4);
 applyTabAppearance({preset:'google',title:'Google',icon:'google'});const cloak=links[0].href;assert.equal(links.length,1);
 setLogoAppearance({logo:'dark-purple'});updateBranding();assert.equal(links[0].href,cloak);assert.equal(links.length,1);assert.equal(doc.title,'Google');
 assert.equal(logoPath('light','favicon'),logoVariants[1].favicon);
});

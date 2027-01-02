import {sliders} from './design-tokens.js';
import {normalizeTabAppearance} from './tab-identity.js';
const KEY='void-iii:instance-appearance:v1';
export const appearanceKeys=new Set(['holidayMode','pressFeedback','popupBlur','theme','logo','accent','customAccent','customAccents','font','addressFont','motion','lastAnimationSpeed','customScrollbars','elasticScrolling','pageScrollbars','pageScrollbarsConfigured','pageScrollbarsReviewNeeded',...sliders.map(item=>item.key)]);
const topKeys=new Set(['appearance','tabsOrientation','bookmarksOrientation','showBookmarks','tabAppearance']);
const record=value=>value&&typeof value==='object'&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
// Only visual preferences cross this boundary; network/site/profile state never does.
export function appearanceSnapshot(value){
 if(!record(value)||!record(value.appearance))return null;
 const appearance={};for(const [key,item]of Object.entries(value.appearance))if(appearanceKeys.has(key)&&(item===null||typeof item==='boolean'||typeof item==='number'&&Number.isFinite(item)||typeof item==='string'&&item.length<=100))appearance[key]=item;
 if(!Object.keys(appearance).length)return null;
 const result={appearance};for(const key of ['tabsOrientation','bookmarksOrientation'])if(['vertical','horizontal'].includes(value[key]))result[key]=value[key];
 if(typeof value.showBookmarks==='boolean')result.showBookmarks=value.showBookmarks;
 if(record(value.tabAppearance))result.tabAppearance=normalizeTabAppearance(value.tabAppearance);
 return result;
}
export function checkedAppearance(value){if(!record(value)||Object.keys(value).some(key=>!topKeys.has(key)))return null;return appearanceSnapshot(value);}
export function readInstanceAppearance(store){try{store??=globalThis.sessionStorage;const text=store?.getItem(KEY);if(!text||text.length>150000)return null;return checkedAppearance(JSON.parse(text));}catch{return null;}}
export function saveInstanceAppearance(settings,store){try{const value=appearanceSnapshot(settings);if(!value)return false;store??=globalThis.sessionStorage;if(!store)return false;store.setItem(KEY,JSON.stringify(value));return true;}catch{return false;}}
export function mergeInstanceAppearance(saved,snapshot){return snapshot?{...saved,...snapshot,appearance:{...saved?.appearance,...snapshot.appearance}}:saved;}

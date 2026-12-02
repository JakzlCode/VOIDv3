import {accentPresets} from './accent-presets.js';
import {parseHex} from './color.js';

const builtIn=new Set(accentPresets.map(({color})=>color));
export const defaultAccent=accentPresets[0].color;
const custom=value=>{const color=parseHex(value);return color&&!builtIn.has(color)?color:null;};

// The canonical hex doubles as the persistent identity. Oldest used comes first.
export function normalizeAccentColors(value,legacy,accent){
 const input=Array.isArray(value)?value:[legacy,accent];
 return [...new Set(input.slice(-12).map(custom).filter(Boolean))].slice(-3);
}

export function accentChange(appearance,color,action){
 color=parseHex(color);
 if(!color)return {};
 const colors=appearance.customAccents;
 if(action==='remove'){
  const customAccents=colors.filter(entry=>entry!==color);
  const accent=appearance.accent===color?(customAccents.at(-1)||defaultAccent):appearance.accent;
  return {accent,customAccents};
 }
 if(builtIn.has(color))return {accent:color};
 if(action==='add'||colors.includes(color))return {accent:color,customAccents:[...colors.filter(entry=>entry!==color),color].slice(-3)};
 return {};
}

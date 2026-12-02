import {elasticitySlider,bouncebackSlider} from './design-tokens.js';

const legacyStrengths=Object.freeze({subtle:65,balanced:100,strong:140});
function normalizeStrength(value,slider){
 const number=typeof value==='number'||typeof value==='string'&&value.trim()?Number(value):NaN;
 const {min,max,step,default:fallback}=slider;
 return Number.isFinite(number)?Math.max(min,Math.min(max,Math.round(number/step)*step)):fallback;
}
export const normalizeElasticity=value=>typeof value==='string'&&Object.hasOwn(legacyStrengths,value)?legacyStrengths[value]:normalizeStrength(value,elasticitySlider);
export const normalizeBouncebackStrength=value=>normalizeStrength(value,bouncebackSlider);
export const elasticityGain=value=>normalizeElasticity(value)/100;
export const bouncebackGain=value=>normalizeBouncebackStrength(value)/100;

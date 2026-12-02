import {normalizeElasticity,normalizeBouncebackStrength} from './elasticity.js';

// Only visual preferences cross into website sandboxes, never application data.
export function pageScrollingPreferences(appearance={}){
 return {
  enabled:appearance.pageScrollbars===true,
  elasticScrolling:appearance.elasticScrolling!==false,
  elasticity:normalizeElasticity(appearance.elasticity),
  bouncebackStrength:normalizeBouncebackStrength(appearance.bouncebackStrength),
  motion:appearance.motion!==false,
  accent:/^#[\da-f]{6}$/i.test(appearance.accent||'')?appearance.accent:'#9b6dff',
  radius:Number.isFinite(appearance.radius)?Math.max(0,Math.min(20,appearance.radius)):8,
 };
}

export function normalizePageScrolling(value={}){
 return pageScrollingPreferences({pageScrollbars:value?.enabled,elasticScrolling:value?.elasticScrolling,elasticity:value?.elasticity,bouncebackStrength:value?.bouncebackStrength,motion:value?.motion,accent:value?.accent,radius:value?.radius});
}

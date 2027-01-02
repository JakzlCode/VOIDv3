import { settings, updateSettings } from './settings.js';
import { fontFamily,prepareSelectedFonts } from './fonts.js';
import {parseHex,contrastRatio,accentInk,linkColor} from './color.js';
import {updateBranding,setLogoAppearance} from './branding.js';
import {Snowfall} from './snowfall.js';
import {syncChangelogAppearance} from './components/changelog.js';
export function previewAccent(color) {
  color=parseHex(color);if(!color)return;
  document.documentElement.style.setProperty('--accent',color);
  document.documentElement.style.setProperty('--on-accent',contrastRatio(color,'#100d18')>contrastRatio(color,'#ffffff')?'#100d18':'#fff');
  document.documentElement.style.setProperty('--paper-ink',accentInk(color));
  let background={purple:'#100d18',midnight:'#111314',light:'#faf8fd'}[settings.appearance.theme]||'#100d18';try{background=parseHex(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())||background;}catch{}
  document.documentElement.style.setProperty('--link-color',linkColor(color,background));
  setLogoAppearance({logo:settings.appearance.logo,accent:color});updateBranding();
  syncChangelogAppearance();
}
let snowfall;
export function applyAppearance(change) {
  if(change)updateSettings({appearance:change});
  const appearance=settings.appearance;
  document.documentElement.dataset.theme=appearance.theme;
  document.documentElement.dataset.pressFeedback=appearance.pressFeedback;
  document.documentElement.dataset.motion=appearance.motion&&appearance.animationSpeed>0?'on':'off';
  document.documentElement.dataset.density=appearance.density;
  document.documentElement.dataset.tabs=settings.tabsOrientation;
  document.documentElement.dataset.bookmarks=settings.bookmarksOrientation;
  const style=document.documentElement.style;
  document.documentElement.dataset.popupBlur=appearance.popupBlur&&appearance.blurIntensity>0?'on':'off';
  style.setProperty('--popup-blur',`${appearance.popupBlur?appearance.blurIntensity:0}px`);
  for(const [key,token] of Object.entries({radius:'--radius',tabWidth:'--tab-width',fontSize:'--font-size',sidebarWidth:'--sidebar-width',controlHeight:'--control-height',panelSpacing:'--panel-spacing',menuRadius:'--menu-radius',controlGap:'--control-gap'}))style.setProperty(token,`${appearance[key]}px`);
  style.setProperty('--density',appearance.density/100);
  style.setProperty('--speed',appearance.animationSpeed>0?100/appearance.animationSpeed:0);
  document.documentElement.style.setProperty('--ui',fontFamily(appearance.font));
  style.setProperty('--address-font',fontFamily(appearance.addressFont));
  prepareSelectedFonts([appearance.font,appearance.addressFont]);
  (snowfall??=new Snowfall(document)).sync(appearance);
  previewAccent(appearance.accent);
  updateBranding();
}

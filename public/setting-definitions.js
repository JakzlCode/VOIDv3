import {logLimitChoices,defaultLogLimit} from './log-retention.js';
import {sliders} from './design-tokens.js';
import {shortcutActions} from './keys.js';
import {allSearchEngines} from './search.js';
import {christmasAvailable} from './snowfall.js';
export const pressOptions=[['highlight','Highlight'],['scale','Scale']];
export const contextMenuOptions=[['interface','VOID III Interface'],['everywhere','Everywhere'],['disabled','Disabled']];
export const sectionLabels={general:'General',appearance:'Appearance',browsing:'Browsing',shortcuts:'Keyboard Shortcuts',privacy:'Privacy & Data',advanced:'Advanced',about:'About & Credits'};
const define=(id,label,section,selector,kind='link',extra={})=>({id,key:id,label,section,sectionLabel:sectionLabels[section],selector,kind,...extra,keywords:[selector,extra.path?.join(' '),extra.options?.flat().join(' '),extra.keywords].filter(Boolean).join(' ')});
const choice=(id,label,section,key,options,path=[key],extra={})=>define(id,label,section,`[data-dropdown="${key}"]`,'choice',{path,options,...extra});
const toggle=(id,label,section,key,path=[key],extra={})=>define(id,label,section,`[data-toggle="${key}"]`,'toggle',{path,...extra});
const configurableKinds=new Set(['choice','toggle','url','text','theme','logo','accent','font','slider','search','shortcut','panic','panicEnabled','panicAction','engine','action']);
export function isFavoritableSetting(definition){return !!definition&&(definition.favoritable??configurableKinds.has(definition.kind));}
export const settingDefinitions=[
 choice('general.startup','On startup','general','startup',[['homepage','Home'],['newtab','New tab behavior'],['restore','Restore previous tabs'],['home','Startup URL']]),
 define('general.homeUrl','Startup URL','general','#home-form','url',{path:['homeUrl']}),
 choice('general.newTab','New tabs','general','newTab',[['home','Home'],['blank','Blank page']]),
 choice('general.contextMenuBehavior','Context Menu Behavior','general','contextMenuBehavior',contextMenuOptions),
 toggle('general.autoOpenBlank','Automatically Open in about:blank','general','autoOpenBlank'),
 define('general.contextMenuLayout','Customize Context Menu','general','#customize-context-menu','link',{favoritable:true,keywords:'right click actions reorder restore reset menu'}),
 toggle('browsing.showFullUrl','Show Full URL','browsing','showFullUrl'),
 toggle('general.confirmClose','Confirm before closing multiple tabs','general','confirmClose'),
 toggle('general.confirmBeforeLeaving','Confirm Before Closing VOID III','general','confirmBeforeLeaving',['confirmBeforeLeaving'],{keywords:'confirm before leaving exit beforeunload leave close reload navigate away unsaved changes'}),
 toggle('general.autoSync','Automatically Sync Settings','general','autoSyncSettings'),
 define('appearance.sync','Sync Appearance to All Tabs','appearance','#sync-appearance','action',{action:'sync-appearance',keywords:'automatic share synchronize preferences retry browser instances'}),
 define('appearance.theme','Theme','appearance','.theme-grid','theme',{path:['appearance','theme'],container:'.setting-card',keywords:'Void Midnight Paper dark light color palette background scheme'}),
 define('appearance.logo','Logo','appearance','[data-logo-selector]','logo',{path:['appearance','logo'],container:'.setting-card',keywords:'automatic theme based favicon white black branding symbol'}),
 define('appearance.accent','Accent Color','appearance','.accent-palette','accent',{path:['appearance','accent'],container:'.setting-card',keywords:'custom picker color colour'}),
 define('appearance.font','General Font','appearance','[data-dropdown=font]','font',{path:['appearance','font'],keywords:'interface font typography typeface text lettering'}),
 define('appearance.addressFont','Address Bar Font','appearance','[data-dropdown=addressFont]','font',{path:['appearance','addressFont'],keywords:'URL search input typography typeface text lettering'}),
 toggle('appearance.holidayMode','Christmas Mode','appearance','holidayMode',['appearance','holidayMode'],{keywords:'seasonal winter snowfall festive December holiday mode'}),
 toggle('appearance.popupBlur','Blur Background Behind Popups','appearance','popupBlur',['appearance','popupBlur'],{keywords:'visual effects backdrop centered popup dialog'}),
 ...sliders.map(item=>define(`appearance.${item.key}`,item.label,'appearance',`[data-slider="${item.key}"]`,'slider',{path:['appearance',item.key],slider:item,container:'.slider-row',searchAliases:item.key==='fontSize'?'text|text size|letter size':item.key==='animationSpeed'?'animation duration|motion speed|transition speed':undefined,keywords:item.key==='radius'?'settings panel corners roundness curved scrollbar':item.key==='elasticity'?'scrolling spring bounce strength subtle balanced strong':item.key==='bouncebackStrength'?'scrolling bounce return rebound speed snap strength':''})),
 define('appearance.fontManager','Font Manager','appearance','#font-manager','link',{self:true,keywords:'browse online Google Fonts import upload WOFF WOFF2 TTF OTF preview select delete custom fonts'}),
 toggle('appearance.customScrollbars','Interface Scrollbars','appearance','customScrollbars',['appearance','customScrollbars'],{keywords:'custom interface UI settings menus bookmarks scrollbars'}),
 toggle('appearance.elasticScrolling','Elastic Scrolling','appearance','elasticScrolling',['appearance','elasticScrolling']),
 toggle('appearance.pageScrollbars','Website Scrollbars','appearance','pageScrollbars',['appearance','pageScrollbars'],{experimental:true,keywords:'experimental custom proxy pages websites scrolling scrollbars'}),
 choice('appearance.pressFeedback','Press Feedback Style','appearance','pressFeedback',pressOptions,['appearance','pressFeedback'],{searchAliases:'animation style|shrink|button feedback',keywords:'animation motion scale shrink press transition highlight'}),
 toggle('appearance.motion','Reduce motion','appearance','reduceMotion',['appearance','motion'],{invert:true,searchAliases:'disable animation|stop animations',keywords:'animation motion minimize effects movement'}),
 choice('appearance.tabsOrientation','Tab orientation','appearance','tabsOrientation',[['vertical','Vertical'],['horizontal','Horizontal']]),
 toggle('appearance.showBookmarks','Bookmarks Bar Visibility','appearance','showBookmarks'),
 choice('appearance.bookmarksOrientation','Bookmarks orientation','appearance','bookmarksOrientation',[['vertical','Vertical'],['horizontal','Horizontal']]),
 define('appearance.tabCloaking','Tab Cloaking','appearance','#tab-cloaking','link',{self:true,keywords:'browser tab title favicon presets disguise appearance'}),
 define('appearance.tabPreset','Tab title and favicon preset','appearance','#tab-preset','link',{favoritable:true,keywords:'Google Microsoft cloak'}),
 define('appearance.tabTitle','Custom tab title','appearance','#host-tab-title','text',{path:['tabAppearance','title']}),
 define('appearance.tabIcon','Tab favicon','appearance','#tab-icon','link',{favoritable:true,keywords:'custom upload icon'}),
 define('appearance.tabIconUpload','Custom favicon upload','appearance','#upload-tab-icon','link',{favoritable:true,container:'.tab-identity-actions'}),
 define('browsing.searchEngine','Search Engine','browsing','[data-dropdown=searchEngine]','search',{path:['searchEngine']}),
 toggle('browsing.addressSearch','Search from the address bar','browsing','addressSearch'),
 choice('browsing.searchNewTab','Open searches in','browsing','searchNewTab',[[false,'Current tab'],[true,'New tab']]),
 toggle('browsing.newWindowTabs','Open new-window links in tabs','browsing','newWindowTabs'),
 define('browsing.searchEngines','Search Engines','browsing','#search-engines-section','link',{self:true,keywords:'add edit delete disable enable restore custom engine logo URL query shortcut'}),
 define('browsing.bookmarks','Bookmarks','browsing','#bookmark-management','link',{self:true,keywords:'manage add edit delete reorder favorites saved websites'}),
 ...shortcutActions.map(([action,label])=>define(`shortcut.${action}`,`${label} shortcut`,'shortcuts',`[data-record="${action}"]`,'shortcut',{action,container:'.shortcut-row'})),
 define('privacy.aboutBlank','Open in about:blank','privacy','#open-blank','action',{action:'open-blank'}),
 define('privacy.panic','Panic Key','privacy','#privacy-panic-key','panic',{container:'.setting-row',keywords:'emergency safe destination single key'}),
 define('privacy.panic.enabled','Enable Panic Key','privacy','#panic-enabled','panicEnabled'),
 define('privacy.panic.action','Panic action','privacy','#panic-action','panicAction'),
 define('privacy.panic.url','Panic destination URL','privacy','#panic-form','url',{path:['panic','url']}),
 define('privacy.panic.internalPage','Panic internal page','privacy','#panic-page','choice',{path:['panic','internalPage'],options:[['void://home','Home'],['void://settings/general','General Settings'],['void://settings/appearance','Appearance'],['void://settings/browsing','Browsing']]}),
 define('privacy.panic.closeOthers','Close other VOID III tabs','privacy','#panic-close-others','toggle',{path:['panic','closeOthers']}),
 define('privacy.profile','Portable profile','privacy','#export-profile','link',{favoritable:true,keywords:'export import backup preferences bookmarks'}),
 toggle('privacy.saveSession','Save tabs between sessions','privacy','saveSession'),
 define('privacy.clearHistory','Navigation history','privacy','#clear-history','action',{action:'clear-history'}),
 define('privacy.clearData','Website data','privacy','#clear-data','action',{action:'clear-data',keywords:'cookies storage cache privacy clear'}),
 define('privacy.resetSettings','Browser preferences','privacy','#reset-settings','action',{action:'reset-settings',keywords:'reset restore defaults'}),
 choice('advanced.logLimit','Maximum Retained Logs','advanced','logLimit',logLimitChoices(defaultLogLimit)),
 toggle('advanced.logFollow','Follow new logs','advanced','logFollow'),
 toggle('advanced.autoUpdates','Automatically check for updates','advanced','autoUpdates'),
 define('advanced.updates','Software Updates','advanced','#software-updates','link',{self:true,favoritable:true,keywords:'release download backup restore version changelog'}),
 define('advanced.wisp','Transport Servers','advanced','#wisp-settings','link',{self:true,keywords:'import export bare proxy relay server endpoint connection automatic manual selection cooldown health testing'}),
 define('advanced.scheduling','Request scheduling','advanced','#scheduling-mode-row','link',{self:true,favoritable:true,keywords:'adaptive fixed maximum simultaneous requests concurrency speed performance throughput limit'}),
 define('advanced.transport','Transport Mode','advanced','#transport-mode-row','link',{self:true,favoritable:true,keywords:'Proxy Wisp Bare v3 endpoint'}),
 define('advanced.maxRequests','Maximum simultaneous requests','advanced','[data-request-limit]','link',{keywords:'parallel connection speed limit concurrency requests'}),
 define('advanced.serverList','Server List','advanced','[data-relay-choice=view]','link',{keywords:'show or filter Wisp Bare v3 servers'}),
 define('advanced.relayMode','Connection mode','advanced','#relay-mode-row','link',{self:true,favoritable:true,keywords:'Wisp automatic manual connection'}),
 define('advanced.relayPreferred','Preferred Wisp server','advanced','#relay-preferred-row','link',{self:true,favoritable:true,keywords:'select switch endpoint relay'}),
 define('advanced.relayFallback','Manual relay fallback','advanced','#relay-fallback-row','link',{self:true,favoritable:true,keywords:'automatic recovery stay selected server'}),
 define('advanced.relayCustom','Add custom server','advanced','#relay-add-form','link',{self:true,favoritable:true,keywords:'endpoint wss name relay add'}),
 define('advanced.proxy','Proxy information','advanced','#proxy-info','link',{self:true,keywords:'engine version status transport worker error'}),
 define('advanced.diagnostics','Diagnostics','advanced','#test-connection','diagnostics',{keywords:'test connection network'}),
 define('about.inspiration','Inspiration','about','#credits-inspiration','link',{self:true,keywords:'GUST Nautilus OS'}),
 define('about.scrollbarDesign','Custom Scrollbar Design','about','#credits-scrollbar','link',{self:true,keywords:'cbolson CodePen scrolling curved design inspiration adapted'}),
 define('about.typography','Typography','about','#credits-typography','link',{self:true,keywords:'text typeface SF Pro Apple JetBrains Mono Inter Geist Manrope DM Sans IBM Plex Roboto Open Sans font creators license'}),
 define('about.components','Open-source components','about','#credits-components','link',{self:true,keywords:'source download dependencies licenses libcurl acorn mercury workshop wisp'}),
 define('about.credits','About & Credits','about','.about-identity','link',{self:true,keywords:'VOID III creator JAKZL inspiration GUST Nautilus OS typography licenses source components version SF Pro JetBrains Mono'})
];
const ids=new Set(settingDefinitions.map(item=>item.id));
export function validSettingId(id){return typeof id==='string'&&(ids.has(id)||/^browsing\.engine\.(?:bing|duckduckgo(?:-html)?|google|brave|custom-[a-z\d_-]{1,64})$/i.test(id));}
export function validFavoriteId(id){return validSettingId(id)&&(id.startsWith('browsing.engine.')||isFavoritableSetting(settingDefinitions.find(definition=>definition.id===id)));}
export function definitionsFor(settings){
 const visible=christmasAvailable()?settingDefinitions:settingDefinitions.filter(definition=>definition.id!=='appearance.holidayMode'&&definition.id!=='appearance.holidayIntensity');
 return [...visible,...allSearchEngines(settings.customSearchEngines,settings.searchEngineOverrides).map(engine=>define(`browsing.engine.${engine.value}`,engine.label,'browsing',`[data-managed-engine="${engine.value}"]`,'engine',{self:true,engineId:engine.value,keywords:`search engine enabled edit ${engine.template}`}))];
}

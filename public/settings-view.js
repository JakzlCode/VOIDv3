import {logLimitChoices,unlimitedLogLimit,unlimitedLogWarning} from './log-retention.js';
import {developer,historyLog} from './diagnostics.js';
import {pressOptions} from './setting-definitions.js';
import {updateMarkup,bindUpdates,bindQuickUpdates} from './updater.js';
import {bindAccents} from './components/accent-picker.js';
import {changelogTrigger,openChangelog} from './components/changelog.js';
import {VERSION} from './version.js';
import {bindContextMenuEditor} from './components/context-menu-editor.js';
import {fontManagerMarkup,FontManager} from './components/font-manager.js';
import {fontEvents} from './font-library.js';
import {initializeSettingStarInteraction} from './setting-star-interaction.js';
import {accentPresets} from './accent-presets.js';
import {RelaySettings,relaySettingsMarkup} from './relay-settings.js';
import {LogoSelector} from './components/logo-selector.js';
import {errorInfoMarkup,redactDetails} from './errors.js';
import {fade,setExpanded,reconcileChildren,reducedMotion} from './motion.js';
import {initializeSettingsNavigation} from './settings-navigation.js';
import {tabCloakingControls,TabCloakingSettings} from './tab-cloaking.js';
import {QuickAccess,quickAccessMarkup} from './quick-access.js';
import {definitionsFor,contextMenuOptions} from './setting-definitions.js';
import {BookmarkManager,bookmarkManagerMarkup} from './bookmark-manager.js';
import {privacyControls,PrivacySettings} from './privacy-settings.js';
import {storage} from './persistence.js';
import { settings,updateSettings,safeUrl,isMac,defaultSettings,deleteCustomSearchEngine,setSearchEngineEnabled,restoreSearchEngine,restoreBuiltInSearchEngines,toggleStarredSetting,saveStartupUrl } from './settings.js';
import { applyAppearance,previewAccent } from './appearance.js';
import { fonts,fontDefaults,fontOptions } from './fonts.js';
import { searchEngineOptions,allSearchEngines,searchEnginePresentation } from './search.js';
import {openCustomSearchEngine} from './components/custom-search.js';
import {showModal} from './components/modal.js';
import { shortcutActions,formatBinding,shortcutPresetLabel } from './keys.js';
import { recordShortcut,resetShortcut,resetAllShortcuts,applyShortcutPreset } from './shortcuts.js';
import { Dropdown,paintOptionIcon } from './components/dropdown.js';
import { openColorPicker } from './components/color-picker.js';
import { escapeHtml } from './utils.js';
import { icon } from './icons.js';
import { sliders } from './design-tokens.js';
import {christmasAvailable} from './snowfall.js';
import {syncSliderControl,resetSliderRange} from './slider-control.js';
import {annotateSettings,describeSettings,SettingsSearch,settingsSearchMarkup} from './settings-search.js';
import {logoPath} from './branding.js';
export const sections=[['general','General'],['appearance','Appearance'],['browsing','Browsing'],['shortcuts','Keyboard Shortcuts'],['privacy','Privacy & Data'],['advanced','Advanced'],['about','About & Credits']];
const row=(title,control,note='',keywords='')=>`<div class="setting-row" data-search-keywords="${escapeHtml(keywords)}"><div class="setting-label"><h2>${title}</h2>${note?`<p>${note}</p>`:''}</div><div class="setting-control">${control}</div></div>`;
const toggle=(key,label)=>`<label class="switch"><input type="checkbox" data-toggle="${key}" aria-label="${label}"><span></span></label>`;
const options=items=>items.map(([value,label])=>({value,label}));
const dropdown=id=>`<div data-dropdown="${id}"></div>`;
const sliderMarkup=item=>`<div class="slider-row"><label for="appearance-${item.key}">${item.label}</label><div class="slider-track"><input id="appearance-${item.key}" type="range" min="${item.min}" max="${item.max}" step="${item.step}" data-slider="${item.key}"><i aria-hidden="true"></i></div><output for="appearance-${item.key}" data-slider-value="${item.key}"></output><button class="icon-button" data-reset-slider="${item.key}" aria-label="Reset ${item.label}" data-tooltip="Reset ${item.label}">${icon('reload')}</button></div>`;
const accents=accentPresets.map(item=>item.color);
const blurLabel=()=>settings.appearance.popupBlur?`${settings.appearance.blurIntensity}px`:'Off';
function syncEngineRow(row,next){
 // State changes retain the switch thumb and button nodes so their CSS can interpolate.
 const input=row.querySelector('[data-engine-enabled]'),replacement=next.querySelector('[data-engine-enabled]');
 input.checked=replacement.checked;input.disabled=replacement.disabled;
 for(const name of ['aria-label','title']){const value=replacement.getAttribute(name);value===null?input.removeAttribute(name):input.setAttribute(name,value);}
 for(const button of next.querySelectorAll('[data-custom-search-action]')){
  const current=row.querySelector(`[data-custom-search-action="${button.dataset.customSearchAction}"]`);if(!current)continue;
  current.disabled=button.disabled;
  for(const name of ['aria-label','title']){const value=button.getAttribute(name);value===null?current.removeAttribute(name):current.setAttribute(name,value);}
 }
 const info=row.querySelector('.custom-search-info'),nextInfo=next.querySelector('.custom-search-info');
 if(info.textContent!==nextInfo.textContent)info.replaceChildren(...nextInfo.childNodes);
}
export class SettingsView {
  constructor(root,callbacks){this.root=root;this.callbacks=callbacks;this.dropdowns=[];this.scrollPositions={};
    root.innerHTML=`<div class="settings-layout"><header class="settings-header"><div class="settings-title-row"><h1>Settings</h1>${settingsSearchMarkup()}</div><div class="settings-nav-row"><button class="icon-button settings-nav-scroll" data-settings-scroll="previous" aria-label="Scroll settings sections left" hidden>${icon('back')}</button><nav id="settings-nav" class="settings-nav" aria-label="Settings sections">${sections.map(([id,label])=>`<button data-section="${id}" aria-controls="settings-panel">${label}</button>`).join('')}<span class="settings-indicator" aria-hidden="true"></span></nav><button class="icon-button settings-nav-scroll" data-settings-scroll="next" aria-label="Scroll settings sections right" hidden>${icon('forward')}</button></div></header><section class="settings-panel" id="settings-panel" aria-labelledby="settings-heading"></section></div>`;
    this.fontChange=()=>{if(this.section)this.sync();};fontEvents.addEventListener('change',this.fontChange);
    this.starInteraction=initializeSettingStarInteraction(root.querySelector('.settings-layout'));
    this.sectionNavigation=initializeSettingsNavigation(root.querySelector('.settings-nav-row'),{reducedMotion});
    this.panel=root.querySelector('.settings-panel');
    this.registry=definitionsFor(settings);
    this.search=new SettingsSearch(root.querySelector('.settings-header'),this.registry,entry=>this.locateSetting(entry),{toggleStar:toggleStarredSetting,starred:()=>settings.starredSettings,describe:()=>this.searchDescriptions??=describeSettings(sections,this.registry,section=>this.content(section))});
    this.christmasChange=()=>{
      this.searchDescriptions=null;this.sync();
      if(this.search.input.getAttribute('aria-expanded')==='true')this.search.update();
    };
    document.addEventListener('void-christmas-availability',this.christmasChange);
    this.starClick=event=>{const button=event.target.closest('[data-star-setting]');if(button&&!button.closest('.settings-search-results'))toggleStarredSetting(button.dataset.starSetting);};root.addEventListener('click',this.starClick);
    this.observer=new ResizeObserver(()=>this.indicator());this.observer.observe(root.querySelector('.settings-nav'));
    document.fonts.ready.then(()=>{if(root.isConnected)this.indicator();});
    root.querySelectorAll('[data-section]').forEach(button=>button.onclick=()=>{this.search.dismiss();callbacks.section(button.dataset.section);});
  }
  clearDropdowns(){
    this.closeMenuEditor?.();this.closeMenuEditor=null;this.fontManager?.destroy();this.fontManager=null;this.relaySettings?.destroy();this.relaySettings=null;this.logoSelector?.destroy();this.logoSelector=null;this.quickAccess?.destroy();this.quickAccess=null;this.cloaking?.destroy();this.cloaking=null;this.bookmarkManager=null;this.privacy?.destroy();this.privacy=null;this.dropdowns.forEach(widget=>widget.destroy());this.dropdowns=[];}
  destroy(){this.starInteraction();document.removeEventListener('void-christmas-availability',this.christmasChange);fontEvents.removeEventListener('change',this.fontChange);this.clearDropdowns();this.observer.disconnect();this.sectionNavigation.destroy();this.search.destroy();this.root.removeEventListener('click',this.starClick);clearTimeout(this.highlightTimer);}
  focusSetting(id){const entry=definitionsFor(settings).find(def=>def.id===id);if(entry)this.locateSetting(entry);}
  syncBookmarks(){this.bookmarkManager?.sync();}
  locateSetting(entry){
    this.callbacks.section(entry.section);
    const target=this.panel.querySelector(`[data-setting-key="${entry.key}"]`);if(!target)return;
    this.panel.querySelector('.setting-found')?.classList.remove('setting-found');clearTimeout(this.highlightTimer);
    for(let parent=target;parent&&parent!==this.panel;parent=parent.parentElement){if(parent.hidden)setExpanded(parent,true);if(parent instanceof HTMLDetailsElement&&parent!==target)parent.open=true;}
    target.classList.add('setting-found');
    let controls=target;if(target.matches('.privacy-heading'))controls=target.nextElementSibling;
    const control=controls?.matches('button,input,a[href]')?controls:controls?.querySelector('input:not([type=hidden]),button:not([data-star-setting]),a[href]');
    if(control&&!control.disabled){control.focus({preventScroll:true});}else{target.tabIndex=-1;target.focus({preventScroll:true});}
    const panel=this.panel.getBoundingClientRect(),bounds=target.getBoundingClientRect();this.panel.scrollTop+=bounds.top-panel.top-Math.max(12,(this.panel.clientHeight-bounds.height)/3);
    this.highlightTimer=setTimeout(()=>target.classList.remove('setting-found'),1600);
  }
  indicator(){const selected=this.root.querySelector(`[data-section="${this.section}"]`),line=this.root.querySelector(".settings-indicator");if(selected&&line){line.style.transform=`translateX(${selected.offsetLeft}px)`;line.style.width=`${selected.offsetWidth}px`;}}
  setSection(section){
    if(section===this.section)return;
    if(this.section)this.scrollPositions[this.section]=this.panel.scrollTop;
    this.clearDropdowns();this.lastDiagnosticsMarkup=null;this.section=sections.some(([id])=>id===section)?section:'general';
    this.root.querySelectorAll('[data-section]').forEach(button=>{const selected=button.dataset.section===this.section;button.classList.toggle('selected',selected);if(selected)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
    this.panel.innerHTML=`<h1 id="settings-heading" tabindex="-1">${sections.find(([id])=>id===this.section)[1]}</h1>${this.content()}`;
    annotateSettings(this.panel,this.section,this.registry,settings.starredSettings);
    this.bind();this.sync();this.panel.scrollTop=this.scrollPositions[this.section]||0;this.indicator();fade(this.panel);
    this.sectionNavigation.update();
    const nav=this.root.querySelector('.settings-nav'),button=nav.querySelector('[aria-current]');if(button.offsetLeft<nav.scrollLeft)nav.scrollLeft=button.offsetLeft;else if(button.offsetLeft+button.offsetWidth>nav.scrollLeft+nav.clientWidth)nav.scrollLeft=button.offsetLeft+button.offsetWidth-nav.clientWidth;
  }
  content(section=this.section){
    if(section==='general')return `<section class="settings-group" aria-label="General preferences">${row('On startup',dropdown('startup'),'','restore previous tabs session home startup behavior')}<form class="url-setting" id="home-form" novalidate><label for="home-url">Startup URL</label><div><input id="home-url" type="url" spellcheck="false"><button class="quiet-button">Save</button></div><p class="field-error" role="status"></p></form>${row('New tabs',dropdown('newTab'))}${row('Context Menu Behavior',dropdown('contextMenuBehavior'),'Choose where VOID III opens its custom right-click menu.')}${row('Customize Context Menu','<button type="button" class="quiet-button" id="customize-context-menu" aria-haspopup="dialog">Customize</button>',"Choose which actions appear in VOID III's right-click menus and arrange their order.")}${row('Automatically Open in about:blank',toggle('autoOpenBlank','Automatically Open in about:blank'))}${row('Confirm before closing multiple tabs',toggle('confirmClose','Confirm before closing multiple tabs'))}${row('Confirm Before Closing VOID III',toggle('confirmBeforeLeaving','Confirm Before Closing VOID III'))}${row('Automatically Sync Settings',toggle('autoSyncSettings','Automatically Sync Settings'))}</section>${quickAccessMarkup()}`;
    if(section==='appearance')return `<section class="settings-group"><div class="setting-card"><h2>Theme</h2><div class="theme-grid">${[['purple','Void'],['midnight','Midnight'],['light','Paper']].map(([value,label])=>`<button class="theme-card" data-theme-choice="${value}" aria-pressed="false"><span class="theme-preview theme-${value}"><i class="theme-preview-tab" aria-hidden="true"></i><i class="theme-preview-address" aria-hidden="true"></i><img data-brand="main" data-brand-theme="${value}" src="${logoPath(value)}" alt=""><span class="theme-preview-search" aria-hidden="true"><i></i><b>${icon('arrow')}</b></span></span><span class="theme-name">${label}<span class="theme-check">${icon('check')}</span></span></button>`).join('')}</div></div></section><section class="settings-group" id="logo-settings"><div class="setting-card"><h2>Logo</h2><div data-logo-selector></div></div></section><section class="settings-group"><div class="setting-card"><h2>Accent color</h2><div class="accent-palette">${accents.map(color=>`<button class="accent-swatch" data-accent="${color}" aria-label="${{'#9b6dff':'Purple','#d483b5':'Rose','#6ca8e8':'Blue','#70bba0':'Sage','#ddb46a':'Amber'}[color]} accent" aria-pressed="false"><span class="swatch-check">${icon('check')}</span></button>`).join('')}<span data-custom-accents></span><button class="accent-swatch custom-swatch" id="custom-accent" data-add-accent data-search-title="Custom accent color" aria-label="Add accent color" aria-haspopup="dialog">${icon('plus')}</button></div></div></section><section class="settings-group typography-settings"><h2>Typography</h2>${['font','addressFont'].map(key=>row(key==='font'?'General Font':'Address Bar Font',`${dropdown(key)}<span class="font-default" data-font-default="${key}">Default</span><button class="icon-button" data-reset-font="${key}" aria-label="Reset ${key==='font'?'General Font':'Address Bar Font'}">${icon('reload')}</button>`,'',key==='font'?'interface font typeface typography':'URL address search input font typography')).join('')}${fontManagerMarkup()}</section><section class="settings-group"><h2>Interface</h2><div class="appearance-sliders">${sliders.filter(item=>!item.group&&item.key!=='animationSpeed').map(sliderMarkup).join('')}</div><div class="setting-actions"><button class="quiet-button" id="reset-appearance">Reset Appearance Settings</button></div></section><section class="settings-group"><h2>Motion</h2>${row('Press Feedback Style',dropdown('pressFeedback'))}${row('Reduce motion',toggle('reduceMotion','Reduce motion'))}${sliderMarkup(sliders.find(item=>item.key==='animationSpeed'))}</section><section class="settings-group"><h2>Popups</h2>${row('Blur Background Behind Popups',toggle('popupBlur','Blur Background Behind Popups'),'Blur the background behind centered popup dialogs.')}${sliderMarkup(sliders.find(item=>item.key==='blurIntensity'))}<div class="popup-blur-tools"><div class="popup-blur-preview" role="img" aria-label="Popup blur preview"><div class="popup-blur-sample" aria-hidden="true"><i></i><i></i><i></i></div><div class="popup-blur-example" aria-hidden="true"><div class="popup-blur-card"><span>Preview</span><output data-blur-preview></output></div></div></div><button type="button" class="quiet-button" id="test-popup-blur">Test Popup</button></div></section><section class="settings-group"><h2>Layout</h2>${row('Tab orientation',dropdown('tabsOrientation'),'','layout horizontal vertical')}${row('Show bookmarks bar',toggle('showBookmarks','Show bookmarks bar'))}${row('Bookmarks orientation',dropdown('bookmarksOrientation'),'','layout horizontal vertical favorites')}</section>${tabCloakingControls()}<section class="settings-group" id="scrolling-settings"><h2>Scrolling</h2>${row('Interface Scrollbars',toggle('customScrollbars','Interface Scrollbars'))}${row('Website Scrollbars','<span class="setting-tag">Experimental</span>'+toggle('pageScrollbars','Website Scrollbars'))}<p class="control-note" data-website-scrollbar-notice hidden>Previously enabled website scrollbars were reset to off. Enable them here to keep using them.</p>${row('Elastic Scrolling',toggle('elasticScrolling','Elastic Scrolling'))}${sliders.filter(item=>item.group==='scrolling').map(sliderMarkup).join('')}</section><section class="settings-group" id="appearance-christmas"${christmasAvailable()?'':' hidden'}><h2>Seasonal effects</h2>${row('Christmas Mode',toggle('holidayMode','Christmas Mode'))}${sliders.filter(item=>item.group==='christmas').map(sliderMarkup).join('')}</section><section class="settings-group" id="appearance-sync-section"><h2>Appearance sync</h2><p class="appearance-sync-note">Send appearance to other open VOID III instances once. Your browser may isolate local files.</p><div class="diagnostic-actions"><button type="button" class="quiet-button" id="sync-appearance">Sync Appearance to All Tabs</button></div></section>`;
    if(section==='browsing')return `<section class="settings-group" aria-label="Browsing preferences">${row('Search Engine',dropdown('searchEngine'))}${row('Show Full URL',toggle('showFullUrl','Show Full URL'),'Show the complete website address, including query parameters and fragments, when the address bar is not being edited.')}${row('Search from the address bar',toggle('addressSearch','Search from the address bar'))}${row('Open searches in',dropdown('searchNewTab'))}${row('Open new-window links in tabs',toggle('newWindowTabs','Open new-window links in tabs'))}</section><section class="settings-group" id="search-engines-section" data-search-title="Search Engines" data-search-keywords="add edit delete disable enable hidden restore default custom logo upload search URL template query shortcut"><h2 id="search-engines-heading" tabindex="-1">Search Engines</h2><div class="engine-list-actions"><button class="quiet-button" id="add-custom-search-engine">${icon('plus')}Add Search Engine</button><button class="quiet-button" id="restore-search-engines">Restore Built-In Engines</button></div><div class="custom-search-list" id="custom-search-list" role="list" aria-label="Search engines"></div><p class="field-error" id="search-engine-management-error" role="status"></p><p class="control-note">Search sites may require verification or block proxy requests.</p></section>${bookmarkManagerMarkup()}`;
    if(section==='shortcuts')return `<section class="settings-group" aria-label="Keyboard shortcuts"><div class="shortcut-list">${shortcutActions.map(([id,label])=>`<div class="shortcut-row"><span>${label}</span><button class="key-button" data-record="${id}" aria-label="Change ${label} shortcut"></button><button class="icon-button shortcut-reset" data-reset-shortcut="${id}" aria-label="Reset ${label} shortcut" title="Reset">${icon('reload')}</button></div>`).join('')}</div><div class="shortcut-actions"><button class="quiet-button" id="apply-alt-shortcuts">${shortcutPresetLabel(isMac)}</button><button class="quiet-button" id="reset-shortcuts">Reset all shortcuts</button></div></section>`;
    if(section==='privacy')return `${privacyControls()}${storage.available()?'':'<p class="control-note">Browser storage is unavailable. Changes last only until this file is closed. Export a profile to keep them.</p>'}<section class="settings-group"><div class="data-action"><div><h2>Portable profile</h2><p>Transfer preferences, bookmarks, and tab addresses between this file and the hosted app. Cookies and website storage are excluded.</p></div><div><button class="quiet-button" id="export-profile">Export</button><button class="quiet-button" id="import-profile">Import</button><input id="profile-file" type="file" accept="application/json,.json" hidden></div></div></section><section class="settings-group"><h2>Data management</h2>${row('Save tabs between sessions',toggle('saveSession','Save tabs between sessions'),'Stores open tab addresses on this device.')}<div class="data-action"><div><h2>Navigation history</h2><p>Closes web tabs and removes VOID III navigation history, closed tabs, and saved tab addresses. Host browser history is unaffected.</p></div><button class="quiet-button" id="clear-history">Clear history</button></div><div class="data-action"><div><h2>Website data</h2><p>Closes web tabs and removes proxied cookies and site storage accessible to VOID III. Host browser data is unaffected.</p></div><button class="quiet-button" id="clear-data">Clear site data</button></div><div class="data-action"><div><h2>Browser preferences</h2><p>Resets themes, search, shortcuts, and panic settings. Open tabs and website data stay.</p></div><button class="quiet-button" id="reset-settings">Reset settings</button></div></section>`;
    if(section==='advanced')return `${relaySettingsMarkup()}${updateMarkup(row,toggle)}<section id="log-options" class="settings-group"><h2>Logs</h2>${row('Follow new logs',toggle('logFollow','Follow new logs'))}${row('Maximum Retained Logs',dropdown('logLimit'),'Stored in memory for this session.<span data-log-limit-warning hidden>'+unlimitedLogWarning+'</span>')}</section>${developer?'<section class="settings-group"><h2>Developer</h2>'+row('Verbose transport events','<label class="switch"><input type="checkbox" id="verbose-log"><span></span></label>','This session only.')+'<button class="quiet-button" id="exit-dev">Manage Developer Mode</button></section>':''}<section class="settings-group"><h2>Diagnostics</h2><dl class="proxy-info" id="proxy-info" data-search-title="Proxy information" data-search-keywords="engine version status transport worker errors connection"></dl><div class="diagnostic-actions"><button id="test-connection" class="quiet-button">Test connection</button></div><p id="connection-result" class="control-note" role="status"></p><p class="control-note">Public HTTP/HTTPS destinations only, over TCP ports 80 and 443. Private networks and direct IP addresses are blocked.</p><p class="control-note">Some websites, login flows, media, and browser APIs may not work through the proxy.</p></section>`;
    return `<div class="about-identity"><img data-brand="main" draggable="false" src="${logoPath()}" alt="" width="60" height="60"><div><h2>VOID III</h2><p>Created by JAKZL · Main developer · <span class="about-version"><span data-about-version>Version ${VERSION}</span>${changelogTrigger()}</span></p></div></div><section class="settings-group" id="credits-inspiration"><h2>Inspiration</h2><p>Inspired by <a href="https://github.com/nautilus-os/GUST" target="_blank" rel="noopener noreferrer">GUST</a> — Nautilus OS</p><p>Planned for v1.5.1 · Additional portable formats<br>v1.5.2 · Open local HTML files<br>v1.6 · Rust backend by SupremeWaffle42 (sw42)</p></section><section class="settings-group" id="credits-scrollbar"><h2>Custom Scrollbar Design</h2><p>Inspired by <a href="https://codepen.io/cbolson/pen/vELrOPz" target="_blank" rel="noopener noreferrer">cbolson’s scrollbar design on CodePen</a>. Modified and adapted for VOID III. The SVG track adapts the original geometry; the thumb uses a continuous SVG stroke. Native scrolling and application integration are separate. The scrolling resistance mapping adapts Chromium’s <a href="/licenses/standalone/chromium-overscroll-LICENSE.txt" target="_blank" rel="noopener">BSD-3-Clause</a>. <a href="/licenses/standalone/cbolson-scrollbar-LICENSE.txt" target="_blank" rel="noopener">MIT license</a>.</p></section><section class="settings-group" id="credits-typography"><h2>Typography</h2><div class="font-credits">${fonts.filter(font=>font.value!=='system').map(font=>`<div><span>${font.label} — ${font.author}</span>${font.license?'<span class="control-note">System font</span>':`<a href="/assets/fonts/${font.value==='jetbrains'?'jetbrains-mono':font.value}/LICENSE.txt" target="_blank" rel="noopener">OFL 1.1</a>`}</div>`).join('')}</div><p class="control-note">SF Pro is used when available on the device and is not bundled.</p></section><section class="settings-group" id="credits-components"><h2>Open-source components</h2><div class="component-credits">${['Scramjet, controller & utilities — Mercury Workshop','Epoxy TLS & transport — Mercury Workshop','Wisp — Mercury Workshop'].map(label=>`<div><span>${label}</span><a href="/licenses/AGPL-3.0.txt" target="_blank" rel="noopener">AGPL-3.0</a></div>`).join('')}<div><span>ipaddr.js — whitequark & contributors</span><a href="/licenses/dependencies.md" target="_blank" rel="noopener">MIT</a></div></div><p class="control-note">Product and search icons — Google LLC, Microsoft Corporation, DuckDuckGo, and Brave Software.</p><div class="credit-links"><a class="quiet-button" href="/source.tar.gz" download>Download source ${icon('arrow')}</a><a href="/licenses/dependencies.md" target="_blank" rel="noopener">All component notices</a></div></section>`;
  }
  makeDropdown(id,options,value,onChange,fontPreview=false){const widget=new Dropdown(this.panel.querySelector(`[data-dropdown="${id}"]`),{label:{logLimit:'Maximum Retained Logs',pressFeedback:'Press Feedback Style',startup:'Startup behavior',newTab:'New tab behavior',contextMenuBehavior:'Context Menu Behavior',font:'General Font',addressFont:'Address Bar Font',tabsOrientation:'Tab orientation',bookmarksOrientation:'Bookmarks orientation',searchEngine:'Search Engine',searchNewTab:'Open searches in'}[id],options,value,onChange,fontPreview});widget.setting=id;this.dropdowns.push(widget);}
  bind(){
    const key=this.section;
    if(key==='about')this.panel.querySelector('.version-info').onclick=event=>openChangelog(event.currentTarget);
    if(key==='general'){
      this.closeMenuEditor=bindContextMenuEditor(this.panel.querySelector('#customize-context-menu'));
      this.quickAccess=new QuickAccess(this.panel.querySelector('#quick-access-list'),{...this.callbacks,bindQuickUpdates,bindContextMenuEditor,locate:id=>this.focusSetting(id)});
      this.makeDropdown('startup',options([['homepage','Home'],['newtab','New tab behavior'],['restore','Restore previous tabs'],['home','Startup URL']]),settings.startup,value=>updateSettings({startup:value}));
      this.makeDropdown('newTab',options([['home','Home'],['blank','Blank page']]),settings.newTab,value=>updateSettings({newTab:value}));
      this.makeDropdown('contextMenuBehavior',options(contextMenuOptions),settings.contextMenuBehavior,value=>updateSettings({contextMenuBehavior:value}));
      this.panel.querySelector('#home-form').onsubmit=event=>{event.preventDefault();const form=event.currentTarget;try{saveStartupUrl(form.querySelector('input').value);form.querySelector('.field-error').textContent='Saved.';}catch(error){form.querySelector('.field-error').textContent=error.message;}};
    }
    if(key==='appearance'){
      this.panel.querySelector('#sync-appearance').onclick=async event=>{const button=event.currentTarget;button.disabled=true;try{await this.callbacks.dataAction('sync-appearance');}finally{if(button.isConnected)button.disabled=false;}};
      this.logoSelector=new LogoSelector(this.panel.querySelector('[data-logo-selector]'),{value:settings.appearance.logo,onChange:logo=>updateSettings({appearance:{logo}})});
      this.cloaking=new TabCloakingSettings(this.panel,this.callbacks);
      this.fontManager=new FontManager(this.panel.querySelector('#font-manager'));
      this.makeDropdown('pressFeedback',options(pressOptions),settings.appearance.pressFeedback,pressFeedback=>updateSettings({appearance:{pressFeedback}}));
      for(const key of ['font','addressFont'])this.makeDropdown(key,fontOptions([settings.appearance.font,settings.appearance.addressFont]),settings.appearance[key],value=>updateSettings({appearance:{[key]:value}}),true);
      this.panel.querySelectorAll('[data-reset-font]').forEach(button=>button.onclick=()=>updateSettings({appearance:{[button.dataset.resetFont]:fontDefaults[button.dataset.resetFont]}}));
      for(const key of ['tabsOrientation','bookmarksOrientation'])this.makeDropdown(key,options([['vertical','Vertical'],['horizontal','Horizontal']]),settings[key],value=>updateSettings({[key]:value}));
      this.panel.querySelectorAll('[data-slider]').forEach(input=>{input.oninput=()=>updateSettings({appearance:{[input.dataset.slider]:Number(input.value)}});});
      this.panel.querySelectorAll('[data-reset-slider]').forEach(button=>{const item=sliders.find(item=>item.key===button.dataset.resetSlider);button.dataset.tooltip=`Reset ${item.label} to ${item.default}${item.unit}`;button.onclick=()=>{resetSliderRange(this.panel.querySelector(`[data-slider="${item.key}"]`),item);updateSettings({appearance:{[item.key]:item.default}});};});
      this.panel.querySelector('#test-popup-blur').onclick=()=>showModal({title:'Test Popup',body:`<p>Blur Intensity · ${blurLabel()}</p>`,confirm:'Close',cancel:''});
      this.panel.querySelector('#reset-appearance').onclick=()=>{for(const item of sliders)resetSliderRange(this.panel.querySelector(`[data-slider="${item.key}"]`),item);updateSettings({appearance:defaultSettings().appearance});};
      this.panel.querySelectorAll('[data-theme-choice]').forEach(button=>button.onclick=()=>updateSettings({appearance:{theme:button.dataset.themeChoice}}));
      this.syncAccents=bindAccents(this.panel.querySelector('.accent-palette'));
    }
    if(key==='browsing'){
      this.bookmarkManager=new BookmarkManager(this.panel,{bookmarks:this.callbacks.bookmarks,open:this.callbacks.bookmarkOpen,toast:this.callbacks.toast});
      this.makeDropdown('searchEngine',searchEngineOptions(settings.customSearchEngines,true,settings.searchEngineOverrides),settings.searchEngine,(value,trigger)=>this.callbacks.searchEngine(value,trigger));
      this.makeDropdown('searchNewTab',options([['current','Current tab'],['new','New tab']]),settings.searchNewTab?'new':'current',value=>updateSettings({searchNewTab:value==='new'}));
      this.customSearchMarkup=null;
      this.panel.querySelector('#add-custom-search-engine').onclick=event=>openCustomSearchEngine({anchor:event.currentTarget});
      this.panel.querySelector('#restore-search-engines').onclick=()=>restoreBuiltInSearchEngines();
      const list=this.panel.querySelector('#custom-search-list');
      list.onchange=event=>{const input=event.target.closest('[data-engine-enabled]');if(!input)return;try{setSearchEngineEnabled(input.dataset.engineEnabled,input.checked);}catch(error){input.checked=!input.checked;this.panel.querySelector('#search-engine-management-error').textContent=error.message;}};
      list.onclick=async event=>{
        const button=event.target.closest('[data-custom-search-action]');if(!button)return;
        const engines=allSearchEngines(settings.customSearchEngines,settings.searchEngineOverrides),engine=engines.find(item=>item.value===button.dataset.engineId);if(!engine)return;
        if(button.dataset.customSearchAction==='edit')openCustomSearchEngine({engine,anchor:button});
        else if(button.dataset.customSearchAction==='default')this.callbacks.searchEngine(engine.value);
        else if(button.dataset.customSearchAction==='restore')restoreSearchEngine(engine.value);
        else if(button.dataset.customSearchAction==='delete'){
          const fallback=engines.find(item=>item.enabled&&item.value!==engine.value);
          if(!fallback&&engine.enabled){this.panel.querySelector('#search-engine-management-error').textContent='Keep at least one search engine enabled.';return;}
          if(await showModal({title:'Delete search engine?',body:`<p>Remove ${escapeHtml(engine.label)} from VOID III?${settings.searchEngine===engine.value?` ${escapeHtml(fallback.label)} will become the default search engine.`:''}</p>`,confirm:'Delete',danger:true})){
            try{deleteCustomSearchEngine(engine.value);this.panel.querySelector('#add-custom-search-engine')?.focus();}catch(error){this.panel.querySelector('#search-engine-management-error').textContent=error.message;}
          }
        }
      };
    }
    this.panel.querySelectorAll('[data-toggle]').forEach(input=>input.onchange=()=>{
      const key=input.dataset.toggle;
      if(key==='reduceMotion')updateSettings({appearance:{motion:!input.checked}});
      else if(['customScrollbars','pageScrollbars','elasticScrolling','popupBlur','holidayMode'].includes(key))updateSettings({appearance:{[key]:input.checked}});
      else updateSettings({[key]:input.checked});
    });
    if(key==='shortcuts'){
      this.panel.querySelectorAll('[data-record]').forEach(button=>button.onclick=()=>recordShortcut(button.dataset.record,reserved=>{if(reserved)this.callbacks.toast('Saved. This shortcut may be reserved by the host browser.');}));
      this.panel.querySelectorAll('[data-reset-shortcut]').forEach(button=>button.onclick=()=>resetShortcut(button.dataset.resetShortcut));
      this.panel.querySelector('#reset-shortcuts').onclick=()=>resetAllShortcuts();
      this.panel.querySelector('#apply-alt-shortcuts').onclick=()=>applyShortcutPreset();

    }
    if(key==='privacy'){this.privacy=new PrivacySettings(this.panel,this.callbacks);this.panel.querySelector('#export-profile').onclick=()=>this.callbacks.dataAction('export-profile');const file=this.panel.querySelector('#profile-file');this.panel.querySelector('#import-profile').onclick=()=>file.click();file.onchange=()=>{if(file.files[0])this.callbacks.dataAction('import-profile',file.files[0]);file.value='';};}
    if(key==='privacy')for(const id of ['clear-history','clear-data','reset-settings'])this.panel.querySelector(`#${id}`).onclick=()=>this.callbacks.dataAction(id);
    if(key==='advanced'){
      bindUpdates(this.panel);
      this.makeDropdown('logLimit',options(logLimitChoices(settings.logLimit)),settings.logLimit,logLimit=>updateSettings({logLimit}));
      if(developer){
       const input=this.panel.querySelector('#verbose-log');input.checked=!!historyLog.verbose;
       input.onchange=()=>historyLog.verbose=input.checked;
       this.panel.querySelector('#exit-dev').onclick=()=>document.querySelector('#dev-mode').click();
      }
      this.relaySettings=new RelaySettings(this.panel.querySelector('#wisp-settings'),{snapshot:()=>this.callbacks.proxyInfo().relays,action:this.callbacks.relayAction,toast:this.callbacks.toast});
      this.panel.querySelector('#test-connection').onclick=()=>this.callbacks.diagnose();
    }
  }
  sync(){
    this.logoSelector?.setValue(settings.appearance.logo);
    const christmas=this.panel.querySelector('#appearance-christmas');
    if(christmas)christmas.hidden=!christmasAvailable();
    this.fontManager?.sync();
    const notice=this.panel.querySelector('[data-website-scrollbar-notice]');if(notice)notice.hidden=!settings.appearance.pageScrollbarsReviewNeeded;
    this.privacy?.sync();this.cloaking?.sync();this.quickAccess?.sync();this.bookmarkManager?.sync();
    for(const widget of this.dropdowns){const key=widget.setting;if(['font','addressFont'].includes(key))widget.setOptions(fontOptions([settings.appearance.font,settings.appearance.addressFont]));if(key==='logLimit')widget.setOptions(options(logLimitChoices(settings.logLimit)));if(key==='searchEngine')widget.setOptions(searchEngineOptions(settings.customSearchEngines,true,settings.searchEngineOverrides));widget.setValue(['pressFeedback','font','addressFont'].includes(key)?settings.appearance[key]:key==='searchNewTab'?settings.searchNewTab?'new':'current':settings[key]);}
    const list=this.panel.querySelector('#custom-search-list');
    if(list){
      const engines=allSearchEngines(settings.customSearchEngines,settings.searchEngineOverrides),enabledCount=engines.filter(engine=>engine.enabled).length;
      const markup=engines.map(engine=>`<div class="search-engine-item ${engine.builtin?'builtin-search-item':'custom-search-item'}" role="listitem" data-managed-engine="${escapeHtml(engine.value)}" data-enabled="${engine.enabled}"><span class="dropdown-icon engine-list-icon" data-engine-icon="${escapeHtml(engine.value)}" aria-hidden="true"></span><div class="custom-search-info"><h3>${escapeHtml(engine.label)}${settings.searchEngine===engine.value?'<span class="engine-default">Default</span>':''}</h3><code>${escapeHtml(engine.template)}</code>${engine.note?`<p class="control-note">${escapeHtml(engine.note)}</p>`:''}${engine.shortcut?`<span class="control-note">@${escapeHtml(engine.shortcut)}</span>`:''}</div><div class="custom-search-actions"><label class="switch"><input type="checkbox" data-engine-enabled="${escapeHtml(engine.value)}" aria-label="Enable ${escapeHtml(engine.label)}" ${engine.enabled?'checked':''} ${engine.enabled&&enabledCount===1?'disabled title="Enable another engine first"':''}><span></span></label><button class="quiet-button" data-custom-search-action="default" data-engine-id="${escapeHtml(engine.value)}" aria-label="Set ${escapeHtml(engine.label)} as default" ${!engine.enabled||settings.searchEngine===engine.value?'disabled':''}>Set default</button><button class="quiet-button" data-custom-search-action="edit" data-engine-id="${escapeHtml(engine.value)}" aria-label="Edit ${escapeHtml(engine.label)}">Edit</button>${engine.builtin?`<button class="quiet-button" data-custom-search-action="restore" data-engine-id="${escapeHtml(engine.value)}" aria-label="Restore default ${escapeHtml(engine.label)}">Restore Default</button>`:`<button class="icon-button" data-custom-search-action="delete" data-engine-id="${escapeHtml(engine.value)}" aria-label="Delete ${escapeHtml(engine.label)}" ${engine.enabled&&enabledCount===1?'disabled title="Enable another engine first"':''}>${icon('close')}</button>`}</div></div>`).join('');
      const fingerprints=JSON.stringify(engines.map(engine=>searchEnginePresentation(engine).icon));
      if(markup!==this.customSearchMarkup||fingerprints!==this.customSearchIcons){const focused=document.activeElement,key=focused?.dataset.engineEnabled,action=focused?.dataset.customSearchAction,id=focused?.dataset.engineId;reconcileChildren(list,markup,'data-managed-engine',{update:syncEngineRow,animateUpdates:false});this.customSearchMarkup=markup;this.customSearchIcons=fingerprints;for(const engine of engines){const host=list.querySelector(`[data-engine-icon="${engine.value}"]`),presentation=searchEnginePresentation(engine),signature=JSON.stringify(presentation);if(host.dataset.presentation!==signature){paintOptionIcon(host,presentation);host.dataset.presentation=signature;}}if(key)list.querySelector(`[data-engine-enabled="${key}"]`)?.focus({preventScroll:true});else if(action&&id)list.querySelector(`[data-custom-search-action="${action}"][data-engine-id="${id}"]`)?.focus({preventScroll:true});}
    }
    const logWarning=this.panel.querySelector('[data-log-limit-warning]');
    if(logWarning)logWarning.hidden=settings.logLimit!==unlimitedLogLimit;
    this.panel.querySelectorAll('[data-toggle]').forEach(input=>{const key=input.dataset.toggle;input.checked=key==='reduceMotion'?!settings.appearance.motion:['customScrollbars','pageScrollbars','elasticScrolling','popupBlur','holidayMode'].includes(key)?settings.appearance[key]:settings[key];});
    this.panel.querySelectorAll('[data-theme-choice]').forEach(button=>{const selected=button.dataset.themeChoice===settings.appearance.theme;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));});
    if(this.section==='appearance')this.syncAccents?.();
    this.panel.querySelectorAll('[data-font-default]').forEach(label=>label.hidden=settings.appearance[label.dataset.fontDefault]!==fontDefaults[label.dataset.fontDefault]);
    const home=this.panel.querySelector('#home-form');if(home){setExpanded(home,settings.startup==='home');if(document.activeElement!==home.querySelector('input'))home.querySelector('input').value=settings.homeUrl;}
    const panic=this.panel.querySelector('#panic-url');if(panic&&document.activeElement!==panic)panic.value=settings.panic.url;
    this.panel.querySelectorAll('[data-record]').forEach(button=>button.textContent=formatBinding(settings.shortcuts[button.dataset.record],isMac));
    for(const item of sliders){const input=this.panel.querySelector(`[data-slider="${item.key}"]`);if(input)syncSliderControl(input,this.panel.querySelector(`[data-slider-value="${item.key}"]`),item,settings.appearance[item.key]);}
    const blur=this.panel.querySelector('[data-blur-preview]');
    if(blur){
      blur.textContent=blurLabel();blur.closest('[role=img]').setAttribute('aria-label',`Popup blur preview, ${blurLabel()}`);
      this.panel.querySelector('[data-slider=blurIntensity]').closest('.slider-row').hidden=!settings.appearance.popupBlur;
    }
    this.registry=definitionsFor(settings);this.search.sync(this.registry);annotateSettings(this.panel,this.section,this.registry,settings.starredSettings);
    this.indicator();this.updateDiagnostics();
  }
  updateDiagnostics(){
    this.quickAccess?.relay?.sync();
    if(this.section!=='advanced')return;
    const info=this.callbacks.proxyInfo();this.relaySettings?.sync(info.relays);
    const markup=[['Application version',VERSION],['Engine',info.engine||(globalThis.__VOID_STANDALONE__?'Standalone document proxy':'Scramjet')],['Engine version',info.version||(info.status==='Unavailable'?'Unavailable':'Connecting…')],['Status',info.status],['Transport',info.transport||(globalThis.__VOID_STANDALONE__?'libcurl / public Wisp':'Epoxy / Wisp')],['Worker',info.worker||(globalThis.__VOID_STANDALONE__?'Not required for standalone files':'Starting')],['Last proxy error',info.lastError||'None']].map(([label,value])=>`<div><dt>${label}</dt><dd>${label==='Last proxy error'&&info.lastError?`${escapeHtml(redactDetails(value))} ${errorInfoMarkup(info.lastFailure||{message:info.lastError})}`:escapeHtml(value)}</dd></div>`).join('');
    const infoNode=this.panel.querySelector('#proxy-info');if(markup!==this.lastDiagnosticsMarkup){infoNode.innerHTML=markup;this.lastDiagnosticsMarkup=markup;}
    this.panel.querySelector('#test-connection').disabled=!(info.canDiagnose??info.status==='Ready')||info.testing;
    const result=this.panel.querySelector('#connection-result'),text=info.testing?'Testing through the proxy…':info.testResult||'';
    if(result.textContent!==text)result.textContent=text;
  }
}

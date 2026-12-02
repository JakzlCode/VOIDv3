import {normalizeTabAudio} from './tab-audio.js';
import { storage } from './persistence.js';
import { isInternal, webDestination, pageTitle, internalRoute, isSettings } from './utils.js';
import {safeSiteIcon,siteOrigin} from './site-icons.js';
import {tabHistory} from './tab-history.js';

export class TabManager {
  tabs = [];
  activeId = null;
  closed = [];
  constructor({ restore = false } = {}) {
    const saved = restore ? storage.read('tabs', null) : null;
    if (Array.isArray(saved?.tabs)) {
      const restored=saved.tabs.slice(0,30).map(row=>{
        const url=isInternal(row?.url)?internalRoute(row.url):webDestination(row?.url);
        if(!url)return null;
        const tab=this.create(url,false);
        this.restoreMetadata(tab,row);
        return {tab,url};
      });
      const active=restored[saved.activeIndex];
      if(active&&isSettings(active.url))active.tab.url=active.url;
      this.activeId=active?.tab.id||this.tabs[0]?.id;

    }
    if (!this.tabs.length) this.create();
  }
  get websiteCount() { return this.tabs.filter(tab => !tab.home && webDestination(tab.url)).length; }
  get active() { return this.tabs.find(tab => tab.id === this.activeId); }
  create(url = 'void://home', activate = true) {
    url = internalRoute(url);
    const settingsTab=isSettings(url)&&this.tabs.find(tab=>isSettings(tab.url));
    if(settingsTab){
      if(activate)this.activeId=settingsTab.id;
      return settingsTab;
    }
    const tab = { id: crypto.randomUUID(), url, title: pageTitle(url), history: [], index: -1,
      audio:normalizeTabAudio(),audioActive:false,audioLimited:false,home: isInternal(url), loading: false, error: null, initialized: isInternal(url),favicon:null,faviconOrigin:null };
    this.tabs.push(tab);
    if (activate || !this.activeId) this.activeId = tab.id;
    return tab;
  }
  close(id, remember = true) {
    const index = this.tabs.findIndex(tab => tab.id === id);
    if (index < 0) return;
    this.tabs[index].closed=true;
    if (remember) {
      this.closed.push({...this.snapshotTab(this.tabs[index],true),position:index});
      if(this.closed.length>20)this.closed.shift();
    }
    this.tabs.splice(index, 1);
    if (this.activeId === id) this.activeId = this.tabs[Math.min(index, this.tabs.length - 1)]?.id;
    if (!this.tabs.length) this.create();
  }
  openSettings(url){
    const tab=this.create(url);
    Object.assign(tab,{url,title:'Settings',home:true,requestedUrl:null,error:null,loading:false,remoteStatus:0,initialized:true});
    return tab;
  }
  snapshotTab(tab,includeHistory=false){
    const {url,title,audio,favicon,faviconOrigin}=tab;
    const icon=faviconOrigin&&faviconOrigin===siteOrigin(url)&&safeSiteIcon(favicon);
    const history=includeHistory&&tabHistory(tab.history,tab.index,url);
    return {url,audio:normalizeTabAudio(audio),...(includeHistory?{title,restoreHistory:history||null}:{}),...(icon?{favicon:icon}:{})};
  }
  snapshot(includeHistory=false){
    return {tabs:this.tabs.map(tab=>this.snapshotTab(tab,includeHistory)),activeIndex:this.tabs.findIndex(tab=>tab.id===this.activeId)};
  }
  restoreMetadata(tab,saved){
    if(typeof saved.title==='string')tab.restoredTitle=tab.title=saved.title.slice(0,160);
    tab.audio=normalizeTabAudio(saved.audio);
    tab.favicon=siteOrigin(tab.url)?safeSiteIcon(saved.favicon):null;
    tab.faviconOrigin=tab.favicon?siteOrigin(tab.url):null;
    if(saved.restoreHistory)tab.restoreHistory=tabHistory(saved.restoreHistory.addresses,saved.restoreHistory.index,tab.url);
    return tab;
  }
  save(enabled) {
    if(enabled)storage.write('tabs',this.snapshot());
  }
  duplicate(source=this.active){
    if(!source||!this.tabs.includes(source)||!webDestination(source.url)||isInternal(source.url))return null;
    const duplicate=this.restoreMetadata(this.create(source.url),this.snapshotTab(source,true));
    this.move(duplicate.id,this.tabs.indexOf(source)+1);
    return duplicate;
  }
  reopen() {
    const saved=this.closed.pop();
    if(!saved)return null;
    const existing=isSettings(saved.url)&&this.tabs.find(tab=>isSettings(tab.url));
    if(existing){this.activeId=existing.id;return existing;}
    const tab=this.restoreMetadata(this.create(saved.url),saved);
    if(Number.isInteger(saved.position))this.move(tab.id,saved.position);
    return tab;
  }
  move(id,index){const from=this.tabs.findIndex(tab=>tab.id===id);if(from<0)return;const [tab]=this.tabs.splice(from,1);this.tabs.splice(Math.max(0,Math.min(this.tabs.length,index)),0,tab);}
}

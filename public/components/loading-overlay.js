import {show as showElement,hide as hideElement} from '../motion.js';
import {updateBranding} from '../branding.js';
export class LoadingOverlay {
 constructor(viewport,{onTimeout,timeout=50000}={}){
  this.viewport=viewport;this.onTimeout=onTimeout;this.timeout=timeout;
  this.element=document.createElement('div');this.element.id='loading-overlay';this.element.className='loading-overlay';this.element.hidden=true;
  this.element.setAttribute('role','status');this.element.setAttribute('aria-live','polite');
  this.element.innerHTML='<div class="loading-readout"><span class="loading-orbit" aria-hidden="true"><img data-brand="loading" alt=""></span><span class="loading-stage"></span><span class="loading-host"></span></div>';
  viewport.append(this.element);updateBranding(this.element);
 }
 update(tab,{connected=true,phase,error=false}={}){
  const internal=!/^https?:/.test(tab.url),ready=['ready','stopped','error'].includes(tab.loadStage);
  const show=!internal&&!tab.home&&tab.loading&&!ready&&!tab.error&&!error;
  if(!show){this.clear();this.visible(false);this.viewport.setAttribute('aria-busy','false');return;}
  const key=`${tab.id}:${tab.loadStarted||0}:${tab.url}`;
  if(this.key!==key){this.clear();this.key=key;this.timer=setTimeout(()=>{this.clear();this.visible(false);this.viewport.setAttribute('aria-busy','false');this.onTimeout?.(tab.id);},this.timeout);}
  const stage=connected?(tab.loadStage==='rendering'?'Rendering':'Loading'):'Connecting';
  const caption=connected?stage:{initializing:'Initializing the proxy…',validating:'Validating Wisp relay…',retry:'Reconnecting to Wisp relay…'}[phase]||'Connecting to Wisp relay…';
  let host='';try{host=new URL(tab.url).hostname;}catch{}
  this.element.dataset.stage=stage.toLowerCase();this.element.dataset.loadingTabId=tab.id;
  this.element.querySelector('.loading-stage').textContent=caption;
  this.element.querySelector('.loading-host').textContent=connected?host:'Your website will load when the relay is ready.';
  this.visible(true);this.viewport.setAttribute('aria-busy','true');
 }
 visible(show){
  if(this.shown===show)return;this.shown=show;
  this.element.style.pointerEvents=show?'auto':'none';
  if(show)showElement(this.element,'menu',true);else hideElement(this.element,'menu',true);
 }
 clear(){clearTimeout(this.timer);this.timer=null;this.key=null;}
 destroy(){this.clear();this.element.remove();this.viewport.removeAttribute('aria-busy');}
}

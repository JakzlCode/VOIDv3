import {describeFailure,displayAddress,errorInfoMarkup} from './errors.js';
import { escapeHtml } from './utils.js';
import { icon } from './icons.js';
import { bookmarkMarkup } from './bookmark-view.js';
import {logoPath} from './branding.js';
export function newTabPage({blank=false,bookmarks=[]}={}){
  if(blank)return '<div class="blank-newtab" aria-label="Blank new tab"></div>';
  return `<div class="newtab-page"><div class="newtab-content"><img class="homepage-logo" draggable="false" data-brand="main" src="${logoPath()}" alt="VOID III symbol" width="94" height="94"><h1>VOID III</h1><div class="start-row"><div id="start-engine"></div><form id="start-form" class="start-search"><input id="start-input" aria-label="Search the web or enter a URL" placeholder="Search or enter a URL" autocomplete="off" spellcheck="false"><button type="submit" aria-label="Start browsing">${icon('arrow')}</button></form></div><nav class="home-bookmarks" aria-label="Home bookmarks">${bookmarkMarkup(bookmarks)}</nav></div></div>`;
}
export function errorPage(url,failure,{responseAvailable=false,developer=false}={}){
 const description=describeFailure(failure,url);
 return `<div class="error-content"><div class="error-symbol" aria-hidden="true">${icon('info')}</div><h1>${escapeHtml(description.title)}</h1><p class="error-summary">${escapeHtml(description.summary)}</p>${description.addressHint?`<p class="error-address-hint">${escapeHtml(description.addressHint)}</p>${description.addressHintDetail?`<p class="error-hint-detail">${escapeHtml(description.addressHintDetail)}</p>`:''}`:''}<div class="error-url">${escapeHtml(displayAddress(url))}</div>${errorInfoMarkup(failure,url,{label:description.label})}<div class="error-actions"><button id="retry" class="primary-button">${icon('reload')}Retry</button>${['relay','relay-timeout','transport','offline','queue-timeout'].includes(failure.kind)?'<button class="quiet-button" id="error-relay-settings">Open Advanced Settings</button>':''}<button id="error-edit-address" class="quiet-button">Edit Address</button><button id="error-new-tab" class="quiet-button">New tab</button></div>${responseAvailable?'<button id="error-view-response" class="error-response">View Website Response</button>':''}${developer?'<button class="error-response" data-open-log>Open Logs</button>':''}</div>`;
}

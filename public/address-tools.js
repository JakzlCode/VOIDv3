import {icon} from './icons.js';
export class AddressTools {
 constructor(form,{expanded=true,onChange,onCollapse=()=>{}}={}){this.form=form;this.group=form.querySelector('#address-tools-group');this.toggle=form.querySelector('#address-tools-toggle');this.onCollapse=onCollapse;this.toggle.onclick=event=>{event.preventDefault();const next=!this.expanded;this.sync(next);onChange?.(next);};this.sync(expanded);}
 sync(expanded){expanded=expanded!==false;if(!expanded&&this.group.contains(this.form.ownerDocument.activeElement))this.toggle.focus();if(this.expanded===true&&!expanded)this.onCollapse();this.expanded=expanded;this.form.dataset.toolsExpanded=String(expanded);this.group.inert=!expanded;this.group.setAttribute('aria-hidden',String(!expanded));this.toggle.setAttribute('aria-expanded',String(expanded));this.toggle.setAttribute('aria-label',expanded?'Collapse address bar controls':'Expand address bar controls');this.toggle.dataset.tooltip=expanded?'Collapse controls':'Expand controls';this.toggle.innerHTML=icon('handle');}
 destroy(){this.toggle.onclick=null;}
}
// Use the manager's editor; opening/cancelling never mutates the bookmark store.
export function openPageBookmark(bookmarks,tab,{edit,anchor,toast}={}){if(!/^https?:\/\//i.test(tab?.url||''))throw new Error('Open a website to bookmark it.');return edit({bookmarks,item:bookmarks.find(tab.url),initial:{url:tab.url,title:tab.title,detectedIcon:tab.favicon},anchor,toast});}

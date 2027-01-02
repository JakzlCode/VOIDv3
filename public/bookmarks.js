import {storage} from './persistence.js';
import {webDestination} from './utils.js';
import {safeSiteIcon,siteOrigin} from './site-icons.js';
export function bookmarkDestination(input){
 if(typeof input!=='string')return null;
 const value=input.trim();if(/^https?:/i.test(value))return webDestination(value);
 const address=value.startsWith('//')?value.slice(2):value;
 if(!/^(?:localhost|(?:[\p{L}\d-]+\.)+[\p{L}\d-]+|\[[\da-f:]+\])(?::\d+)?(?:[/?#]|$)/iu.test(address))return null;
 return webDestination('https://'+address);
}
export function normalizeBookmarks(value){
 const ids=new Set();return (Array.isArray(value)?value:[]).filter(item=>webDestination(item?.url)).slice(0,100).map(item=>{
  const id=typeof item.id==='string'&&/^[a-z\d_-]{1,80}$/i.test(item.id)&&!ids.has(item.id)?item.id:crypto.randomUUID();ids.add(id);
  const iconData=safeSiteIcon(item.iconData),iconUrl=webDestination(item.iconUrl),detectedIcon=safeSiteIcon(item.detectedIcon);
  return {id,url:webDestination(item.url),title:String(item.title||new URL(item.url).hostname).slice(0,100),autoIcon:item.autoIcon!==false,...(iconData?{iconData}:{}),...(iconUrl?{iconUrl}:{}),...(detectedIcon?{detectedIcon}:{})};
 });
}
export const bookmarkIconSource=item=>item.autoIcon===false?null:safeSiteIcon(item.iconData)||webDestination(item.iconUrl)||safeSiteIcon(item.detectedIcon);
export class Bookmarks extends EventTarget {
 constructor(){super();this.items=normalizeBookmarks(storage.read('bookmarks',[]));}
 save(next,{optional=false}={}){const saved=storage.write('bookmarks',next);this.items=next;this.dispatchEvent(new Event('change'));if(!saved&&!optional)throw new Error('Bookmark changed for this session. Browser storage is unavailable; export a profile to keep it.');}
 find(url){const address=bookmarkDestination(url);return this.items.find(item=>item.url===address);}
 add(url,title,look={}){url=bookmarkDestination(url);if(!url)throw new Error('Enter a website address, such as example.com, without embedded credentials.');if(this.find(url))return this.find(url);if(this.items.length>=100)throw new Error('The bookmarks limit is 100.');const item=normalizeBookmarks([{id:crypto.randomUUID(),url,title,...look}])[0];this.save([...this.items,item]);return item;}
 edit(id,value){const index=this.items.findIndex(item=>item.id===id);if(index<0)throw new Error('This bookmark no longer exists.');const url=bookmarkDestination(value.url);if(!url)throw new Error('Enter a website address, such as example.com, without embedded credentials.');const duplicate=this.find(url);if(duplicate&&duplicate.id!==id)throw new Error('A bookmark already uses that URL.');const item=normalizeBookmarks([{...this.items[index],...value,...(url!==this.items[index].url?{detectedIcon:null}:{}),id,url}])[0];this.save(this.items.map((entry,i)=>i===index?item:entry));return item;}
 // The example homepage has no fallback favicon. Keep explicit icons and page discovery.
 iconRequests({background=false}={}){return this.items.filter(item=>
  !(background&&/^https?:\/\/example\.com\/(?:[?#]|$)/i.test(item.url))&&item.autoIcon!==false&&!bookmarkIconSource(item)).map(({id,url})=>({id,url}));}
 cacheIcon(id,url,data){
  const image=safeSiteIcon(data),address=webDestination(url),item=this.items.find(item=>item.id===id);
  if(!image||!item||item.url!==address||item.autoIcon===false||item.iconData||item.iconUrl||item.detectedIcon===image)return false;
  this.save(this.items.map(entry=>entry===item?{...item,detectedIcon:image}:entry),{optional:true});return true;
 }
 cachePageIcon(url,data){
  const origin=siteOrigin(url),image=safeSiteIcon(data);if(!origin||!image)return false;
  let changed=false;const next=this.items.map(item=>{
   if(siteOrigin(item.url)!==origin||item.autoIcon===false||item.iconData||item.iconUrl||item.detectedIcon===image)return item;
   changed=true;return {...item,detectedIcon:image};
  });
  if(changed)this.save(next,{optional:true});return changed;
 }
 remove(id){this.save(this.items.filter(item=>item.id!==id));}
 move(id,index){const from=this.items.findIndex(item=>item.id===id);if(from<0)return;const next=[...this.items],[item]=next.splice(from,1);next.splice(Math.max(0,Math.min(index,next.length)),0,item);this.save(next);}
}

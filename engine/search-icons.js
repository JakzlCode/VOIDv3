// Custom engine icons share the bounded, cancellable image pipeline used by page tabs.
export class SearchIcons {
 constructor(icons){this.icons=icons;this.scopes=new Map();}
 reconcile(entries=[]){
  const wanted=new Map();
  for(const entry of Array.isArray(entries)?entries.slice(0,28):[]){
   if(!/^(?:custom-[a-z\d_-]{1,64}|bing|duckduckgo|google|brave)$/i.test(entry?.id||''))continue;
   let url;try{url=new URL(entry.url);}catch{continue;}
   if(!['https:','http:'].includes(url.protocol)||url.username||url.password||!this.icons.validate(url.href))continue;
   const iconUrl=typeof entry.iconUrl==='string'&&entry.iconUrl.length<=2048?entry.iconUrl:'';
   wanted.set(entry.id,{url:url.origin+'/',iconUrl});
  }
  for(const [id,scope] of this.scopes)if(!wanted.has(id)||scope.key!==JSON.stringify(wanted.get(id))){this.icons.cancel(scope);this.scopes.delete(id);}
  for(const [id,entry] of wanted){if(this.scopes.has(id))continue;const scope={searchEngineId:id,key:JSON.stringify(entry),url:entry.url};this.scopes.set(id,scope);this.icons.begin(scope,entry.url,undefined,`search:${scope.key}`);this.icons.discover(scope,entry.iconUrl?[entry.iconUrl]:[]);}
 }
 clear(){for(const scope of this.scopes.values())this.icons.cancel(scope);this.scopes.clear();}
}

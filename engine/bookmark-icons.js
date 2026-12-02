// Bookmarks reuse the proxy's bounded, cached and cancellable website-icon loader.
export class BookmarkIcons {
 constructor(icons){this.icons=icons;this.scopes=new Map();}
 reconcile(entries=[]){
  const wanted=new Map();
  for(const entry of Array.isArray(entries)?entries.slice(0,100):[]){
   if(!/^[a-z\d_-]{1,80}$/i.test(entry?.id||''))continue;
   let url;try{url=new URL(entry.url);}catch{continue;}
   if(!['https:','http:'].includes(url.protocol)||url.username||url.password||!this.icons.validate(url.href))continue;
   wanted.set(entry.id,url.href);
  }
  for(const [id,scope] of this.scopes)if(wanted.get(id)!==scope.url){this.icons.cancel(scope);this.scopes.delete(id);}
  for(const [id,url] of wanted){
   if(this.scopes.has(id))continue;
   const scope={bookmarkId:id,url};this.scopes.set(id,scope);
   this.icons.begin(scope,url);this.icons.discover(scope);
  }
 }
 clear(){for(const scope of this.scopes.values())this.icons.cancel(scope);this.scopes.clear();}
}

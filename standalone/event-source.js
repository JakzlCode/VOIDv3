// Serialized inside the existing opaque page. Only the page's filtered Fetch
// bridge handles cookies, redirects, cancellation and cross-origin checks.
export function eventSourceClass(fetchPage,absolute){
 const limits={CONNECTING:0,OPEN:1,CLOSED:2};
 class PageEventSource extends EventTarget{
  #abort;#timer;#id='';#delay=3000;#state=0;#url;#credentials;
  get readyState(){return this.#state}
  get url(){return this.#url}
  get withCredentials(){return this.#credentials}
  constructor(value,options={}){
   super();
   const url=new URL(absolute(String(value)));
   if(!/^https?:$/.test(url.protocol)||url.username||url.password)throw new DOMException('Invalid event stream URL','SyntaxError');
   this.#url=url.href;this.#credentials=!!options?.withCredentials;
   this.#connect();
  }
  close(){this.#state=2;clearTimeout(this.#timer);this.#abort?.abort()}
  #emit(event){
   this.dispatchEvent(event);
   if(['open','error','message'].includes(event.type)&&typeof this['on'+event.type]==='function'){
    try{this['on'+event.type](event)}catch(e){queueMicrotask(()=>{throw e})}
   }
  }
  async #connect(){
   const controller=this.#abort=new AbortController(),headers={Accept:'text/event-stream'};
   if(this.#id)headers['Last-Event-ID']=this.#id;
   let reader,terminal=false;
   try{
    const r=await fetchPage(this.url,{headers,signal:controller.signal,credentials:this.withCredentials?'include':'same-origin',cache:'no-store'});
    if(controller.signal.aborted)return;
    if(r.status!==200||!/^text\/event-stream\s*(;|$)/i.test(r.headers.get('content-type')||'')||!r.body){
     terminal=true;controller.abort();return;
    }
    const origin=new URL(r.url).origin,decoder=new TextDecoder();
    reader=r.body.getReader();this.#state=1;this.#emit(new Event('open'));
    let buffer='',data='',type='',skipLF=false,id=this.#id;
    const line=s=>{
     if(!s){
      this.#id=id;
      if(data)this.#emit(new MessageEvent(type||'message',{origin,lastEventId:id,data:data.slice(0,-1)}));
      type=data='';return;
     }
     const i=s.indexOf(':'),field=i<0?s:s.slice(0,i),value=i<0?'':s.slice(i+1).replace(/^ /,'');
     if(field==='data')data+=value+'\n';
     if(field==='event')type=value;
     if(field==='id'&&!value.includes('\0')&&value.length<=1024)id=value;
     if(field==='retry'&&/^\d+$/.test(value))this.#delay=Math.min(2147483647,Math.max(500,Number(value)));
    };
    while(!controller.signal.aborted){
     const {done,value}=await reader.read();if(done)break;
     const text=decoder.decode(value,{stream:true});
     for(let i=0;i<text.length&&!controller.signal.aborted;i++){
      const ch=text[i];
      if(skipLF){skipLF=false;if(ch==='\n')continue}
      if(ch==='\r'||ch==='\n'){line(buffer);buffer='';skipLF=ch==='\r'}
      else buffer+=ch;
      if(data.length+buffer.length>1048576){terminal=true;controller.abort();return}
     }
    }
   }catch{if(!reader)terminal=true}
   finally{
    reader?.releaseLock();
    if(this.#state!==2){
     this.#state=terminal?2:0;this.#emit(new Event('error'));
     if(!this.#state)this.#timer=setTimeout(()=>this.#connect(),this.#delay);
    }
   }
  }
 }
 Object.assign(PageEventSource,limits);Object.assign(PageEventSource.prototype,limits);
 return PageEventSource;
}

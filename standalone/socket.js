// libcurl.js 0.7.4 drops the upgrade headers and ignores cleanup before
// connected=true. Adapt only the pinned native class, never the vendor files.
export function openSocket(Base,url,protocols,options,timeout){
 if(!Base.prototype.create_request)return new Base(url,protocols,options);
 class WebsiteSocket extends Base{
  create_request(url,data,finish,headers){
   const decoder=new TextDecoder();
   let selection='',invalid=false;
   const timer=setTimeout(()=>this.failHandshake(),timeout);
   this.handshake=timer;
   return super.create_request(url,data,code=>{
    clearTimeout(timer);this.handshake=null;
    if(this.retired)return;
    if(code||invalid||(selection&&!protocols.includes(selection))||(protocols.length&&!selection)){
     this.failHandshake();return;
    }
    this.protocol=selection;
    finish(code);
   },chunk=>{
    // The header callback receives one line. Ignore cookies and every
    // other response field. Never infer the result from the client's offer.
    const line=decoder.decode(chunk);
    if(/^HTTP\//i.test(line)){selection='';invalid=false}
    if(/^sec-websocket-protocol:/i.test(line)){
     if(selection)invalid=true;
     selection=line.slice(line.indexOf(':')+1).trim();
    }
    headers(chunk);
   });
  }
  failHandshake(){
   if(this.retired||this.connected||this.session_ptr==null)return;
   this.retired=true;
   clearTimeout(this.handshake);
   clearInterval(this.event_loop);this.event_loop=null;
   // Never free a native handle inside the libcurl completion callback.
   setTimeout(()=>{if(this.session_ptr!=null)this.close_now()},0);
   this.onerror?.();
  }
  close(){
   if(this.connected)super.close();
   else if(this.handshake)this.failHandshake();
  }
 }
 return new WebsiteSocket(url,protocols,options);
}

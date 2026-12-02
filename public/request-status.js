const count=value=>Number.isSafeInteger(value)&&value>=0;
export class RequestStatus {
 constructor(){this.revision=0;this.active=null;this.queued=null;this.completed=null;}
 update(data){if(!count(data.active)||data.queued!==undefined&&!count(data.queued))return false;this.revision++;this.active=data.active;this.queued=data.queued??null;this.completed=count(data.completed)?data.completed:this.completed;return true;}
 seed(snapshot,revision){if(revision!==this.revision)return false;return this.update({active:snapshot.activeRequests,queued:snapshot.queuedRequests,completed:snapshot.completedRequests});}
 get idle(){return this.active===0&&(this.queued===0||this.queued===null);}
 label(loading=false){return this.active===null?'Requests unavailable':this.idle?'Ready':`${this.active+(this.queued??0)} ${this.queued===null?'active':'pending'}${loading?' · Loading':''}`;}
}

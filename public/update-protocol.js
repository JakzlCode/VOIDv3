export const origins=['https://voidv3.pages.dev','https://void-iii.pages.dev'];
export const maxArtifact=32*1024*1024,maxManifest=32768;
const enc=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
export const bytes=s=>enc.encode(s);
export function encode(data){
 let s='';for(let i=0;i<data.length;i+=24576)s+=btoa(String.fromCharCode(...data.subarray(i,i+24576)));
 return s.replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export function decode(s){
 if(typeof s!=='string'||!/^[\w-]+$/.test(s))throw Error('Invalid encoding');
 const value=Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
 if(encode(value)!==s)throw Error('Noncanonical encoding');
 return value;
}
export async function digest(data){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
}
function versionParts(v){
 if(typeof v!=='string'||v.length>96)throw Error('Invalid version');
 const match=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*))?(?:\+[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*)?$/.exec(v);
 if(!match||match[4]?.split('.').some(s=>/^0\d+$/.test(s)))throw Error('Invalid version');
 return [match.slice(1,4),match[4]?.split('.')];
}
export function compare(a,b){
 const [x,p]=versionParts(a),[y,q]=versionParts(b);
 function cmp(m,n){
  const i=/^\d+$/.test(m),j=/^\d+$/.test(n);
  if(i!==j)return i?-1:1;
  if(i&&m.length!==n.length)return Math.sign(m.length-n.length);
  return m===n?0:m<n?-1:1;
 }
 for(let i=0;i<3;i++)if(x[i]!==y[i])return cmp(x[i],y[i]);
 if(!p||!q)return Number(!!q)-Number(!!p);
 for(let i=0;i<Math.min(p.length,q.length);i++)if(p[i]!==q[i])return cmp(p[i],q[i]);
 return Math.sign(p.length-q.length);
}
export const releasePath=(v,sequence)=>'/releases/'+v+'/build-'+sequence+'/VOID-III.bin';
function exact(value,names){
 if(!value||Object.keys(value).sort().join(' ')!==names.split(' ').sort().join(' '))throw Error('Invalid fields');
}
export function validateRelease(r,now=Date.now()){
 exact(r,'schema app channel version published url size sha256 changes sequence minUpdater history');
 if(r.schema!==2||r.app!=='void-iii'||r.channel!=='stable'||r.minUpdater!==2||
   !Number.isSafeInteger(r.sequence)||r.sequence<1||versionParts(r.version)[1]||r.version.includes('+')||
   !origins.some(o=>r.url===o+releasePath(r.version,r.sequence))||
   typeof r.published!=='string'||new Date(r.published).toISOString()!==r.published||Date.parse(r.published)>now+300000||
   !Number.isSafeInteger(r.size)||r.size<1024||r.size>maxArtifact||typeof r.sha256!=='string'||!/^[a-f0-9]{64}$/.test(r.sha256)||
   !validChanges(r.changes))throw Error('Invalid release');
 if(!Array.isArray(r.history)||r.history.length>128)throw Error('Invalid release history');
 let newer=r;
 for(const entry of r.history){
  exact(entry,'version sequence changes');
  if(versionParts(entry.version)[1]||entry.version.includes('+')||compare(entry.version,newer.version)>0||
     !Number.isSafeInteger(entry.sequence)||entry.sequence<1||entry.sequence>=newer.sequence||
     !validChanges(entry.changes))throw Error('Invalid release history');
  newer=entry;
 }
 return r;
}
function unpack(part){
 const text=decoder.decode(decode(part)),value=JSON.parse(text);
 if(JSON.stringify(value)!==text)throw Error('Ambiguous JSON');
 return value;
}
export async function verifyManifest(text,pins){
 if(typeof text!=='string'||text.length>maxManifest||bytes(text).length>maxManifest)throw Error('Oversized metadata');
 const obj=JSON.parse(text);exact(obj,'jws');
 if(JSON.stringify(obj)!==text.trim()||typeof obj.jws!=='string')throw Error('Invalid envelope');
 const parts=obj.jws.split('.');
 if(parts.length!==3)throw Error('Invalid signature');
 const [head,payload,sig]=parts,h=unpack(head);exact(h,'alg kid typ');
 if(h.alg!=='ES256'||h.typ!=='void-iii+jws'||typeof h.kid!=='string'||!/^[a-zA-Z0-9_-]{1,48}$/.test(h.kid)||!Object.hasOwn(pins,h.kid))throw Error('Unknown key');
 const key=await crypto.subtle.importKey('spki',decode(pins[h.kid]),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
 if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,decode(sig),bytes(head+'.'+payload)))throw Error('Invalid signature');
 return validateRelease(unpack(payload));
}
export function applicable(r,current,highest){
 if(highest&&(r.sequence<highest.sequence||compare(r.version,highest.version)<0||
   r.sequence===highest.sequence&&JSON.stringify(r)!==JSON.stringify(highest)))throw Error('Release rollback');
 if(typeof current==='string')return compare(r.version,current)>0;
 return Number.isSafeInteger(current.revision)&&current.revision>0&&
  compare(r.version,current.version)>=0&&r.sequence>current.revision;
}
export async function verifyArtifact(data,r,current){
 validateRelease(r);
 if(!applicable(r,current)||data.byteLength!==r.size||await digest(data)!==r.sha256)throw Error('Artifact mismatch');
 const html=decoder.decode(data);
 const head=html.slice(0,html.indexOf('</head>'));
 if(!html.includes('</head>')||['application-version','application-revision'].some(name=>
   head.split('name="'+name+'"').length!==2))throw Error('Ambiguous build identity');
 if(!html.startsWith('<!doctype html>')||!html.includes('<title>VOID III</title>')||
    !html.slice(0,html.indexOf('</head>')).includes('<meta name="application-revision" content="'+r.sequence+'">')||
    !head.includes('<meta name="application-version" content="'+r.version+'">')||
    !html.includes('const voidArtifactVersion="'+r.version+'";'))throw Error('Wrong build');
}
export async function readOfficial(url,signal,size,onProgress){
 if(!origins.some(o=>url===o+'/update.json'||url.startsWith(o+'/releases/')&&/^\/releases\/\d+\.\d+\.\d+\/build-[1-9]\d*\/VOID-III\.bin$/.test(url.slice(o.length))))throw Error('Untrusted origin');
 const res=await fetch(url,{mode:'cors',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal});
 if(res.status!==200||res.redirected||res.url!==url||!res.body)throw Error('Service unavailable');
 const limit=size??maxManifest,reader=res.body.getReader(),data=new Uint8Array(limit);
 let offset=0;
 try{
  if(Number(res.headers.get('content-length'))>limit)throw Error('Oversized response');
  for(;;){
   signal.throwIfAborted();
   const {value,done}=await reader.read();if(done)break;
   if(offset+value.length>limit)throw Error('Oversized response');
   data.set(value,offset);offset+=value.length;onProgress?.(offset);
  }
  signal.throwIfAborted();
  if(size&&offset!==size)throw Error('Incomplete download');
  return size?data:decoder.decode(data.subarray(0,offset));
 }finally{reader.cancel().catch(()=>{});}
}
export async function replaceFile(handle,original,data,release,current,backup,phase){
 await verifyArtifact(data,release,current);
 if(handle.kind!=='file'||!handle.name.toLowerCase().endsWith('.html'))throw Error('Choose your original HTML file.');
 const oldHash=await digest(original);
 async function check(expected,length){
  const file=await handle.getFile();
  if(file.size!==length||await digest(await file.arrayBuffer())!==expected)throw Error('File verification failed. Check the selected file and recovery copy.');
 }
 await check(oldHash,original.byteLength);
 if(await handle.queryPermission({mode:'readwrite'})!=='granted')throw Error('Permission expired. Use Download.');
 phase('Creating backup');await backup(original);
 const writer=await handle.createWritable({mode:'exclusive'});
 try{
  phase('Installing');await check(oldHash,original.byteLength);await writer.write(data);await writer.close();
 }catch(error){await writer.abort().catch(()=>{});throw error;}
 await check(release.sha256,release.size);
}

function validChanges(changes){return Array.isArray(changes)&&changes.length>0&&changes.length<=16&&
   !changes.some(s=>typeof s!=='string'||!s.trim()||s.length>400||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(s));}

const imagePath=/\.(?:svg|png|jpe?g|webp|gif|ico|avif)$/i;
const safeEmbedded=value=>typeof value==='string'&&(/^data:image\/(?:svg\+xml|png|jpe?g|webp|gif|x-icon|vnd\.microsoft\.icon|avif)[;,]/i.test(value)||/^\/assets\/[\w./-]+$/.test(value)&&!value.split('/').includes('..'));

export function logoTheme(theme,background=[16,13,24]){
 if(theme==='light'||theme==='paper')return 'light';
 if(['purple','void','midnight'].includes(theme))return theme==='midnight'?'midnight':'purple';
 const linear=background.slice(0,3).map(value=>{value=Math.max(0,Math.min(255,value))/255;return value<=.04045?value/12.92:((value+.055)/1.055)**2.4;});
 const luminance=linear[0]*.2126+linear[1]*.7152+linear[2]*.0722;
 return (luminance+.05)/.05>=1.05/(luminance+.05)?'light':'purple';
}

export function validateLogoAssetUrl(value){
 if(typeof value!=='string'||!value.trim())return '';
 let url;try{url=new URL(value);}catch{throw new Error('Use a full HTTPS image URL.');}
 if(url.protocol!=='https:'||url.username||url.password||url.port)throw new Error('Use an HTTPS logo URL without credentials or a custom port.');
 if(url.hostname==='github.com'||url.hostname==='www.github.com')throw new Error('Use a raw GitHub asset or GitHub Pages image URL, not a repository webpage.');
 const raw=url.hostname==='raw.githubusercontent.com'&&url.pathname.split('/').filter(Boolean).length>=4;
 const pages=/^[a-z\d](?:[a-z\d-]*[a-z\d])?\.github\.io$/i.test(url.hostname);
 if(!(raw||pages)||!imagePath.test(url.pathname))throw new Error('Use a direct image URL on raw.githubusercontent.com or GitHub Pages.');
 url.hash='';return url.href;
}

export function normalizeLogoConfiguration(value){
 if(!value||typeof value!=='object'||!['embedded','github'].includes(value.mode))throw new Error('Choose the embedded or GitHub logo source mode.');
 if(!safeEmbedded(value.embeddedFallback))throw new Error('The logo needs an embedded fallback asset.');
 const normalized={mode:value.mode,embeddedFallback:value.embeddedFallback};
 for(const name of ['lightVariant','darkVariant','midnightVariant']){const source=value[name]||'';if(source&&!safeEmbedded(source))throw new Error('Theme logo fallbacks must be embedded assets.');normalized[name]=source;}
 for(const name of ['assetUrl','lightAssetUrl','darkAssetUrl'])normalized[name]=validateLogoAssetUrl(value[name]||'');
 if(normalized.mode==='github'&&!normalized.assetUrl)throw new Error('Configure a direct GitHub image URL before enabling the GitHub logo source.');
 return normalized;
}

// At most three distinct theme URLs are retained. Failed assets stay on the
// embedded fallback until configuration is explicitly changed; there is no poll.
export function createLogoSource(configuration,{load,onChange=()=>{}}={}){
 let config=normalizeLogoConfiguration(configuration),generation=0;
 const loaded=new Set(),failed=new Set(),pending=new Map();
 function embedded(theme){return (theme==='light'?config.lightVariant:theme==='midnight'?config.midnightVariant||config.darkVariant:config.darkVariant)||config.embeddedFallback;}
 function remote(theme){return config.mode==='github'?(theme==='light'?config.lightAssetUrl:config.darkAssetUrl)||config.assetUrl:'';}
 function source(theme='purple'){
  const fallback=embedded(theme),url=remote(theme);if(!url||failed.has(url))return fallback;
  if(loaded.has(url))return url;
  if(load&&!pending.has(url)){
   const controller=new AbortController(),attempt=generation;pending.set(url,controller);
   Promise.resolve().then(()=>load(url,controller.signal)).then(()=>{
    if(attempt!==generation||controller.signal.aborted)return;
    pending.delete(url);loaded.add(url);onChange();
   },()=>{
    if(attempt!==generation||controller.signal.aborted)return;
    pending.delete(url);failed.add(url);onChange();
   });
  }
  return fallback;
 }
 function reject(url){if(!loaded.delete(url)||failed.has(url))return false;failed.add(url);onChange();return true;}
 function configure(value){const next=normalizeLogoConfiguration(value);generation++;for(const controller of pending.values())controller.abort();pending.clear();loaded.clear();failed.clear();config=next;onChange();}
 return {source,embedded,reject,configure,dispose(){generation++;for(const controller of pending.values())controller.abort();pending.clear();loaded.clear();failed.clear();}};
}

// Tokenize only CSS resource constructs; leave comments, strings and all other
// syntax intact. Replacements use source offsets so identical text elsewhere is safe.
const space = c => /[\t\n\f\r ]/.test(c || '');
function escapeEnd(text, i) {
 let j=i+1;
 if(/[0-9a-f]/i.test(text[j]||'')){let n=0;while(n++<6&&/[0-9a-f]/i.test(text[j]||''))j++;if(space(text[j])){if(text[j]==='\r'&&text[j+1]==='\n')j++;j++;}}
 else j+=text[j]==='\r'&&text[j+1]==='\n'?2:1;
 return Math.min(j,text.length);
}
export function cssUnescape(text) {
 return text.replace(/\\(?:([0-9a-f]{1,6})(?:\r\n|[\t\n\f\r ])?|\r\n|[\n\r\f]|([^\n\r\f]))/gi,(_,hex,char)=>{if(!hex)return char||'';const n=parseInt(hex,16);return String.fromCodePoint(!n||n>0x10ffff||n>=0xd800&&n<=0xdfff?0xfffd:n);});
}
function quoted(text,start){let i=start+1;for(;i<text.length;i++){if(text[i]==='\\'){i=escapeEnd(text,i)-1;continue;}if(text[i]===text[start])return {end:i+1,value:cssUnescape(text.slice(start+1,i))};if(/[\n\r\f]/.test(text[i]))break;}return null;}
function skip(text,i){while(i<text.length){if(space(text[i]))i++;else if(text.startsWith('/*',i)){const end=text.indexOf('*/',i+2);i=end<0?text.length:end+2;}else break;}return i;}
function urlToken(text,start){let i=skip(text,start+4),token;if(text[i]==='"'||text[i]==="'"){token=quoted(text,i);if(!token)return null;i=skip(text,token.end);return text[i]===')'?{start,end:i+1,value:token.value}:null;}
 const begin=i;while(i<text.length&&text[i]!==')'){if(text[i]==='\\')i=escapeEnd(text,i);else if(space(text[i])){const end=skip(text,i);if(text[end]!==')')return null;return {start,end:end+1,value:cssUnescape(text.slice(begin,i))};}else if(/[('"\n\r\f]/.test(text[i]))return null;else i++;}return text[i]===')'?{start,end:i+1,value:cssUnescape(text.slice(begin,i).trim())}:null;
}
export function cssResources(text){const tokens=[];for(let i=0;i<text.length;){const c=text[i];if(text.startsWith('/*',i)){i=skip(text,i);continue;}if(c==='"'||c==="'"){i=quoted(text,i)?.end||i+1;continue;}
 if(c==='@'&&text.slice(i,i+7).toLowerCase()==='@import'&&!/[\w-]/.test(text[i+7]||'')){const start=skip(text,i+7);let token;if(text[start]==='"'||text[start]==="'"){const q=quoted(text,start);if(q)token={start,...q};}else if(text.slice(start,start+4).toLowerCase()==='url(')token=urlToken(text,start);if(token){tokens.push({...token,kind:'import'});i=token.end;continue;}}
 if((c==='u'||c==='U')&&text.slice(i,i+4).toLowerCase()==='url('&&!/[\w-]/.test(text[i-1]||'')){const token=urlToken(text,i);if(token){tokens.push({...token,kind:'url'});i=token.end;continue;}}
 if(c==='\\')i=escapeEnd(text,i);else i++;}return tokens;}
export const cssQuote = value => '"'+String(value).replace(/["\\\n\r\f]/g,c=>c==='"'||c==='\\'?'\\'+c:'\\'+c.codePointAt(0).toString(16)+' ')+'"';

// HTML srcset URL tokens end at whitespace, not every comma (data URLs contain
// commas). Descriptor validation leaves browser selection based on sizes/media.
export function parseSrcset(text){const result=[];let i=0;while(i<text.length){while(space(text[i])||text[i]===',')i++;if(i>=text.length)break;let url='';while(i<text.length&&!space(text[i]))url+=text[i++];let descriptors=[];
 if(url.endsWith(','))url=url.replace(/,+$/,'');else {let token='',depth=0;while(i<text.length){const c=text[i++];if(c==='(')depth++;if(c===')')depth--;if(c===','&&depth<=0){if(token)descriptors.push(token);token='';break;}if(space(c)&&!depth){if(token)descriptors.push(token);token='';}else token+=c;}if(i===text.length&&token)descriptors.push(token);}
 if(!url)continue;let w=false,x=false,h=false,valid=true;for(const d of descriptors){if(/^\d+w$/.test(d)&&parseInt(d)>0&&!w&&!x)w=true;else if(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?x$/i.test(d)&&parseFloat(d)>=0&&!w&&!x&&!h)x=true;else if(/^\d+h$/.test(d)&&parseInt(d)>0&&!h&&!x)h=true;else valid=false;}if(h&&!w)valid=false;if(valid)result.push({url,descriptor:descriptors.join(' ')});
 }return result;}

export function decodeText(bytes,contentType='',kind='text'){
 const data=new Uint8Array(bytes);let label=/charset\s*=\s*["']?([^;\s"']+)/i.exec(contentType)?.[1];
 if(data[0]===0xef&&data[1]===0xbb&&data[2]===0xbf)label='utf-8';else if(data[0]===0xff&&data[1]===0xfe)label='utf-16le';else if(data[0]===0xfe&&data[1]===0xff)label='utf-16be';
 if(!label){const prefix=new TextDecoder('windows-1252').decode(data.subarray(0,1024));if(kind==='html')label=/<meta\b[^>]*\bcharset\s*=\s*["']?\s*([^\s"'/>;]+)/i.exec(prefix)?.[1];else if(kind==='css')label=/^@charset\s+"([^"]+)";/i.exec(prefix)?.[1];}
 try{return new TextDecoder(label||'utf-8').decode(data);}catch{return new TextDecoder().decode(data);}
}

import {fontLimits,validateFontBytes} from './font-library.js';
import {getGoogleFonts} from './google-fonts-catalog.js';

export async function downloadGoogleFont(font,signal,fetchFont=globalThis.fetch){
 if(!(await getGoogleFonts()).includes(font))throw new Error('This font is not in the Google Fonts catalog.');
 return downloadFontBytes(font.source,font.file,fontLimits.catalogFile,signal,fetchFont);
}

export const anonymousFontRequest=signal=>({
  mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal,
});

export async function downloadFontBytes(url,file,maxBytes,signal,fetchFont=globalThis.fetch){
 const response=await fetchFont(url,anonymousFontRequest(signal));
 if(!response.ok||!response.body)throw new Error('The Google Fonts download failed. Try again when you are online.');
 const limitMessage='This font exceeds the '+maxBytes/1024/1024+' MB download limit.';
 const reader=response.body.getReader(),parts=[];
 let size=0;
 try{
  if(Number(response.headers.get('content-length'))>maxBytes)throw new Error(limitMessage);
  for(;;){
   const {value,done}=await reader.read();
   if(done)break;
   size+=value.length;
   if(size>maxBytes)throw new Error(limitMessage);
   parts.push(value);
  }
 }finally{
  await reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
 const bytes=new Uint8Array(size);
 let offset=0;
 for(const part of parts){bytes.set(part,offset);offset+=part.length;}
 validateFontBytes(file,bytes.buffer,maxBytes);
 return bytes.buffer;
}

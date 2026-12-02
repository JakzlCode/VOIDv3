// The source download holds the XML and original logo pixels once each.
import {readFile,realpath,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function restoreFaviconWrappers(root){
 const layouts=JSON.parse(await readFile(resolve(root,'scripts/favicon-wrappers.json'),'utf8'));
 for(const [variant,[opening,closing]] of Object.entries(layouts)){
  const png=await readFile(resolve(root,'public/assets/void-logo-'+variant+'.png'));
  const svg=opening+png.toString('base64')+closing;
  const target=resolve(root,'public/assets/void-favicon-'+variant+'.svg');
  try{
   const current=await readFile(target,'utf8');
   if(current!==svg)throw new Error('Update the favicon wrapper source before packaging '+variant);
  }catch(error){
   if(error.code!=='ENOENT')throw error;
   await writeFile(target,svg,{flag:'wx'});
  }
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(await realpath(process.argv[1])).href){
 await restoreFaviconWrappers(resolve(import.meta.dirname,'..'));
}

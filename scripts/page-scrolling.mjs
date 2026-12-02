import {build} from 'esbuild';
import {resolve} from 'node:path';
export async function buildPageScrollingSource(root){
 const result=await build({entryPoints:[resolve(root,'standalone/page-scrolling-entry.js')],bundle:true,format:'iife',globalName:'VOIDPageScroll',target:'es2022',write:false,minify:true,legalComments:'inline',loader:{'.css':'text'}});
 return `(()=>{${result.outputFiles[0].text}\nreturn VOIDPageScroll.installPageScrolling;})()`;
}

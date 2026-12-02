import { mkdir,copyFile,writeFile } from 'node:fs/promises';
const families=[['inter','Inter'],['geist','Geist'],['manrope','Manrope'],['dm-sans','DM Sans'],['ibm-plex-sans','IBM Plex Sans'],['roboto','Roboto'],['open-sans','Open Sans'],['jetbrains-mono','JetBrains Mono']];
let css='/* Locally hosted font files; original licenses accompany each family. */\n';
for(const [slug,family] of families){
  const destination=new URL(`../public/assets/fonts/${slug}/`,import.meta.url);await mkdir(destination,{recursive:true});
  await copyFile(new URL(`../node_modules/@fontsource/${slug}/LICENSE`,import.meta.url),new URL('LICENSE.txt',destination));
  for(const weight of [400,500,600]){
    const filename=`${slug}-latin-${weight}-normal.woff2`;
    await copyFile(new URL(`../node_modules/@fontsource/${slug}/files/${filename}`,import.meta.url),new URL(filename,destination));
    css+=`@font-face{font-family:'${family}';src:url('/assets/fonts/${slug}/${filename}') format('woff2');font-weight:${weight};font-style:normal;font-display:swap}\n`;
  }
}
await writeFile(new URL('../public/font-faces.css',import.meta.url),css);
console.log('Copied Latin font subsets and license notices.');

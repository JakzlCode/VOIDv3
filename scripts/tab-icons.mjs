import {mkdir, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';

const root=resolve(import.meta.dirname,'..');
const icons=[
 ['google','Google','https://www.gstatic.com/images/branding/googleg/2x/googleg_standard_color_64dp.png'],
 ['docs','Google Docs','https://www.gstatic.com/images/branding/product/2x/docs_48dp.png'],
 ['classroom','Google Classroom','https://www.gstatic.com/images/branding/product/2x/classroom_48dp.png'],
 ['drive','Google Drive','https://www.gstatic.com/images/branding/product/2x/drive_2020q4_48dp.png'],
 ['slides','Google Slides','https://www.gstatic.com/images/branding/product/2x/slides_48dp.png'],
 ['sheets','Google Sheets','https://www.gstatic.com/images/branding/product/2x/sheets_48dp.png'],
 ['gmail','Gmail','https://www.gstatic.com/images/branding/product/2x/gmail_2020q4_48dp.png'],
 ...['word','powerpoint','excel','onedrive','teams'].map(name=>[name,{word:'Microsoft Word',powerpoint:'Microsoft PowerPoint',excel:'Microsoft Excel',onedrive:'Microsoft OneDrive',teams:'Microsoft Teams'}[name],`https://static2.sharepointonline.com/files/fabric/assets/brand-icons/product/svg/${name}_48x1.svg`]),
];
await mkdir(root+'/public/assets/tab-icons',{recursive:true});
const records=await Promise.all(icons.map(async([id,name,url])=>{
 const response=await fetch(url,{signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw new Error(`${name}: HTTP ${response.status}`);
 const bytes=Buffer.from(await response.arrayBuffer()),ext=url.endsWith('.png')?'png':'svg';
 if(ext==='png'&&!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw new Error(`${name}: invalid PNG`);
 if(ext==='svg'&&(!bytes.toString().includes('<svg')||/<(?:script|foreignObject)\b|\bon\w+\s*=|(?:href|src)\s*=/i.test(bytes.toString())))throw new Error(`${name}: unsupported SVG content`);
 const file=`public/assets/tab-icons/${id}.${ext}`;
 await writeFile(root+'/'+file,bytes);
 return {id,name,file,url,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
}));
await mkdir(root+'/licenses/standalone',{recursive:true});
await writeFile(root+'/licenses/standalone/tab-icons-NOTICE.txt',[
 'VOID III host-tab preset product icons',
 'Retrieved from Google and Microsoft asset servers: '+new Date().toISOString(),
 '',
 'Google product names and logos are trademarks of Google LLC.',
 'Microsoft product names and logos are trademarks of Microsoft Corporation.',
 'These third-party assets are not original VOID III artwork and are not relicensed under the application source license.',
 'Their inclusion does not imply affiliation with or endorsement by Google or Microsoft.',
 'Source and brand information:',
 'https://about.google/brand-resource-center/',
 'https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks',
 'https://static2.sharepointonline.com/files/fabric/assets/microsoft_fabric_assets_license_agreement_nov_2019.pdf',
 '',
 ...records.flatMap(icon=>[icon.name,icon.file,icon.url,'SHA-256: '+icon.sha256,'']),
].join('\n'));
console.log(`Saved ${records.length} official product icons (${records.reduce((sum,icon)=>sum+icon.bytes,0)} bytes).`);

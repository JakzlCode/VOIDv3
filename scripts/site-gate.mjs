// Reviewed at Stage 9.2A. Copy to scripts/ in the authorized release workspace.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
export async function checkAppSite(site,release,scan){
 const {version,sequence,size,sha256,published,url}=release;
 const path='releases/'+version+'/build-'+sequence+'/VOID-III.bin';
 assert.equal(url,'https://voidv3.pages.dev/'+path);
 for(const name of ['index.html',path]){
  const bytes=await readFile(join(site,name));
  assert.equal(bytes.length,size,name);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha256,name);
  scan(bytes);
 }
 const github='https://github.com/JakzlCode/VOIDv3/releases/download/v'+version+'/VOID-III.html';
 for(const name of ['release/index.html','download.html']){
  const page=await readFile(join(site,name),'utf8');
  scan(Buffer.from(page));
  for(const token of ['v'+version,published.slice(0,10),url])assert(page.includes(token),name+' missing '+token);
  if(name==='download.html'){
   for(const token of [sha256,String(size),'href="'+url+'"','href="'+github+'"'])assert(page.includes(token),'Incomplete download identity');
  }
 }
}

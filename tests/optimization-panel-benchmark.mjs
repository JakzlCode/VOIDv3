// Measure the application's panel logic with lightweight elements. No layout or paint.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {Parser} from 'htmlparser2';
const [source,output]=process.argv.slice(2);
const load=path=>import(pathToFileURL(resolve(source,path)));
let attached;
class Element extends EventTarget {
 dataset={};children=new Map();
 setAttribute(name,value){this[name]=value;}
 querySelector(name){if(!this.children.has(name))this.children.set(name,new Element());return this.children.get(name);}
 showModal(){this.open=true;}
 close(){this.open=false;this.dispatchEvent(new Event('close'));}
 remove(){this.isConnected=false;attached=null;}
}
globalThis.document={createElement:()=>new Element(),documentElement:{dataset:{motion:'off',theme:'purple'}},body:{append(node){attached=node;node.isConnected=true;}}};
globalThis.getComputedStyle=()=>({opacity:'1',transform:'none'});
const {SettingsView}=await load('public/settings-view.js');
const {openLogs}=await load('public/components/logs.js');
const {openMetrics}=await load('public/components/metrics.js');
const {SidebarController,defaultSidebar}=await load('public/sidebar.js');
const snapshot={liveFrames:12,cacheEntries:30,scriptResponses:Array.from({length:30},(_,i)=>({kind:'classic',url:'https://fixture.example/'+i,status:200,mime:'text/javascript'}))};
const options={engineSnapshot:async()=>snapshot,tabCount:()=>12,queuedCommands:()=>0,proxyInfo:()=>({status:'Ready'}),startTime:performance.now()};
const rows=Array.from({length:12},()=>({dataset:{},getAttribute:()=> 'Tab'}));
const panel=Object.assign(new Element(),{querySelectorAll:()=>rows,contains:()=>false,ownerDocument:document});
const settings={tabsOrientation:'vertical',sidebar:defaultSidebar()};
const button=new Element(),sidebar=new SidebarController(new Element(),panel,button,{read:()=>settings,change:sidebar=>{settings.sidebar=sidebar;}});
const cases={
 async settingsSections(){for(const section of ['general','appearance','browsing','shortcuts','privacy','advanced','credits']){const html=SettingsView.prototype.content(section);new Parser({}).end(html);}},
 async logs(){const dialog=openLogs(options);await Promise.resolve();assert(dialog.querySelector('.logs-content').innerHTML.includes('HTTP 200'));dialog.close();assert(!attached);},
 async metrics(){await openMetrics(options);assert(attached.querySelector('.metrics-content').innerHTML.includes('Live proxy frames'));attached.close();assert(!attached);},
 async sidebar(){for(let i=0;i<120;i++){button.onclick();sidebar.sync();}}
};
const result={};
for(const [name,run] of Object.entries(cases)){
 const samples=[];for(let i=-2;i<7;i++){const start=performance.now();await run();if(i>=0)samples.push(performance.now()-start);}
 result[name]={medianMs:[...samples].sort((a,b)=>a-b)[3],samples};
}
sidebar.destroy();
await writeFile(output,JSON.stringify({kind:'Node CPU fixtures for panel build/close and sidebar logic only',result},null,2));

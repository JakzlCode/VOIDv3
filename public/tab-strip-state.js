// Compare the exact inputs to tab-row markup without building HTML on unrelated renders.
const fields=['id','url','title','loading','faviconOrigin','favicon','audioActive'];
export class TabStripState {
 constructor(){this.rows=[];this.activeId=null;}
 changed(tabs,activeId){
  if(this.activeId!==activeId||this.rows.length!==tabs.length)return true;
  return tabs.some((tab,index)=>{
   const row=this.rows[index];
   return fields.some(key=>row[key]!==tab[key])||row.muted!==tab.audio.muted||row.volume!==tab.audio.volume;
  });
 }
 remember(tabs,activeId){
  this.activeId=activeId;
  this.rows=tabs.map(tab=>{
   const row={muted:tab.audio.muted,volume:tab.audio.volume};
   for(const key of fields)row[key]=tab[key];
   return row;
  });
 }
}

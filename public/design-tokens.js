// Shared scrolling controls drive Appearance, Quick Access, and website scrolling.
export const elasticitySlider={key:'elasticity',label:'Elasticity',min:0,max:200,step:5,default:100,unit:'%',group:'scrolling'};
export const bouncebackSlider={key:'bouncebackStrength',label:'Bounceback Strength',min:5,max:200,step:5,default:120,unit:'%',group:'scrolling'};

export const sliderRange=item=>({min:item.min,max:item.max});
export const sliders = [
  {key:'radius',label:'Corner radius',min:0,max:20,step:1,default:8,unit:'px'},
  {key:'density',label:'Interface density',min:75,max:125,step:5,default:100,unit:'%'},
  {key:'tabWidth',label:'Tab width',min:120,max:280,step:5,default:190,unit:'px'},
  {key:'fontSize',label:'Font size',min:11,max:17,step:1,default:13,unit:'px'},
  {key:'sidebarWidth',label:'Sidebar width',min:170,max:300,step:1,default:216,unit:'px'},
  {key:'controlHeight',label:'Control height',min:30,max:46,step:1,default:36,unit:'px'},
  {key:'controlGap',label:'Control spacing',min:4,max:16,step:1,default:8,unit:'px'},
  {key:'panelSpacing',label:'Panel spacing',min:12,max:40,step:2,default:24,unit:'px'},
  {key:'menuRadius',label:'Menu roundness',min:0,max:24,step:1,default:12,unit:'px'},
  {key:'animationSpeed',label:'Animation speed',min:0,max:150,step:10,default:90,unit:'%'},
  {key:'blurIntensity',label:'Blur Intensity',min:1,max:20,step:1,default:4,unit:'px',group:'popups',displayDefaultValue:true},
  {key:'holidayIntensity',label:'Snowfall Intensity',min:0,max:100,step:5,default:45,unit:'%',group:'christmas'},
  elasticitySlider,
  bouncebackSlider,
];
export const defaultTokens=()=>Object.fromEntries(sliders.map(item=>[item.key,item.default]));
export function normalizeTokens(look) {
  const result=defaultTokens();
  for(const item of sliders) {
    const saved=look[item.key];
    let value=typeof saved==='number'||typeof saved==='string'&&saved.trim()?Number(saved):NaN;
    if(item.key==='density'&&look.density==='compact')value=85;
    if(Number.isFinite(value))result[item.key]=Math.max(item.min,Math.min(item.max,Math.round(value/item.step)*item.step));
  }
  return result;
}

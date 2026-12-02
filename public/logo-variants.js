import {contrastRatio,rgbToHex} from './color.js';

// Alpha-weighted center of each original PNG, in percent of its uncropped canvas.
export const logoVariants=[
 {value:'white',inkCenter:[49.469,40.879],asset:'/assets/void-logo-white.png',favicon:'/assets/void-favicon-white.svg',pngs:['/assets/void-favicon-white-16.png','/assets/void-favicon-white-32.png','/assets/void-favicon-white-48.png'],label:'White',color:'#fdfdfd',sample:'dark'},
 {value:'black',inkCenter:[49.315,40.752],asset:'/assets/void-logo-black.png',favicon:'/assets/void-favicon-black.svg',pngs:['/assets/void-favicon-black-16.png','/assets/void-favicon-black-32.png','/assets/void-favicon-black-48.png'],label:'Black',color:'#000000',sample:'light'},
 {value:'light-purple',inkCenter:[49.637,43.216],asset:'/assets/void-logo-light-purple.png',color:'#ae53fb',sample:'dark'},
 {value:'dark-purple',inkCenter:[49.41,42.138],asset:'/assets/void-logo-dark-purple.png',color:'#34005f',sample:'light'},
].map(item=>({...item,pngs:item.pngs?.map((href,index)=>({href,type:'image/png',sizes:`${[16,32,48][index]}x${[16,32,48][index]}`}))}));
export const logoOptions=[{value:'auto',label:'Automatic'},...logoVariants.filter(item=>item.favicon)];
export const normalizeLogoChoice=value=>logoOptions.some(item=>item.value===value)?value:'auto';
export function resolveLogoVariant(choice='auto',{theme='purple',background,accent='#9b6dff'}={}){
 choice=normalizeLogoChoice(choice);if(choice!=='auto')return logoVariants.find(item=>item.value===choice);
 const backgrounds={purple:[16,13,24],void:[16,13,24],midnight:[17,19,20],light:[250,248,253],paper:[250,248,253]};
 const bg=rgbToHex(background||backgrounds[theme]||backgrounds.purple),light=contrastRatio(bg,'#000000')>contrastRatio(bg,'#ffffff');
 return logoVariants.find(item=>item.value===(light?'black':'white'));
}

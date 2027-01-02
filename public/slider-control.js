import {sliderRange} from './design-tokens.js';

// Appearance and Quick Access use the same bounds, values, and default marker.
export function syncSliderControl(input,output,item,value){
 const {min,max}=sliderRange(item);
 // Setting unchanged bounds still reconfigures the browser's range control.
 // An input event already contains the live native value; do not write it back.
 if(input.min!==String(min))input.min=String(min);
 if(input.max!==String(max))input.max=String(max);
 if(input.value!==String(value))input.value=String(value);
 const ratio=(item.default-min)/(max-min),position=`calc(${ratio*100}% + ${7-14*ratio}px)`;
 input.parentElement.style.setProperty('--default-position',position);
 input.parentElement.style.setProperty('--slider-progress',((Number(input.value)-min)/(max-min)*100)+'%');
 const marker=input.parentElement.querySelector('i');if(marker)marker.style.left=position;
 const markerName=item.marker||'Default';
 const isDefault=Number(input.value)===item.default,label=`${input.value}${item.unit}`;
 input.setAttribute('aria-valuetext',isDefault?`${label} (${markerName})`:label);
 output.textContent=isDefault&&!item.displayDefaultValue?'Default':label;output.title=`${markerName}: ${item.default}${item.unit}`;
}

export function resetSliderRange(input,item){if(input&&input.max!==String(item.max))input.max=String(item.max);}

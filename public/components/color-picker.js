import { animateDialog } from '../motion.js';
import { parseHex,hexToRgb,rgbToHex,rgbToHsv,hsvToRgb,clamp } from '../color.js';
export function openColorPicker({color,anchor,onPreview,onApply,onCancel}) {
  let hsv=rgbToHsv(hexToRgb(color)),hex=color,applied=false;
  const dialog=document.createElement('dialog');dialog.className='color-picker-dialog';dialog.setAttribute('aria-label','Custom accent color');
  dialog.innerHTML=`<h2>Custom accent color</h2><div class="color-map" tabindex="0" role="slider" aria-label="Saturation and brightness" aria-valuemin="0" aria-valuemax="100" aria-describedby="color-map-help"><span class="color-map-selector"></span></div><p id="color-map-help" class="sr-only">Left and right change saturation. Up and down change brightness. Hold Shift for larger steps.</p><label class="sr-only" for="picker-hue">Hue</label><input id="picker-hue" class="hue-slider" type="range" min="0" max="360" step="1"><div class="color-inputs"><div class="color-preview" aria-label="Color preview"><span class="previous-color"></span><span class="current-color"></span></div><label class="hex-input">Hex<input id="picker-hex" maxlength="7" spellcheck="false" autocomplete="off"></label></div><div class="rgb-inputs">${['R','G','B'].map((label,i)=>`<label>${label}<input type="number" data-rgb="${i}" min="0" max="255" step="1" aria-label="${['Red','Green','Blue'][i]}"></label>`).join('')}</div><p class="field-error" id="color-error" role="status"></p><div class="dialog-actions"><button class="quiet-button" id="picker-cancel">Cancel</button><button class="primary-button" id="picker-apply">Apply</button></div>`;
  document.body.append(dialog);
  const map=dialog.querySelector('.color-map'),hue=dialog.querySelector('#picker-hue'),hexInput=dialog.querySelector('#picker-hex'),rgbInputs=[...dialog.querySelectorAll('[data-rgb]')],error=dialog.querySelector('#color-error');
  dialog.querySelector('.previous-color').style.background=color;
  function display(fromInput=false) {
    hex=rgbToHex(hsvToRgb(hsv));
    map.style.setProperty('--picker-hue',String(hsv.h));
    map.querySelector('span').style.left=`${hsv.s*100}%`;map.querySelector('span').style.top=`${(1-hsv.v)*100}%`;
    map.setAttribute('aria-valuenow',String(Math.round(hsv.s*100)));
    map.setAttribute('aria-valuetext',`Saturation ${Math.round(hsv.s*100)}%, brightness ${Math.round(hsv.v*100)}%`);
    hue.value=String(Math.round(hsv.h));
    if(!fromInput||document.activeElement!==hexInput)hexInput.value=hex.toUpperCase();
    hexToRgb(hex).forEach((value,i)=>{if(!fromInput||document.activeElement!==rgbInputs[i])rgbInputs[i].value=String(value);});
    dialog.querySelector('.current-color').style.background=hex;
    error.textContent='';dialog.querySelector('#picker-apply').disabled=false;onPreview(hex);
  }
  function fromRgb(rgb){const next=rgbToHsv(rgb);if(!next.s)next.h=hsv.h;hsv=next;display(true);}
  function point(event){const r=map.getBoundingClientRect();hsv.s=clamp((event.clientX-r.left)/r.width);hsv.v=1-clamp((event.clientY-r.top)/r.height);display();}
  map.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();map.focus();map.setPointerCapture(event.pointerId);point(event);});
  map.addEventListener('pointermove',event=>{if(map.hasPointerCapture(event.pointerId))point(event);});
  map.addEventListener('pointerup',event=>{if(map.hasPointerCapture(event.pointerId))map.releasePointerCapture(event.pointerId);});
  map.addEventListener('keydown',event=>{
    const step=event.shiftKey?.1:.01;
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    event.preventDefault();event.stopPropagation();
    if(event.key==='ArrowLeft')hsv.s=clamp(hsv.s-step);if(event.key==='ArrowRight')hsv.s=clamp(hsv.s+step);
    if(event.key==='ArrowUp')hsv.v=clamp(hsv.v+step);if(event.key==='ArrowDown')hsv.v=clamp(hsv.v-step);
    if(event.key==='Home')hsv.s=0;if(event.key==='End')hsv.s=1;display();
  });
  hue.addEventListener('input',()=>{hsv.h=Number(hue.value);display();});
  hexInput.addEventListener('input',()=>{const value=parseHex(hexInput.value);if(!value){error.textContent='Enter a 3- or 6-digit hexadecimal color.';dialog.querySelector('#picker-apply').disabled=true;return;}fromRgb(hexToRgb(value));});
  rgbInputs.forEach(input=>input.addEventListener('input',()=>{const values=rgbInputs.map(el=>el.value===''?NaN:Number(el.value));if(values.some(v=>!Number.isInteger(v)||v<0||v>255)){error.textContent='RGB values must be whole numbers from 0 to 255.';dialog.querySelector('#picker-apply').disabled=true;return;}fromRgb(values);}));
  dialog.querySelector('#picker-apply').onclick=()=>{applied=true;onApply(hex);dialog.close();};
  dialog.querySelector('#picker-cancel').onclick=()=>dialog.close();
  dialog.addEventListener('void-dialog-close',()=>{if(!applied)onCancel(color);},{once:true});
  dialog.addEventListener('close',()=>{dialog.remove();if(anchor?.isConnected)anchor.focus();},{once:true});
  animateDialog(dialog);dialog.showModal();display();map.focus();
}

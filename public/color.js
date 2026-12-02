export const clamp=(value,min=0,max=1)=>Math.max(min,Math.min(max,value));
export function parseHex(value) {
  const text=String(value).trim().replace(/^#/,'');
  if(/^[\da-f]{3}$/i.test(text))return '#'+[...text].map(c=>c+c).join('').toLowerCase();
  return /^[\da-f]{6}$/i.test(text)?'#'+text.toLowerCase():null;
}
export function hexToRgb(hex) {return [1,3,5].map(offset=>parseInt(hex.slice(offset,offset+2),16));}
export function luminance(hex){const rgb=hexToRgb(hex).map(value=>{value/=255;return value<=.04045?value/12.92:((value+.055)/1.055)**2.4;});return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;}
export function contrastRatio(a,b){const values=[luminance(a),luminance(b)].sort((a,b)=>b-a);return (values[0]+.05)/(values[1]+.05);}
export function accentInk(hex){let rgb=hexToRgb(hex),color=hex;while(contrastRatio(color,'#e3e3e3')<4.5){rgb=rgb.map(value=>Math.floor(value*.92));color=rgbToHex(rgb);}return color;}
export function rgbToHex(rgb) {return '#'+rgb.map(value=>Math.round(clamp(value,0,255)).toString(16).padStart(2,'0')).join('');}
export function rgbToHsv([r,g,b]) {
  [r,g,b]=[r,g,b].map(value=>clamp(value,0,255)/255);
  const max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;
  let h=0;
  if(delta)h=max===r?((g-b)/delta)%6:max===g?(b-r)/delta+2:(r-g)/delta+4;
  return {h:(h*60+360)%360,s:max?delta/max:0,v:max};
}
export function hsvToRgb({h,s,v}) {
  h=((h%360)+360)%360;s=clamp(s);v=clamp(v);
  const c=v*s,x=c*(1-Math.abs((h/60)%2-1)),m=v-c;
  const parts=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return parts.map(value=>Math.round((value+m)*255));
}
// Keep genuine UI hyperlinks readable even with a very dark/light custom accent.
export function linkColor(accent,background){let rgb=hexToRgb(parseHex(accent)||'#9b6dff');const neutral=contrastRatio('#ffffff',background)>contrastRatio('#000000',background)?190:75;rgb=rgb.map(v=>Math.round(v*.45+neutral*.55));let color=rgbToHex(rgb);const target=contrastRatio('#ffffff',background)>contrastRatio('#000000',background)?255:0;for(let i=0;i<40&&contrastRatio(color,background)<4.5;i++){rgb=rgb.map(v=>Math.round(v+(target-v)*.18));color=rgbToHex(rgb);}return color;}

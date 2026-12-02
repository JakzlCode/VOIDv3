/*!
 * Curved track geometry adapted from cbolson's MIT-licensed
 * Custom curved corner scrollbars: https://codepen.io/cbolson/pen/vELrOPz
 * Copyright (c) cbolson. License: licenses/standalone/cbolson-scrollbar-LICENSE.txt
 * Native overscroll integration, multi-axis support and lifecycle: VOID III.
 */
import {elasticitySlider,bouncebackSlider} from './design-tokens.js';
import {elasticityGain} from './elasticity.js';
import {atScrollBoundary} from './native-scroll.js';
export const scrollbarConfig=Object.freeze({OFFSET:7,EXTRA_INSET:2,MIN_START_RATIO:.8,MIN_THUMB:20,SEGMENTS:50});
export const scrollingDefaults={customScrollbars:true,pageScrollbars:false,elasticScrolling:true,elasticity:elasticitySlider.default,bouncebackStrength:bouncebackSlider.default};
export const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export function thumbMetrics(length,viewport,extent,position,overscroll=0,restingLength=length){
 const maximum=Math.max(0,extent-viewport),base=Math.min(length,Math.max(scrollbarConfig.MIN_THUMB,restingLength*viewport/Math.max(extent,1)));
 const size=clamp(base-Math.abs(overscroll)*.5,Math.min(14,base),base);
 const start=overscroll&&atScrollBoundary({position,maximum},-overscroll)?(overscroll>0?0:length-size):(length-size)*clamp(position/Math.max(maximum,1),0,1);
 return {start,size,base,maximum};
}
const cornerNames=['topLeft','topRight','bottomRight','bottomLeft'];
export function borderRadii(style,width,height){
 const length=(value,span)=>Math.max(0,(parseFloat(value)||0)*(String(value).endsWith('%')?span/100:1));
 return Object.fromEntries(cornerNames.map(name=>{const value=String(style[`border${name[0].toUpperCase()+name.slice(1)}Radius`]||'0').split(/\s+/);return [name,{x:length(value[0],width),y:length(value[1]||value[0],height)}];}));
}
export function scrollTrackRadius(style,width,height,viewportRadius=0){
 const corners=borderRadii(style,width,height);
 return viewportRadius&&!Object.values(corners).some(({x,y})=>x||y)?viewportRadius:corners;
}
function normalizedRadii(radius,width,height){
 const corners=Object.fromEntries(cornerNames.map(name=>{const value=typeof radius==='number'?radius:radius?.[name]||0;return [name,typeof value==='number'?{x:value,y:value}:{x:value.x||0,y:value.y||0}];}));
 const {topLeft:a,topRight:b,bottomRight:c,bottomLeft:d}=corners;
 // CSS reduces all radii by one factor when adjacent corners would overlap.
 const factor=Math.min(1,width/Math.max(1,a.x+b.x),width/Math.max(1,d.x+c.x),height/Math.max(1,a.y+d.y),height/Math.max(1,b.y+c.y));
 return Object.fromEntries(cornerNames.map(name=>[name,{x:corners[name].x*factor,y:corners[name].y*factor}]));
}
export function trackGeometry(width,height,radius,axis='y',overscroll,elasticity=elasticitySlider.default){
 const {OFFSET:inset,EXTRA_INSET:extra,MIN_START_RATIO:ratio}=scrollbarConfig;
 const corners=normalizedRadii(radius,width,height),vertical=axis==='y';
 const top=vertical?corners.topRight:{x:corners.bottomLeft.y,y:corners.bottomLeft.x};
 const bottom=vertical?corners.bottomRight:{x:corners.bottomRight.y,y:corners.bottomRight.x};
 const w=vertical?width:height,h=vertical?height:width,edge=Math.max(inset,w-inset),end=Math.max(inset,h-inset);
 const first={x:Math.max(0,top.x-inset),y:Math.max(0,top.y-inset)},last={x:Math.max(0,bottom.x-inset),y:Math.max(0,bottom.y-inset)};
 const cornerTop=edge-first.x,cornerBottom=edge-last.x;
 const start=Math.min(cornerTop,Math.max(w*ratio,edge-first.x*extra)),finish=Math.min(cornerBottom,Math.max(w*ratio,edge-last.x*extra));
 const point=(x,y)=>vertical?`${x} ${y}`:`${y} ${x}`;
 const arc=(r,x,y)=>r.x&&r.y?`A ${vertical?r.x:r.y} ${vertical?r.y:r.x} 0 0 ${vertical?1:0} ${point(x,y)}`:`L ${point(x,y)}`;
 const restingLength=Math.max(0,end-last.y-inset-first.y);
 // Build the reference's complete track from the actual border radii.
 const fullTrack=(startX,finishX)=>({path:`M ${point(startX,inset)} L ${point(cornerTop,inset)} ${arc(first,edge,inset+first.y)} L ${point(edge,end-last.y)} ${arc(last,cornerBottom,end)} L ${point(finishX,end)}`,restingLength});
 if(overscroll===undefined)return fullTrack(start,finish);
 const amount=vertical?clamp(Math.abs(overscroll)/24,0,1):0;
 const reachGain=elasticityGain(elasticity);
 const bend=(r,extension,maximumReach)=>{
  if(!r.x||!r.y)return {angle:0,extension:0};
  // Strength scales the horizontal reach itself, including after the bend is full.
  // The curve keeps the real corner radius and cannot cross the opposite corner.
  const reach=Math.min((r.x+extension)*reachGain,Math.max(0,maximumReach));
  const maximumAngle=reach<r.x?Math.acos(clamp(1-reach/r.x,0,1)):Math.PI/2;
  const arcLength=Math.PI*(r.x+r.y)/4,curvedLength=arcLength*maximumAngle/(Math.PI/2);
  const travel=amount*(curvedLength+Math.max(0,reach-r.x));
  return {angle:Math.min(maximumAngle,travel/arcLength*Math.PI/2),extension:Math.max(0,travel-curvedLength)};
 };
 const upperReach=edge-Math.max(inset,vertical?corners.topLeft.x:corners.topLeft.y);
 const lowerReach=edge-Math.max(inset,vertical?corners.bottomLeft.x:corners.topRight.y);
 const upper=overscroll>0?bend(first,cornerTop-start,upperReach):{angle:0,extension:0};
 const lower=overscroll<0?bend(last,cornerBottom-finish,lowerReach):{angle:0,extension:0};
 const rounded=(x,y)=>point(+x.toFixed(3),+y.toFixed(3));
 const upperX=cornerTop+first.x*Math.cos(upper.angle),upperY=inset+first.y-first.y*Math.sin(upper.angle);
 const lowerX=cornerBottom+last.x*Math.cos(lower.angle),lowerY=end-last.y+last.y*Math.sin(lower.angle);
 let path=`M ${rounded(upperX-upper.extension,upperY)}`;
 if(upper.extension)path+=` L ${point(cornerTop,inset)}`;
 if(upper.angle)path+=` ${arc(first,edge,inset+first.y)}`;
 path+=` L ${point(edge,end-last.y)}`;
 if(lower.angle)path+=` ${arc(last,+lowerX.toFixed(3),+lowerY.toFixed(3))}`;
 if(lower.extension)path+=` L ${rounded(lowerX-lower.extension,lowerY)}`;
 return {path,restingLength};
}
export const trackPath=(width,height,radius,axis='y',overscroll,elasticity)=>trackGeometry(width,height,radius,axis,overscroll,elasticity).path;
export function thumbStroke(trackLength,start,length){return {dasharray:`${Math.max(0,length)} ${Math.max(0,trackLength)+1}`,dashoffset:String(-Math.max(0,start))};}
export function nearestTrackOffset(path,length,x,y){
 const steps=scrollbarConfig.SEGMENTS,step=length/steps;
 const distance=offset=>{const point=path.getPointAtLength(offset);return (point.x-x)**2+(point.y-y)**2;};
 let best=0,minimum=Infinity;
 for(let index=0;index<=steps;index++){const offset=index*step,value=distance(offset);if(value<minimum){minimum=value;best=offset;}}
 let low=Math.max(0,best-step),high=Math.min(length,best+step);
 for(let index=0;index<18;index++){const a=low+(high-low)/3,b=high-(high-low)/3;if(distance(a)<distance(b))high=b;else low=a;}
 return (low+high)/2;
}

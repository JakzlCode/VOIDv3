import test from 'node:test';
import assert from 'node:assert/strict';
import {trackPath,trackGeometry,thumbStroke,borderRadii,nearestTrackOffset,thumbMetrics,scrollbarConfig} from '../public/scroll-geometry.js';

test('track reproduces the reference circular arcs, insets and inward bottom extension',()=>{
 assert.deepEqual(scrollbarConfig,{OFFSET:7,EXTRA_INSET:2,MIN_START_RATIO:.8,MIN_THUMB:20,SEGMENTS:50});
 assert.equal(trackPath(300,500,50),'M 240 7 L 250 7 A 43 43 0 0 1 293 50 L 293 450 A 43 43 0 0 1 250 493 L 240 493');
 assert.equal(trackPath(300,500,20),'M 267 7 L 280 7 A 13 13 0 0 1 293 20 L 293 480 A 13 13 0 0 1 280 493 L 267 493');
 assert.match(trackPath(300,500,100),/A 93 93/);
 assert.doesNotMatch(trackPath(300,500,0),/A|Q/);
 assert.match(trackPath(70,90,12),/A 5 5/);
 assert.equal(thumbMetrics(500,10,10000,0).base,20);
});
test('tracks respect unequal elliptical and percentage corner radii and CSS overlap limits',()=>{
 const corners=borderRadii({borderTopRightRadius:'20% 10%',borderBottomRightRadius:'40px 60px'},300,500);
 assert.deepEqual(corners.topRight,{x:60,y:50});assert.deepEqual(corners.bottomRight,{x:40,y:60});
 const path=trackPath(300,500,corners);assert.match(path,/A 53 43/);assert.match(path,/A 33 53/);
 assert.match(trackPath(100,100,200),/A 43 43/);
 assert.match(trackPath(300,500,50,'x'),/A 43 43 0 0 0/);
});
const rightEdge={getPointAtLength(offset){return offset<=10?{x:offset,y:0}:offset<90?{x:10,y:offset-10}:{x:100-offset,y:80};}};
test('thumb rendering follows the exact SVG curve with a continuous dashed stroke',()=>{
 for(const length of [80,200,500,1200])for(const scale of [.75,1,1.25,1.5,2,3]){
  const stroke=thumbStroke(length*scale,12.5*scale,20.25*scale);assert.equal(stroke.dasharray,`${20.25*scale} ${length*scale+1}`);assert.equal(stroke.dashoffset,String(-12.5*scale));
 }
});
test('drag projection distinguishes points on the same horizontal corner segment',()=>{
 assert(Math.abs(nearestTrackOffset(rightEdge,100,3,0)-3)<.02);
 assert(Math.abs(nearestTrackOffset(rightEdge,100,10,32)-42)<.02);
 assert(Math.abs(nearestTrackOffset(rightEdge,100,4,80)-96)<.02);
 assert(Math.abs(nearestTrackOffset(rightEdge,100,0,80)-100)<.02);
});
test('normal scrolling uses only the straight edge and elasticity bends only the pulled corner',()=>{
 const resting=trackGeometry(300,500,16,'y',0);
 assert.equal(resting.path,'M 293 16 L 293 484');assert.equal(resting.restingLength,468);
 const top=trackGeometry(300,500,16,'y',24),bottom=trackGeometry(300,500,16,'y',-24);
 assert.equal(top.path,'M 275 7 L 284 7 A 9 9 0 0 1 293 16 L 293 484');
 assert.equal(bottom.path,'M 293 16 L 293 484 A 9 9 0 0 1 284 493 L 275 493');
 assert.equal(top.restingLength,resting.restingLength);assert.equal(bottom.restingLength,resting.restingLength);
 for(const pull of [1,4,8,12,20]){
  const path=trackGeometry(300,500,16,'y',pull).path;
  assert.equal((path.match(/\bA\b/g)||[]).length,1);assert(path.endsWith('L 293 484'));
 }
 assert.equal(trackGeometry(300,500,16,'y',0).path,resting.path);
 assert.equal(trackGeometry(300,500,16,'x',30).path,trackGeometry(300,500,16,'x',0).path);
 assert.doesNotMatch(trackGeometry(300,500,0,'y',30).path,/A/);
});
test('growing a curved rail cannot make the thumb larger during overscroll',()=>{
 const resting=thumbMetrics(468,400,420,0),pulled=thumbMetrics(492,400,420,0,24,468);
 assert.equal(pulled.base,resting.base);assert(pulled.size<resting.size);
});
test('elasticity scales maximum sideways reach at both boundaries, beyond the old fixed wrap limit',()=>{
 for(const direction of [1,-1]){
  const reaches=[];
  for(const strength of [25,50,100,150,200]){
   const {path,restingLength}=trackGeometry(300,500,16,'y',40*direction,strength);
   const values=path.match(/-?\d+(?:\.\d+)?/g).map(Number),x=direction>0?values[0]:values.at(-2);
   reaches.push(293-x);assert.equal(restingLength,468);
  }
  for(let index=1;index<reaches.length;index++)assert(reaches[index]>reaches[index-1]);
  assert.equal(reaches[0],4.5);assert.equal(reaches[2],18);assert.equal(reaches[4],36);
 }
});
test('strength does not bend a resting scrollbar or push a pull past the opposite corner',()=>{
 for(const strength of [25,100,200]){
  assert.equal(trackGeometry(300,500,16,'y',0,strength).path,'M 293 16 L 293 484');
  assert.equal(trackGeometry(300,500,16,'x',40,strength).path,trackGeometry(300,500,16,'x',0,strength).path);
  for(const pull of [-80,80]){
   const path=trackGeometry(60,200,100,'y',pull,strength).path;
   const values=path.match(/-?\d+(?:\.\d+)?/g).map(Number),x=pull>0?values[0]:values.at(-2);
   assert(values.every(Number.isFinite));assert(x>=30&&x<=53);
  }
 }
});
test('an old elastic offset cannot pin the thumb after the page has scrolled into its interior',()=>{
 for(const offset of [-30,30]){
  const earlier=thumbMetrics(468,200,1000,200,offset,468),later=thumbMetrics(468,200,1000,600,offset,468);
  assert(earlier.start>0);assert(later.start>earlier.start);assert(later.start+later.size<468);
 }
});
test('fractional top and bottom positions pin the compressed thumb to the matching end of the curved track',()=>{
 const top=thumbMetrics(492,200,1000,.75,20,468),bottom=thumbMetrics(492,200,1000,799.25,-20,468);
 assert.equal(top.start,0);assert.equal(bottom.start+bottom.size,492);assert.equal(top.size,bottom.size);assert.equal(top.base,bottom.base);
 assert(top.size>=14&&top.size<=top.base);
});

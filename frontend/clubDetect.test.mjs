import test from 'node:test';
import assert from 'node:assert/strict';
import {detectShaftCandidate} from './.test/clubDetect.js';
const w=160,h=120,anchor={x:40/w,y:60/h,confidence:1};
function synthetic(angles=[],invert=false,length=74){
 const pixels=new Uint8Array(w*h).fill(invert?200:40);
 for(const theta of angles){
  const a=theta*Math.PI/180;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const dx=x-40,dy=y-60,along=dx*Math.cos(a)+dy*Math.sin(a),across=-dx*Math.sin(a)+dy*Math.cos(a);
   if(along>=5&&along<=length&&Math.abs(across)<=1.2)pixels[y*w+x]=invert?25:220;
  }
 }
 return {width:w,height:h,pixels};
}
const angleError=(a,b)=>Math.min(Math.abs(a-b),360-Math.abs(a-b));
test('bright and dark visible straight ridges yield approximate angle and extent',()=>{
 for(const theta of [0,26,332,80])for(const invert of [true,false]){
  const result=detectShaftCandidate(synthetic([theta],invert),anchor);
  assert.ok(result.candidate,JSON.stringify({theta,invert,result}));
  assert.ok(angleError(result.candidate.angleDeg,theta)<=4);
  assert.ok(result.candidate.lengthPx>=32);
 }
});
test('flat image, short unrelated line, intersecting comparable rays abstain',()=>{
 for(const image of [synthetic(),synthetic([0],false,14),synthetic([25,335])])assert.equal(detectShaftCandidate(image,anchor).candidate,null);
});
test('invalid grip or untrustworthy geometry abstains',()=>{
 assert.equal(detectShaftCandidate(synthetic([0]),{...anchor,confidence:.2}).candidate,null);
 assert.equal(detectShaftCandidate(synthetic([0]),{...anchor,x:-1}).candidate,null);
});

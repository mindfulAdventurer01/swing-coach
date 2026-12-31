/**
 * Local grayscale patch matching for manually seeded club endpoints.
 * Not a golf-club detector. Only propagates visible initial image patches over
 * a small neighborhood; ambiguous/low-texture matches are rejected.
 */
export type Gray={width:number;height:number;pixels:Uint8Array};
export type Pixel={x:number;y:number};
export type PatchMatch={point:Pixel;score:number;margin:number};
const finite=(p:Pixel)=>Number.isFinite(p.x)&&Number.isFinite(p.y);
function inside(g:Gray,p:Pixel,r:number){return finite(p)&&p.x>=r&&p.y>=r&&p.x<g.width-r&&p.y<g.height-r}
function sample(g:Gray,p:Pixel,r:number):{values:number[];mean:number;energy:number}|null{
 const x=Math.round(p.x),y=Math.round(p.y);
 if(!inside(g,{x,y},r))return null;
 const values:number[]=[];let sum=0,sum2=0;
 for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const v=g.pixels[(y+dy)*g.width+x+dx];values.push(v);sum+=v;sum2+=v*v;}
 const mean=sum/values.length,energy=sum2-sum*mean;
 return energy/values.length>=45?{values,mean,energy}:null;
}
export function matchPatch(prev:Gray,next:Gray,point:Pixel,searchRadius=18,patchRadius=4):PatchMatch|null{
 if(prev.width!==next.width||prev.height!==next.height||prev.pixels.length!==prev.width*prev.height||next.pixels.length!==next.width*next.height)return null;
 const tpl=sample(prev,point,patchRadius);
 if(!tpl)return null;
 const ox=Math.round(point.x),oy=Math.round(point.y),n=tpl.values.length;
 const bestCandidates:{x:number;y:number;score:number}[]=[];
 let best:{x:number;y:number;score:number}|null=null;
 for(let y=Math.max(patchRadius,oy-searchRadius);y<=Math.min(next.height-patchRadius-1,oy+searchRadius);y++)for(let x=Math.max(patchRadius,ox-searchRadius);x<=Math.min(next.width-patchRadius-1,ox+searchRadius);x++){
  let sum=0,ss=0,cross=0,k=0;
  for(let dy=-patchRadius;dy<=patchRadius;dy++)for(let dx=-patchRadius;dx<=patchRadius;dx++){
   const v=next.pixels[(y+dy)*next.width+x+dx];sum+=v;ss+=v*v;cross+=(tpl.values[k++]-tpl.mean)*v;
  }
  const energy=ss-sum*sum/n;
  if(energy/n<45)continue;
  const score=cross/Math.sqrt(tpl.energy*energy);
  if(!Number.isFinite(score))continue;
  const candidate={x,y,score};bestCandidates.push(candidate);
  if(!best||score>best.score)best=candidate;
 }
 if(!best||best.score<.80)return null;
 const second=bestCandidates.reduce((m,c)=>Math.hypot(c.x-best!.x,c.y-best!.y)>3?Math.max(m,c.score):m,-1);
 const margin=best.score-second;
 if(margin<.075)return null;
 return {point:{x:best.x,y:best.y},score:Math.max(0,Math.min(1,best.score)),margin};
}
export type Pair={grip:Pixel;clubhead:Pixel};
export type PairMatch={pair:Pair;score:number};
export function trackClubPair(prev:Gray,next:Gray,pair:Pair,radius=18):PairMatch|null{
 const g=matchPatch(prev,next,pair.grip,radius),c=matchPatch(prev,next,pair.clubhead,radius);
 if(!g||!c)return null;
 // Test that the matched patches also return to the previous locations.
 const bg=matchPatch(next,prev,g.point,radius),bc=matchPatch(next,prev,c.point,radius);
 if(!bg||!bc||Math.hypot(bg.point.x-pair.grip.x,bg.point.y-pair.grip.y)>2.5||Math.hypot(bc.point.x-pair.clubhead.x,bc.point.y-pair.clubhead.y)>2.5)return null;
 const oldLength=Math.hypot(pair.grip.x-pair.clubhead.x,pair.grip.y-pair.clubhead.y),newLength=Math.hypot(g.point.x-c.point.x,g.point.y-c.point.y);
 if(oldLength<12||newLength<12||newLength/oldLength<.55||newLength/oldLength>1.7)return null;
 const ox=pair.clubhead.x-pair.grip.x,oy=pair.clubhead.y-pair.grip.y,nx=c.point.x-g.point.x,ny=c.point.y-g.point.y;
 if((ox*nx+oy*ny)/(oldLength*newLength)<.25)return null; // reject abrupt projected endpoint reversal
 return {pair:{grip:g.point,clubhead:c.point},score:Math.min(g.score,c.score,bg.score,bc.score)};
}

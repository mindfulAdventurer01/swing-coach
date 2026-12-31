import type {Point} from './coaching.js';
import type {Gray} from './clubTrack.js';
/** Experimental local line candidate search, seeded by hand location only.
 * Distal point marks visible ridge extent, not a detected clubhead.
 * Scores are contrast/coverage heuristics, not probabilities. */
export type ShaftCandidate={anchor:Point;distal:Point;angleDeg:number;lengthPx:number;score:number;coverage:number};
type Ray={angle:number;length:number;score:number;coverage:number};
const sample=(g:Gray,x:number,y:number):number|null=>{
 if(x<0||y<0||x>=g.width-1||y>=g.height-1)return null;
 const i=Math.floor(x),j=Math.floor(y),dx=x-i,dy=y-j,k=j*g.width+i;
 return (1-dy)*((1-dx)*g.pixels[k]+dx*g.pixels[k+1])+dy*((1-dx)*g.pixels[k+g.width]+dx*g.pixels[k+g.width+1]);
};
export function detectShaftCandidate(g:Gray,anchor:Point):{candidate:ShaftCandidate|null;reason:string}{
 const {width:w,height:h,pixels}=g;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<32||h<32||w>640||h>640||pixels.length!==w*h||
 !Number.isFinite(anchor.x)||!Number.isFinite(anchor.y)||anchor.x<0||anchor.x>1||anchor.y<0||anchor.y>1||!Number.isFinite(anchor.confidence)||anchor.confidence<.65||anchor.confidence>1)return {candidate:null,reason:'No usable grip location or image.'};
 const x=anchor.x*w,y=anchor.y*h,short=Math.min(w,h),start=Math.max(7,Math.round(short*.045)),minLength=Math.max(24,short*.22),maxLength=Math.min(Math.hypot(w,h)*.8,short*1.3);
 const rays:Ray[]=[];
 // Narrow, sign-consistent center ridge against both flanks. Length extends only
 // over observed contrast; require coverage, tolerate a few isolated gaps.
 for(let angle=0;angle<360;angle+=2){
  const a=angle*Math.PI/180,ux=Math.cos(a),uy=Math.sin(a),nx=-uy,ny=ux;
  for(const polarity of [-1,1]){
   let total=0,hits=0,sum=0,misses=0,lastHit=0;
   let best:Ray|null=null;
   for(let d=start;d<=maxLength;d+=2){
    const px=x+ux*d,py=y+uy*d,c=sample(g,px,py),l=sample(g,px+3*nx,py+3*ny),r=sample(g,px-3*nx,py-3*ny);
    if(c===null||l===null||r===null)break;
    total++;const contrast=Math.min(polarity*(c-l),polarity*(c-r));
    if(contrast>=16){hits++;sum+=Math.min(contrast,100)/100;lastHit=d;misses=0;}else misses++;
    if(misses>=5)break;
    const coverage=hits/total;
    if(d>=minLength&&lastHit===d&&coverage>=.72&&sum/total>=.22){
     const score=(sum/total)*.65+coverage*.2+Math.min(d/short,1)*.15;
     if(!best||score>best.score)best={angle,length:d,score,coverage};
    }
   }
   if(best)rays.push(best);
  }
 }
 rays.sort((a,b)=>b.score-a.score);
 const best=rays[0];
 if(!best||best.score<.43)return {candidate:null,reason:'No continuous high-contrast shaft-like ridge near the grip.'};
 const separation=(a:number,b:number)=>Math.min(Math.abs(a-b),360-Math.abs(a-b));
 const second=rays.find(r=>separation(r.angle,best.angle)>=9);
 if(second&&best.score-second.score<.075)return {candidate:null,reason:'Multiple competing line candidates; place endpoints manually.'};
 const a=best.angle*Math.PI/180,distal={x:(x+Math.cos(a)*best.length)/w,y:(y+Math.sin(a)*best.length)/h,confidence:best.score};
 if(distal.x<0||distal.x>1||distal.y<0||distal.y>1)return {candidate:null,reason:'Candidate leaves the visible image.'};
 return {candidate:{anchor:{...anchor},distal,angleDeg:best.angle,lengthPx:best.length,score:best.score,coverage:best.coverage},reason:'Experimental visible line candidate; verify manually. The distal extent is not a detected clubhead.'};
}

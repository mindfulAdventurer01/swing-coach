import {distance,midpoint} from './coaching.js';
import type {Frame,Marks,Point} from './coaching.js';

export const checkpointNames=['Address','Top','Impact','Finish'] as const;
export type Checkpoint=typeof checkpointNames[number];
export type Candidate={phase:Checkpoint;t:number;quality:'tentative';evidence:string};
export type CandidateResult={candidates:Candidate[];message:string;usableSamples:number;coverage:number};
type Sample={t:number;x:number;y:number;torso:number};
const reliable=(p:Point|undefined):p is Point=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&Number.isFinite(p.confidence)&&p.confidence>=.65&&p.confidence<=1;
const median=(a:number[])=>{const s=[...a].sort((x,y)=>x-y);return s[Math.floor(s.length/2)]};
const speed=(a:Sample,b:Sample,scale:number)=>Math.hypot(b.x-a.x,b.y-a.y)/scale/(b.t-a.t);

/**
 * Screen-space proposal, not confirmed golf events or a calibrated probability.
 * Requires a steady address, wrist elevation/return and sustained follow-through.
 * The algorithm abstains rather than interpolating across occlusion.
 */
export function proposeCheckpoints(frames:Frame[],marks:Marks,aspect:number,shot:string,checkRepeat=true):CandidateResult{
 const empty=(message:string,usableSamples=0,coverage=0):CandidateResult=>({candidates:[],message,usableSamples,coverage});
 if(!Number.isFinite(aspect)||aspect<=0)return empty('Video dimensions are not available.');
 if(['Chip','Pitch','Punch'].includes(shot))return empty('This checkpoint heuristic is for full, three-quarter and half swings. Mark this shot manually.');
 const good:Sample[]=[];
 for(const f of frames){
  const w=midpoint(f.pose.left_wrist,f.pose.right_wrist),s=midpoint(f.pose.left_shoulder,f.pose.right_shoulder),h=midpoint(f.pose.left_hip,f.pose.right_hip);
  if(!reliable(w)||!reliable(s)||!reliable(h)||!Number.isFinite(f.t))continue;
  const scale=distance(s,h,aspect);
  if(scale<.035||scale>1.5)continue;
  good.push({t:f.t,x:(w.x-s.x)*aspect,y:w.y-s.y,torso:scale});
 }
 good.sort((a,b)=>a.t-b.t);
 const coverage=frames.length?good.length/frames.length:0;
 if(good.length<18||coverage<.60)return empty('Not enough reliable wrist and torso samples. Use manual checkpoints.',good.length,coverage);
 // Retain only contiguous samples, allowing a maximum ~4 frame gap at 30Hz.
 const segments:Sample[][]=[];
 for(const p of good){
  const seg=segments.at(-1),prev=seg?.at(-1);
  if(!seg||!prev||p.t-prev.t>.13)segments.push([p]);
  else if(p.t>prev.t)seg.push(p);
 }
 const minRise=shot==='Half swing'?.14:.24;
 const proposed:Candidate[]=[];
 let completeSequences=0;
 const options=segments.filter(s=>s.length>=18&&s.at(-1)!.t-s[0].t>=.6).filter(s=>marks.Address===undefined|| (marks.Address>=s[0].t-.07&&marks.Address<=s.at(-1)!.t+.07)).filter(s=>marks.Impact===undefined|| (marks.Impact>=s[0].t-.07&&marks.Impact<=s.at(-1)!.t+.07));
 for(const raw of options){
  const scale=median(raw.map(x=>x.torso));
  const s=raw.map((p,i)=>({...p,x:median(raw.slice(Math.max(0,i-1),i+2).map(x=>x.x)),y:median(raw.slice(Math.max(0,i-1),i+2).map(x=>x.y))}));
  const nearest=(t:number)=>s.reduce((best,p,i)=>Math.abs(p.t-t)<Math.abs(s[best].t-t)?i:best,0);
  const quiet=(a:number,b:number)=>b>a&&s[b].t-s[a].t>=.14&&s.slice(a+1,b+1).every((p,i)=>speed(s[a+i],p,scale)<.45);
  let address=marks.Address!==undefined?nearest(marks.Address):-1;
  if(address<0){
   // A stable pocket followed by a substantial upward hand movement.
   for(let i=4;i<s.length-5;i++){
    const start=Math.max(0,i-5);
    if(!quiet(start,i))continue;
    const forward=s.slice(i+1).find(p=>p.t-s[i].t>.09&&p.t-s[i].t<.8&&(s[i].y-p.y)/scale>minRise*.65);
    if(forward){address=i;break;}
   }
  }
  if(address<0||address>=s.length-5)continue;
  const baseY=s[address].y;
  let top=-1,impact=-1;
  const limit=marks.Impact!==undefined?nearest(marks.Impact):s.length-1;
  if(marks.Top!==undefined){
   top=nearest(marks.Top);
   if(top<=address||top>=limit)continue;
  }else{
   // First pronounced elevation minimum followed by a measurable descent.
   for(let i=address+3;i<limit-2;i++){
    if((baseY-s[i].y)/scale<minRise||s[i].t-s[address].t<.15)continue;
    if(s[i].y>s[i-1].y||s[i].y>s[i+1].y)continue;
    const later=s.slice(i+2,limit+1).find(p=>p.t-s[i].t>=.08&&(p.y-s[i].y)/scale>=minRise*.65);
    if(later){top=i;break;}
   }
  }
  if(top<0)continue;
  if(marks.Impact!==undefined)impact=nearest(marks.Impact);
  else{
   for(let i=top+2;i<s.length;i++){
    if(s[i].t-s[top].t<.09)continue;
    if((s[i].y-s[top].y)/scale>=minRise*.75&&Math.abs(s[i].y-baseY)/scale<=.22){impact=i;break;}
   }
  }
  if(impact<=top||!(s[address].t<s[top].t&&s[top].t<s[impact].t))continue;
  // A full sequence must contain actual wrist motion rather than stationary/noisy clips.
  if((baseY-s[top].y)/scale<minRise|| (s[impact].y-s[top].y)/scale<minRise*.55)continue;
  completeSequences++;
  if(completeSequences>1)return empty('More than one plausible swing sequence. Trim the clip or confirm address and impact manually.',good.length,coverage);
  let finish=-1;
  const add=(phase:Checkpoint,i:number,evidence:string)=>{if(marks[phase]===undefined)proposed.push({phase,t:s[i].t,quality:'tentative',evidence})};
  add('Address',address,'Quiet wrist position before sustained upward movement.');
  add('Top',top,'Pronounced wrist elevation followed by downward movement.');
  add('Impact',impact,'Wrists return near address height; ball contact is not detected.');
  if(marks.Finish===undefined){
   for(let i=impact+5;i<s.length;i++){
    if(s[i].t-s[impact].t<.18)continue;
    const from=Math.max(impact+1,i-5);
    if(quiet(from,i)&&s.slice(impact+1,from+1).some(p=>Math.hypot(p.x-s[impact].x,p.y-s[impact].y)/scale>.17)){
      finish=i;add('Finish',i,'Wrist movement settles after the return-height candidate.');break;
    }
   }
  }
  if(checkRepeat&&Object.keys(marks).length===0&&finish>=0){
   const suffix=frames.filter(f=>f.t>=s[finish].t);
   if(suffix.length>=18&&proposeCheckpoints(suffix,{},aspect,shot,false).candidates.some(c=>c.phase==='Impact'))return empty('More than one plausible swing sequence. Trim the clip or confirm address and impact manually.',good.length,coverage);
  }
 }
 return {candidates:proposed,usableSamples:good.length,coverage,message:proposed.length?'Review and confirm each candidate. No checkpoint is applied automatically.':'No reliable unconfirmed sequence found. Confirm checkpoints manually or try a steadier clip.'};
}
export function canMark(current:Marks,phase:Checkpoint,t:number):boolean{
 if(!Number.isFinite(t)||t<0)return false;
 const i=checkpointNames.indexOf(phase);
 return checkpointNames.every((name,j)=>j===i||current[name]===undefined||(j<i?current[name]!<t:current[name]!>t));
}

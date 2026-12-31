import {comparable,type Review,type Snapshot} from './review.js';
import {validMeasurement} from './measurement.js';
import type {Feedback} from './coaching.js';
import {positionName} from './positions.js';

export type Pattern='single'|'repeated'|'mixed'|'recovered';
function sameClip(a:Review,b:Review){
 const x=a.clipIdentity?.fingerprint?.digest,y=b.clipIdentity?.fingerprint?.digest;
 return a.id===b.id||(x&&y?x===y:a.videoName===b.videoName);
}
function eligible(f:Feedback){
 return ['good','warn','bad'].includes(f.state)&&f.confidence!==null&&Number.isFinite(f.confidence)&&f.confidence>=.65&&f.confidence<=1&&
 (!f.measurement||validMeasurement(f.id,f.measurement,f.value,f.state));
}
function side(r:Review,s:Snapshot,f:Feedback){
 if(!f.measurement||!s.position)return null;
 if(f.state==='good')return 'inside';
 const t=r.profile.positionTargets?.[s.position],p=r.profile;
 const centers:Record<string,number|null|undefined>={
  head:0,torso:0,hipdrift:0,shaft:t?.shaftTarget??(s.position==='P7'?p.shaftTarget:null),
  hinge:t?.hingeTarget,arm:t?.armTarget,posture:t?.postureTarget,stance:t?.stanceTarget==null?null:t.stanceTarget*100,
  elbow:t?.elbowTarget??(s.position==='P4'?p.topElbowTarget:s.position==='P7'?p.impactElbowTarget:null)
 };
 const center=centers[f.id];
 return center==null||f.measurement.value===center?null:f.measurement.value>center?'above':'below';
}
export function practiceRanking(current:Review,history:Review[]){
 const recent:Review[]=[];
 if(!current.profile.enabled)return {ranked:[],patterns:[]};
 for(const r of [...history].sort((a,b)=>b.created.localeCompare(a.created))){
  if(sameClip(r,current)||recent.some(x=>sameClip(x,r))||!comparable(current,r))continue;
  recent.push(r);
  if(recent.length===5)break;
 }
 const results=current.snapshots.flatMap(s=>s.feedback.filter(eligible).map(feedback=>{
  const {position,phase,t}=s,metric=feedback.id,direction=side(current,s,feedback);
  let above=0,below=0,observed=0;
  if(position&&phase===positionName[position]&&direction)for(const r of [current,...recent]){
   const snap=r.snapshots.find(x=>x.position===position&&x.phase===phase);
   const f=snap?.feedback.find(x=>x.id===metric&&x.target===feedback.target);
   if(!snap||!f||!eligible(f))continue;
   const d=side(r,snap,f);
   if(!d)continue;
   observed++;
   if(d==='above')above++;
   if(d==='below')below++;
  }
  const repeats=Math.max(above,below);
  const pattern:Pattern=feedback.state==='good'?(repeats>=2?'recovered':'single'):above&&below?'mixed':repeats>=2?'repeated':'single';
  const summary=pattern==='mixed'?above+' above and '+below+' below the band in '+observed+' graded swings. Check consistency before changing technique.':
   pattern==='recovered'?'Within target now after '+repeats+' prior misses '+(above>=below?'above':'below')+' the band. Repeat this position.':
   pattern==='repeated'?repeats+' of '+observed+' graded swings '+direction+' the band at this checkpoint.':
   'This swing is flagged. A repeat in the same direction has not been established.';
  return {position,phase,t,feedback,pattern,summary,observed,repeats,above,below};
 }));
 // Practice order reflects repeated evidence, then current severity. Avoid ranking
 // based on incomparable units or the number of checkpoints manually marked.
 const weight=(x:typeof results[number])=>x.pattern==='repeated'?2:x.pattern==='mixed'?0:1;
 const sorted=results.filter(x=>x.feedback.state!=='good').sort((a,b)=>weight(b)-weight(a)||
  Number(b.feedback.state==='bad')-Number(a.feedback.state==='bad')||b.repeats-a.repeats||a.t-b.t);
 const ranked=sorted.filter((x,i)=>sorted.findIndex(y=>y.feedback.id===x.feedback.id)===i).slice(0,2);
 return {ranked,patterns:results.filter(x=>x.pattern!=='single')};
}

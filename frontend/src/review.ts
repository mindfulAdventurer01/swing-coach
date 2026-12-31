import {validCapture,validMeasurement,sameCamera,type Capture} from './measurement.js';
import {evaluate} from './coaching.js';
import type {Feedback,Marks,Pose,Profile} from './coaching.js';
import {allMarks,positions,positionName,positionPhase,validPositionMarks} from './positions.js';
import type {DetailMarks,Position,PositionTarget} from './positions.js';
import {compatiblePins} from './scenarioCatalog.js';
import {targetFields,isProfile} from './referenceProfiles.js';

export type Snapshot={phase:string;position?:Position;t:number;feedback:Feedback[]};
export type Review={capture?:Capture;clipIdentity?:{size:number;fingerprint:{algorithm:'sampled-sha256-v1';digest:string}|null};evidencePolicy?:'frame-matched-v1'|'frame-matched-v2';id:string;created:string;videoName:string;profile:Profile;snapshots:Snapshot[];mode:string;aspect:number};
export function checkpointsReviewed(marks:Marks,poseAt:(t:number)=>Pose,profile:Profile,aspect:number,details?:DetailMarks):Snapshot[]{
 if(marks.Address===undefined||marks.Top===undefined||marks.Impact===undefined||!(marks.Address<marks.Top&&marks.Top<marks.Impact))return [];
 const base=poseAt(marks.Address);
 if(details===undefined)return (['Top','Impact'] as const).map(phase=>({phase,t:marks[phase]!,feedback:evaluate(poseAt(marks[phase]!),base,phase,profile,aspect)}));
 if(!validPositionMarks(marks,details))return [];
 const all=allMarks(marks,details);
 return positions.filter(p=>all[p]!==undefined).map(position=>({phase:positionName[position],position,t:all[position]!,feedback:evaluate(poseAt(all[position]!),base,positionPhase(position),profile,aspect,position)}));
}
export function practicePriorities(snapshots:Snapshot[]){
 const groups=new Map<string,{phase:string;position?:Position;t:number;feedback:Feedback;affected:string[];bad:number;warn:number;measured:number}>();
 for(const s of snapshots)for(const r of s.feedback){
  if(!['good','warn','bad'].includes(r.state))continue;
  const label=s.position||s.phase;
  let g=groups.get(r.id);
  if(!g){g={phase:s.phase,position:s.position,t:s.t,feedback:r,affected:[],bad:0,warn:0,measured:0};groups.set(r.id,g);}
  g.measured++;
  if(r.state==='bad'||r.state==='warn'){
   g.affected.push(label);if(r.state==='bad')g.bad++;else g.warn++;
   if(g.feedback.state==='good'||(g.feedback.state==='warn'&&r.state==='bad')){g.feedback=r;g.t=s.t;g.phase=s.phase;g.position=s.position;}
  }
 }
 return [...groups.values()].filter(g=>g.bad+g.warn>0).sort((a,b)=>(b.bad*2+b.warn)-(a.bad*2+a.warn)||b.bad-a.bad).slice(0,2);
}
export function positiveHighlights(snapshots:Snapshot[]){
 const counts=new Map<string,{name:string;good:number;flagged:number}>();
 for(const s of snapshots)for(const f of s.feedback){if(!['good','warn','bad'].includes(f.state))continue;const x=counts.get(f.id)||{name:f.name,good:0,flagged:0};if(f.state==='good')x.good++;else x.flagged++;counts.set(f.id,x);}
 return [...counts.values()].filter(x=>x.good>0&&x.flagged===0).sort((a,b)=>b.good-a.good).slice(0,2);
}
export function comparable(a:Review,b:Review){
 const p=a.profile,q=b.profile;
 return sameCamera(a.capture,b.capture)&&a.evidencePolicy===b.evidencePolicy&&p.gradeScope===q.gradeScope&&compatiblePins(p,q)&&p.club===q.club&&p.shot===q.shot&&p.view===q.view&&p.handed===q.handed&&p.enabled===q.enabled&&p.headMax===q.headMax&&p.torsoMax===q.torsoMax&&p.shaftTarget===q.shaftTarget&&p.shaftTolerance===q.shaftTolerance&&(p.hipMax??null)===(q.hipMax??null)&&(p.topElbowTarget??null)===(q.topElbowTarget??null)&&(p.impactElbowTarget??null)===(q.impactElbowTarget??null)&&(p.elbowTolerance??12)===(q.elbowTolerance??12)&&(['topHeadMax','impactHeadMax','topTorsoMax','impactTorsoMax','topHipMax','impactHipMax'] as const).every(k=>(p[k]??null)===(q[k]??null))&&positions.every(code=>Object.keys(targetFields).every(field=>{
 const k=field as keyof PositionTarget;return (p.positionTargets?.[code]?.[k]??null)===(q.positionTargets?.[code]?.[k]??null);
 }))&&Math.abs(a.aspect-b.aspect)<.02&&a.mode===b.mode;
}
export function compareSnapshots(a:Snapshot[],b:Snapshot[]){
 return a.flatMap(s=>s.feedback.filter(x=>x.state!=='unknown'&&x.id!=='hip'&&x.id!=='shoulder').flatMap(x=>{
  const old=b.find(r=>r.position&&s.position?r.position===s.position:r.phase===s.phase)?.feedback.find(r=>r.id===x.id);
  return old&&old.state!=='unknown'?[{phase:s.position?s.position+' '+s.phase:s.phase,id:x.id,name:x.name,current:x.value,previous:old.value,currentState:x.state,previousState:old.state}]:[];
 }));
}
/** Count per review, not per frame. Only reviews with a comparable selected profile count. */
export function recurringIssues(current:Review,history:Review[]){
 const seen=new Set([current.videoName]);const matched=history.filter(h=>{if(h.id===current.id||seen.has(h.videoName)||!comparable(current,h))return false;seen.add(h.videoName);return true;}).slice(0,5);
 const reviews=[current,...matched];
 const map=new Map<string,{name:string;flagged:number;observed:number}>();
 for(const review of reviews){
  const perSwing=new Map<string,{name:string;flagged:boolean}>();
  for(const s of review.snapshots)for(const r of s.feedback){
   if(!['good','warn','bad'].includes(r.state))continue;
   const found=perSwing.get(r.id);perSwing.set(r.id,{name:r.name,flagged:!!found?.flagged||r.state!=='good'});
  }
  for(const [id,s] of perSwing){const a=map.get(id)||{name:s.name,flagged:0,observed:0};a.observed++;if(s.flagged)a.flagged++;map.set(id,a);}
 }
 return [...map.values()].filter(x=>x.flagged>=2&&x.observed>=2).sort((a,b)=>b.flagged-a.flagged||b.observed-a.observed).slice(0,3);
}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const str=(x:unknown,max:number)=>typeof x==='string'&&x.length<=max;
const finite=(x:unknown,lo:number,hi:number)=>typeof x==='number'&&Number.isFinite(x)&&x>=lo&&x<=hi;
export function validReview(x:unknown):x is Review{
 if(!obj(x)||typeof x.id!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(x.id)||typeof x.created!=='string'||!Number.isFinite(Date.parse(x.created))||typeof x.videoName!=='string'||!x.videoName||x.videoName.length>512||!isProfile(x.profile)||!finite(x.aspect,.05,20)||!(typeof x.mode==='string'&&['Manual','Automatic','Hybrid'].includes(x.mode))||!(x.evidencePolicy===undefined||typeof x.evidencePolicy==='string'&&['frame-matched-v1','frame-matched-v2'].includes(x.evidencePolicy)))return false;
 if(x.capture!==undefined&&!validCapture(x.capture,x.aspect as number))return false;
 if(x.clipIdentity!==undefined){
  const c=x.clipIdentity;if(!obj(c)||!Number.isSafeInteger(c.size)||!finite(c.size,1,Number.MAX_SAFE_INTEGER)||!(c.fingerprint===null||obj(c.fingerprint)&&c.fingerprint.algorithm==='sampled-sha256-v1'&&typeof c.fingerprint.digest==='string'&&/^[0-9a-f]{64}$/.test(c.fingerprint.digest)))return false;
 }
 if(!Array.isArray(x.snapshots)||!x.snapshots.length||x.snapshots.length>10)return false;
 const seen=new Set<string>();
 for(const s of x.snapshots){
  if(!obj(s)||!str(s.phase,100)||!finite(s.t,0,86400)||!(s.position===undefined||positions.includes(s.position as Position))||!Array.isArray(s.feedback)||s.feedback.length>64)return false;
  const key=String(s.position??s.phase);if(seen.has(key))return false;seen.add(key);
  const metrics=new Set<unknown>();
  for(const f of s.feedback){
   if(!obj(f)||!(typeof f.state==='string'&&['good','warn','bad','unknown','info'].includes(f.state))||!['id','name','value','target','reason','action'].every(k=>str(f[k],4096))||!(f.confidence===null||finite(f.confidence,0,1))||metrics.has(f.id))return false;
   if(f.measurement!==undefined&&!validMeasurement(f.id as string,f.measurement,f.value as string,f.state as string))return false;
   metrics.add(f.id);
  }
 }
 return true;
}
export function parseHistory(raw:string|null):Review[]{
 if(!raw)return[];
 try{const list=JSON.parse(raw);return Array.isArray(list)?list.filter(validReview).slice(0,50):[]}
 catch{return []}
}

/** At most two strengths and two corrections, scoped to the observed positions. */
export function summaryBullets(samples:Snapshot[]){
 const result:{kind:'keep'|'work'|'neutral';text:string}[]=[];
 const results=samples.flatMap(s=>s.feedback.map(f=>({phase:s.phase,f})));
 const good=results.filter(({f})=>f.state==='good');
 const issues=results.filter(({f})=>f.state==='bad'||f.state==='warn')
  .sort((a,b)=>Number(b.f.state==='bad')-Number(a.f.state==='bad'));
 const distinct=(items:typeof results)=>items.filter(({f},i)=>items.findIndex(x=>x.f.id===f.id)===i).slice(0,2);
 const describe=({phase,f}:typeof results[number])=>f.name.replace(/^Projected /,'')+' at '+phase+' · '+f.value;
 for(const item of distinct(good))result.push({kind:'keep',text:describe(item)+' (target '+item.f.target+').'});
 for(const item of distinct(issues))result.push({kind:'work',text:describe(item)+' (target '+item.f.target+'). '+item.f.action});
 if(!result.length){
  const measured=results.filter(({f})=>f.state==='info'&&f.value!=='—');
  const useful=measured.filter(({phase})=>phase!=='Address');
  for(const item of distinct(useful.length?useful:measured))result.push({kind:'neutral',text:describe(item)});
 }
 return result;
}

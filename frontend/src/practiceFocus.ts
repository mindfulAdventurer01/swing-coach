import {measurementUnit,validCapture,type Capture} from './measurement.js';
import type {Feedback,Profile} from './coaching.js';
import type {Review,Snapshot} from './review.js';
import type {Position} from './positions.js';
import {positions} from './positions.js';
import {comparable} from './review.js';
import {isProfile} from './referenceProfiles.js';

export const strikes=['Solid','Thin','Heavy','Heel','Toe','Other'] as const;
export type ShotLog={strike?:typeof strikes[number];carry?:number;goal?:number};
type Retest=Outcome&{clip:FocusClip;completed:string;note:string;shot?:ShotLog};
export const maxAttempts=20;
export function attempts(task:PracticeFocus){return [...(task.previous??[]),...(task.retest?[task.retest]:[])];}
function sameClip(a:FocusClip,b:FocusClip){return a.digest&&b.digest?a.digest===b.digest:a.name===b.name&&a.size===b.size;}
type Grade='good'|'warn'|'bad';
export type FocusClip={digest?:string;name:string;size:number};
type Observation={bandOffset?:number;state:Grade;value:string;target:string;t:number};
export type PracticeFocus={pattern?:'repeated'|'mixed';capture?:Capture;schema:1;id:string;created:string;status:'planned'|'rehearsed'|'retested';profile:Profile;mode:string;aspect:number;evidencePolicy:Review['evidencePolicy'];clip:FocusClip;phase:string;position?:Position;metric:string;name:string;baseline:Observation;note:string;previous?:Retest[];retest?:Retest};
const state=(x:unknown):x is Grade=>x==='good'||x==='warn'||x==='bad';
const str=(x:unknown,max=500):x is string=>typeof x==='string'&&x.length<=max;
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const finite=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const clipValid=(c:unknown):c is FocusClip=>obj(c)&&(c.digest===undefined||typeof c.digest==="string"&&/^[a-f0-9]{64}$/.test(c.digest))&&str(c.name,255)&&c.name.length>0&&finite(c.size,1,Number.MAX_SAFE_INTEGER);
const observationValid=(o:unknown):o is Observation=>obj(o)&&state(o.state)&&(o.bandOffset===undefined||finite(o.bandOffset,-60000,60000)&&(o.state==="good"?o.bandOffset===0:o.bandOffset!==0))&&str(o.value,100)&&str(o.target,160)&&finite(o.t,0,86400);
const obs=(f:Feedback,s:Snapshot):Observation=>({...(f.bandOffset===undefined?{}:{bandOffset:f.bandOffset}),state:f.state as Grade,value:f.value,target:f.target,t:s.t});
export function createPracticeFocus(r:Review,clip:FocusClip,phase:string,position:Position|undefined,metric:string,id:string,created:string,pattern?:import("./practiceRanking.js").Pattern):PracticeFocus|null{
 const s=r.snapshots.find(s=>position?s.position===position:s.phase===phase),f=s?.feedback.find(f=>f.id===metric);
 if(!s||!f||!finite(f.confidence,.65,1)||!['warn','bad'].includes(f.state)||!clipValid(clip)||!isProfile(r.profile)||!str(id,120)||!id||!str(created,100)||!finite(r.aspect,.05,20))return null;
 return {...(pattern==='repeated'||pattern==='mixed'?{pattern}:{}),...(r.capture?{capture:r.capture}:{}),schema:1,id,created,status:'planned',profile:structuredClone(r.profile),mode:r.mode,aspect:r.aspect,evidencePolicy:r.evidencePolicy,clip:{...clip},phase:s.phase,position:s.position,metric:f.id,name:f.name,baseline:obs(f,s),note:''};
}
export function parsePracticeFocus(raw:string|null):PracticeFocus|null{
 if(!raw||raw.length>60000)return null;
 try{
  const x=JSON.parse(raw);
  if(!obj(x)||x.schema!==1||!str(x.id,120)||!x.id||!str(x.created,100)||!['planned','rehearsed','retested'].includes(String(x.status))||!isProfile(x.profile)||!['Manual','Hybrid','Automatic'].includes(String(x.mode))||!finite(x.aspect,.05,20)||!['frame-matched-v1','frame-matched-v2'].includes(String(x.evidencePolicy))||!clipValid(x.clip)||!str(x.phase,70)||!str(x.metric,40)||!str(x.name,120)||!observationValid(x.baseline)||x.baseline.state==='good'||!str(x.note,500)||(x.position!==undefined&&!positions.includes(x.position as Position)))return null;
  if(x.pattern!==undefined&&x.pattern!=='mixed'&&x.pattern!=='repeated')return null;
  if(x.capture!==undefined&&!validCapture(x.capture,x.aspect))return null;
  if(x.status==='retested'){
   if(x.previous!==undefined&&(!Array.isArray(x.previous)||x.previous.length>=maxAttempts))return null;
   const seen=[x.clip];
   for(const r of [...(x.previous??[]),x.retest]){
    if(!obj(r)||!clipValid(r.clip)||!observationValid(r.observation)||r.observation.target!==x.baseline.target||!str(r.completed,100)||!str(r.note,500))return null;
    const candidate=r.clip;
    if(seen.some(c=>sameClip(c,candidate))||r.result!==gradeChange(x.baseline.state,r.observation.state))return null;
    if(r.shot!==undefined&&!validShot(r.shot))return null;
    seen.push(candidate);
   }
  }else if(x.retest!==undefined||x.previous!==undefined)return null;
  return x as unknown as PracticeFocus;
 }catch{return null;}
}
export function rehearseFocus(task:PracticeFocus,note:string):PracticeFocus{
 return task.status==='planned'?{...task,status:'rehearsed',note:note.slice(0,500)}:task;
}
type Outcome={observation:Observation;result:'toward target'|'away from target'|'same flag'};
export function compareFocus(task:PracticeFocus,current:Review,clip:FocusClip):{outcome:Outcome|null;reason:string}{
 if(task.status==='planned')return {outcome:null,reason:'Complete the rehearsal first.'};
 if(attempts(task).length>=maxAttempts)return {outcome:null,reason:'Set complete. Export your progress before starting a new focus.'};
 if(!clipValid(clip)||[task.clip,...attempts(task).map(a=>a.clip)].some(c=>sameClip(c,clip)))return {outcome:null,reason:'Import a different retest recording.'};
 const baselineReview:Review={capture:task.capture,id:task.id,created:task.created,videoName:task.clip.name,profile:task.profile,snapshots:[],mode:task.mode,aspect:task.aspect,evidencePolicy:task.evidencePolicy};
 if(!comparable(current,baselineReview))return {outcome:null,reason:'Match the original club, shot, view, hand, camera setup, geometry, mode, evidence and target bands.'};
 const s=current.snapshots.find(s=>task.position?s.position===task.position:s.phase===task.phase),f=s?.feedback.find(f=>f.id===task.metric);
 if(!s||!f||!finite(f.confidence,.65,1)||!state(f.state)||f.target!==task.baseline.target)return {outcome:null,reason:'Retest needs the same confirmed checkpoint and an eligible graded measurement.'};
 return {outcome:{observation:obs(f,s),result:gradeChange(task.baseline.state,f.state)},reason:'Matched to your original checkpoint and practice target.'};
}
function gradeChange(original:Grade,current:Grade):Outcome['result']{
 const rank={good:0,warn:1,bad:2},change=rank[current]-rank[original];
 return change<0?'toward target':change>0?'away from target':'same flag';
}
function validShot(x:unknown):x is ShotLog{
 return obj(x)&&Object.keys(x).every(k=>['strike','carry','goal'].includes(k))&&
 (x.strike===undefined||strikes.some(s=>s===x.strike))&&
 (x.carry===undefined||finite(x.carry,0,600))&&(x.goal===undefined||finite(x.goal,0,600));
}
export function completeFocus(task:PracticeFocus,current:Review,clip:FocusClip,note:string,completed:string,shot?:ShotLog):PracticeFocus|null{
 const {outcome}=compareFocus(task,current,clip);
 if(!outcome||!str(completed,100)||shot!==undefined&&!validShot(shot))return null;
 const next:PracticeFocus={...task,status:'retested',previous:attempts(task),retest:{clip:{...clip},...outcome,completed,note:note.slice(0,500),...(shot?{shot}:{} )}};
 return parsePracticeFocus(JSON.stringify(next));
}
const fmt=(n:number)=>n!==0&&Math.abs(n)<.005?'under 0.005':String(Number(Math.abs(n).toFixed(2)));
export function distanceChange(task:PracticeFocus,o:Observation){
 const start=task.baseline.bandOffset,end=o.bandOffset;
 if(start===undefined||end===undefined)return 'Distance unavailable';
 const diff=Math.abs(start)-Math.abs(end),unit=measurementUnit(task.metric)==='percent_address_torso'?' percentage points':'°';
 const delta=diff===0?'Same distance':fmt(diff)+unit+(diff>0?' closer':' farther');
 return delta+' · '+(end===0?'within target':fmt(end)+unit+(end<0?' below':' above'));
}
export function progress(task:PracticeFocus){
 const list=attempts(task),hits=list.filter(a=>a.observation.state==='good').length;
 let streak=0;
 for(const a of [...list].reverse()){if(a.observation.state!=='good')break;streak++;}
 const paired=list.flatMap(({shot:s})=>s?.carry!=null&&s.goal!=null?[Math.abs(s.carry-s.goal)]:[]);
 const solid=list.filter(a=>a.shot?.strike==='Solid').length,logged=list.filter(a=>a.shot?.strike).length;
 const carry=paired.length?fmt(paired.reduce((a,b)=>a+b,0)/paired.length)+' yd mean absolute carry error ('+paired.length+' logged)':'No paired carry entries';
 const summary=hits+' of '+list.length+' within target · '+streak+' consecutive on target · '+(logged?solid+' of '+logged+' strikes marked solid':'No strikes logged')+' · '+carry;
 const next=streak>=2?'Repeat at normal playing pace and check contact.':streak===1?'Repeat once more under the same conditions.':'Review the rehearsal and retest at a comfortable pace.';
 return {summary,next,hits,streak,logged,solid,paired};
}
export function shotText(s?:ShotLog){
 return [s?.strike,s?.goal==null?'':'Goal '+s.goal+' yd',s?.carry==null?'':'Carry '+s.carry+' yd'].filter(Boolean).join(' · ');
}
export function progressText(task:PracticeFocus){
 const {summary,next}=progress(task),p=task.profile;
 return ['Swing Coach practice progress',p.club+' · '+p.shot+' · '+p.view+' · '+p.handed+'-handed',
  (task.position||task.phase)+' · '+task.name,'Baseline '+task.baseline.value+' · Target '+task.baseline.target,task.note,summary,next,
  ...attempts(task).map((a,i)=>['',String(i+1)+'. '+a.completed,a.observation.value+' · '+a.result+' · '+distanceChange(task,a.observation),shotText(a.shot),a.note].join('\n')),
  'Strike and carry are self-reported. Projected measurements cannot establish drill effectiveness.'].join('\n');
}

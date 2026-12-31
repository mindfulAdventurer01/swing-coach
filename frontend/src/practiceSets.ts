import type {Profile} from './coaching.js';
import type {Review} from './review.js';
import {comparable} from './review.js';

export type CameraSetup={label:string;heightCm:number|null;distanceCm:number|null;fps:number|null;notes:string};
export type PracticeSet={
 schema:1;practiceId:string;parentId:string|null;title:string;day:string;golfer:string;
 club:string;shot:string;view:'Face-on'|'Down the line';handed:string;
 goal:string;correction:string;expected:string;result:string;notes:string;tags:string[];
 camera:CameraSetup;status:'planned'|'active'|'completed';reviewIds:string[];baselineId:string|null;favorite:boolean;
};
export type PracticeRevision={kind:'practice';id:string;created:string;payload:PracticeSet};
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(x);
const str=(x:unknown,n:number,required=false):x is string=>typeof x==='string'&&x.length<=n&&(!required||!!x.trim());
const bounded=(x:unknown,max:number)=>x===null||typeof x==='number'&&Number.isFinite(x)&&x>=1&&x<=max;
const fields=['schema','practiceId','parentId','title','day','golfer','club','shot','view','handed','goal','correction','expected','result','notes','tags','camera','status','reviewIds','baselineId','favorite'];
function day(x:unknown){
 if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x)||x.startsWith('0000'))return false;
 const time=Date.parse(x+'T00:00:00Z');return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===x;
}
export function validPractice(x:unknown,revisionId:string):x is PracticeSet{
 if(!object(x)||Object.keys(x).length!==fields.length||fields.some(f=>!Object.hasOwn(x,f))||x.schema!==1||!id(x.practiceId)||!((x.parentId===null&&x.practiceId===revisionId)||(id(x.parentId)&&x.parentId!==revisionId&&x.practiceId!==revisionId)))return false;
 if(!str(x.title,120,true)||!day(x.day)||!str(x.golfer,100)||!str(x.club,100,true)||!str(x.shot,100,true)||!(x.view==='Face-on'||x.view==='Down the line')||!(x.handed==='Left'||x.handed==='Right'))return false;
 if(!['goal','correction','expected','result','notes'].every(k=>str(x[k],1000))||!['planned','active','completed'].some(s=>x.status===s)||typeof x.favorite!=='boolean')return false;
 const t=x.tags,r=x.reviewIds,c=x.camera;
 return Array.isArray(t)&&t.length<=12&&t.every(v=>str(v,40,true)&&v.trim()===v)&&new Set(t.map(v=>v.toLowerCase())).size===t.length&&Array.isArray(r)&&r.length<=100&&r.every(id)&&new Set(r).size===r.length&&(x.baselineId===null||id(x.baselineId)&&r.includes(x.baselineId))&&object(c)&&Object.keys(c).length===5&&str(c.label,100)&&str(c.notes,500)&&bounded(c.heightCm,1000)&&bounded(c.distanceCm,10000)&&bounded(c.fps,1000);
}
export function newPractice(profile:Profile,id:string,day:string,focus=''):PracticeSet{
 return {schema:1,practiceId:id,parentId:null,title:'',day,golfer:'',club:profile.club,shot:profile.shot,view:profile.view,handed:profile.handed,goal:'',correction:focus,expected:'',result:'',notes:'',tags:[],camera:{label:'',heightCm:null,distanceCm:null,fps:null,notes:''},status:'planned',reviewIds:[],baselineId:null,favorite:false};
}
export function revisionFor(draft:PracticeSet,previous:PracticeRevision|null,id:string,created:string):PracticeRevision{
 const payload={...structuredClone(draft),practiceId:previous?.payload.practiceId??id,parentId:previous?.id??null};
 if(!validPractice(payload,id))throw Error('Check the practice title, date, tags, camera setup and review links.');
 return {kind:'practice',id,created,payload};
}
/** Keep every branch visible. A later sibling does not supersede another sibling. */
export function revisionHeads(records:PracticeRevision[]){
 const parents=new Set(records.map(r=>r.payload.parentId).filter(Boolean));
 return records.filter(r=>!parents.has(r.id)).sort((a,b)=>Date.parse(b.created)-Date.parse(a.created)||a.id.localeCompare(b.id));
}
export function filterPractices(records:PracticeRevision[],search:string,filter:'all'|'favorite'|'planned'|'active'|'completed'){
 const q=search.trim().toLowerCase();
 return records.filter(r=>{
  const p=r.payload;
  return (filter==='all'||filter==='favorite'&&p.favorite||p.status===filter)&&[p.title,p.day,p.golfer,p.club,p.shot,p.goal,p.correction,p.expected,p.result,p.notes,p.camera.label,p.camera.notes,...p.tags].join(' ').toLowerCase().includes(q);
 });
}
export function linkReview(draft:PracticeSet,reviewId:string,include:boolean):PracticeSet{
 const reviewIds=include?[...new Set([...draft.reviewIds,reviewId])].slice(0,100):draft.reviewIds.filter(id=>id!==reviewId);
 return {...draft,reviewIds,baselineId:draft.baselineId&&reviewIds.includes(draft.baselineId)?draft.baselineId:null};
}
export function linkedPracticeReviews(practice:PracticeSet,reviews:Review[]){
 const available=new Map(reviews.map(r=>[r.id,r]));
 const linked=practice.reviewIds.flatMap(id=>available.has(id)?[available.get(id)!]:[]);
 const baseline=practice.baselineId?available.get(practice.baselineId):undefined;
 const matching=baseline?linked.filter(r=>r.evidencePolicy&&r.profile.club===practice.club&&r.profile.shot===practice.shot&&r.profile.view===practice.view&&r.profile.handed===practice.handed&&comparable(baseline,r)):[];
 return {linked,missing:practice.reviewIds.length-linked.length,baseline,matching};
}
export function localDay(date=new Date()){
 return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}

/** Only later, distinct fingerprinted recordings and matching graded target rows. */
export function comparePracticeBaseline(baseline:Review,history:Review[]){
 const identity=baseline.clipIdentity?.fingerprint?.digest;
 if(!identity||!baseline.evidencePolicy)return [];
 const seen=new Set([identity]),rank={good:0,warn:1,bad:2} as const;
 const graded=(s:string):s is keyof typeof rank=>s==='good'||s==='warn'||s==='bad';
 const key=(s:Review['snapshots'][number],f:Review['snapshots'][number]['feedback'][number])=>JSON.stringify([s.position??s.phase,f.id,f.target]);
 const base=new Map<string,{state:keyof typeof rank;value:string}>();
 for(const s of baseline.snapshots)for(const f of s.feedback)if(graded(f.state)&&!['hip','shoulder'].includes(f.id))base.set(key(s,f),{state:f.state,value:f.value});
 return [...history].sort((a,b)=>Date.parse(a.created)-Date.parse(b.created)||a.id.localeCompare(b.id)).flatMap(r=>{
  const digest=r.clipIdentity?.fingerprint?.digest;
  if(!digest||seen.has(digest)||!comparable(baseline,r))return [];
  seen.add(digest);if(Date.parse(r.created)<=Date.parse(baseline.created))return [];
  let toward=0,away=0,same=0;const metrics:{phase:string;name:string;target:string;before:string;after:string;beforeState:keyof typeof rank;afterState:keyof typeof rank}[]=[];
  for(const s of r.snapshots)for(const f of s.feedback){
   const old=base.get(key(s,f));if(old===undefined||!graded(f.state))continue;
   const change=rank[f.state]-rank[old.state];if(change<0)toward++;else if(change>0)away++;else same++;
   metrics.push({phase:s.position??s.phase,name:f.name,target:f.target,before:old.value,after:f.value,beforeState:old.state,afterState:f.state});
  }
  return [{id:r.id,date:r.created,name:r.videoName,compared:toward+away+same,toward,away,same,metrics}];
 });
}

/** Export only summary measurements and notes; never embed the source video. */
export function practiceReport(practice:PracticeSet,baseline:Review,retests:ReturnType<typeof comparePracticeBaseline>,missing:number){
 const clean=(s:string)=>s.replace(/[\r\n]/g,' ').replace(/\|/g,'/').replace(/[<>]/g,'');
 const lines=['# Swing Coach practice report','',clean(practice.title)+' — '+practice.day,'', 'Context: '+[practice.club,practice.shot,practice.view,practice.handed].map(clean).join(' · '),'',
  'Goal: '+clean(practice.goal||'Not entered'),'Correction: '+clean(practice.correction||'Not entered'),'Expected: '+clean(practice.expected||'Not entered'),'Result (user-entered): '+clean(practice.result||'Not entered'),'Notes: '+clean(practice.notes||'None'),'',
  'Baseline: '+clean(baseline.videoName)+' — '+baseline.created,'Unavailable linked reviews: '+missing,'',
  'Only later distinct sampled clip identities with matching evidence, targets, camera view, geometry, mode and checkpoints are compared. A target-state change is not proof of swing improvement or causation. Values remain screen-space measures, not validated anatomical rotations.',''];
 if(!retests.length)lines.push('No eligible later retests.');
 for(const r of retests){
  lines.push('## '+clean(r.name)+' — '+r.date,'',r.compared+' matched graded observations: '+r.toward+' toward, '+r.away+' away, '+r.same+' unchanged.','');
  if(r.metrics.length){lines.push('| Checkpoint | Metric | Target | Baseline | Retest |','|---|---|---|---|---|');
  for(const m of r.metrics)lines.push('| '+[m.phase,m.name,m.target,m.before+' ('+m.beforeState+')',m.after+' ('+m.afterState+')'].map(clean).join(' | ')+' |');lines.push('');}
 }
 return lines.join('\n')+'\n';
}

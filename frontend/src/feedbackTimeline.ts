import type {Feedback,Profile} from './coaching.js';
import type {Snapshot} from './review.js';
export type FlagCounts={good:number;warn:number;bad:number;unknown:number;info:number;graded:number};
export type TimelineFilter='all'|'attention'|'positive'|'missing';
export const isGraded=(f:Feedback)=>f.state==='good'||f.state==='warn'||f.state==='bad';
const applicable=(f:Feedback,profile:Profile,address:boolean)=>f.id!=='hip'&&f.id!=='shoulder'&&(f.id!=='stance'||(address&&profile.view==='Face-on'));
export function feedbackCounts(rows:Feedback[],profile:Profile,address:boolean):FlagCounts{
 const counts:FlagCounts={good:0,warn:0,bad:0,unknown:0,info:0,graded:0};
 for(const f of rows)if(applicable(f,profile,address)){counts[f.state]++;if(isGraded(f))counts.graded++;}
 return counts;
}
export function timelineRows(snapshots:Snapshot[],profile:Profile){
 return snapshots.map(s=>{
  const address=s.position==='P1'||s.phase==='Address',rows=s.feedback.filter(f=>applicable(f,profile,address));
  const counts=feedbackCounts(rows,profile,address),status=counts.bad?'bad':counts.warn?'warn':counts.good?'good':counts.info?'info':'unknown';
  return {...s,rows,counts,status};
 });
}
export function timelineMatches(c:FlagCounts,f:TimelineFilter){
 return f==='all'||(f==='attention'&&c.bad+c.warn>0)||(f==='positive'&&c.good>0)||(f==='missing'&&c.unknown>0);
}
export function liveFlagRows(rows:Feedback[]){
 const issues=rows.filter(f=>f.state==='bad'||f.state==='warn').sort((a,b)=>Number(b.state==='bad')-Number(a.state==='bad')).slice(0,2);
 const positive=rows.find(f=>f.state==='good');
 return [...issues,...(positive?[positive]:[])];
}
/** Only compare graded states at the same confirmed checkpoint and metric.
 * Unmeasured or measurement-only rows never count as an improvement. */
export function retestTransitions(current:Snapshot[],previous:Snapshot[]){
 const severity={good:0,warn:1,bad:2} as const;
 let improved=0,worse=0,unchanged=0;
 for(const s of current){
  const old=previous.find(o=>s.position&&o.position?s.position===o.position:s.phase===o.phase);
  if(!old)continue;
  for(const f of s.feedback){
   const before=old.feedback.find(r=>r.id===f.id);
   if(!before||!isGraded(before)||!isGraded(f))continue;
   const rank=(r:Feedback)=>severity[r.state as keyof typeof severity];
   if(rank(f)<rank(before))improved++;else if(rank(f)>rank(before))worse++;else unchanged++;
  }
 }
 return {improved,worse,unchanged,compared:improved+worse+unchanged};
}

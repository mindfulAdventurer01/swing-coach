import {attempts,parsePracticeFocus,type PracticeFocus} from './practiceFocus.js';
import {comparable,type Review} from './review.js';
export type SavedFocus={id:string;created:string;focus:PracticeFocus};
export function readFocusHistory(rows:unknown[]){
 const records:SavedFocus[]=[];
 for(const raw of rows){
  const row=raw as SavedFocus;
  if(!row||typeof row.id!=='string'||typeof row.created!=='string'||!Number.isFinite(Date.parse(row.created)))continue;
  const focus=parsePracticeFocus(JSON.stringify(row.focus));
  if(focus)records.push({id:row.id,created:row.created,focus});
 }
 return records.sort((a,b)=>Date.parse(b.created)-Date.parse(a.created));
}
function review(f:PracticeFocus):Review{
 return {id:f.id,created:f.created,profile:f.profile,mode:f.mode,aspect:f.aspect,capture:f.capture,evidencePolicy:f.evidencePolicy,videoName:f.clip.name,snapshots:[]};
}
export function focusTrend(records:SavedFocus[],anchor:PracticeFocus){
 const seen=new Set<string>(),clips=new Set<string>(),points=[];
 for(const {created,focus:f,id} of records){
  if(f.metric!==anchor.metric||f.position!==anchor.position||f.phase!==anchor.phase||f.baseline.target!==anchor.baseline.target||
    !comparable(review(f),review(anchor))||seen.has(f.id))continue;
  seen.add(f.id);
  let hits=0,count=0,solid=0,logged=0;
  for(const a of attempts(f)){
   const key=a.clip.digest??JSON.stringify([a.clip.name,a.clip.size]);
   if(clips.has(key))continue;
   clips.add(key);count++;
   if(a.observation.state==='good')hits++;
   if(a.shot?.strike){logged++;if(a.shot.strike==='Solid')solid++;}
  }
  if(count)points.push({id,created,hits,count,solid,logged});
 }
 const totals=points.reduce((a,p)=>({count:a.count+p.count,hits:a.hits+p.hits,solid:a.solid+p.solid,logged:a.logged+p.logged}),{count:0,hits:0,solid:0,logged:0});
 const last=points[0];
 const next=!last?'Record a matching retest before comparing practice sets.':
 last.hits===last.count&&last.logged>0&&last.solid<last.logged?'Check strike quality before increasing pace. The latest set met the projected target but included uneven contact.':
 last.hits===last.count?'Repeat this checkpoint in another set and log contact to check consistency.':
 'Revisit the last rehearsal and compare one missed checkpoint with your original frame.';
 return {points,totals,next};
}

/** Commit the immutable snapshot first. Never erase edits made during the request. */
export async function commitFocus(focus:PracticeFocus,save:()=>Promise<unknown>,read:()=>string|null,clear:()=>boolean){
 const expected=JSON.stringify(focus);
 await save();
 if(read()!==expected)return 'changed';
 return clear()?'finished':'retained';
}

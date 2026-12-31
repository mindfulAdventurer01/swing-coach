import type {Review} from './review.js';
import {validReview,comparable} from './review.js';
import {parseSession} from './session.js';
import type {SessionData} from './session.js';
import {parsePracticeFocus} from './practiceFocus.js';
import type {PracticeFocus} from './practiceFocus.js';
import {readLibrary} from './referenceProfiles.js';
import type {ReferenceLibrary} from './referenceProfiles.js';
import {validPractice} from './practiceSets.js';
import type {PracticeRevision} from './practiceSets.js';

export type WorkspaceSnapshot={schema:1;focus:PracticeFocus|null;references:{schema:number;profiles:ReferenceLibrary}};
export type RecordKind='review'|'session'|'workspace'|'practice';
export type ArchiveRecord={kind:'review';id:string;created:string;payload:Review}|{kind:'session';id:string;created:string;payload:SessionData}|{kind:'workspace';id:string;created:string;payload:WorkspaceSnapshot}|PracticeRevision;
export type ArchiveSummary={kind:RecordKind;id:string;created:string;name:string;club:string;shot:string;bytes:number};
export type ArchiveList={schema:1|2;records:ArchiveSummary[];bytes:number;max_bytes:number;max_records:number};
export type Backup={schema:1|2;records:ArchiveRecord[]};
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
export function validWorkspace(x:unknown):x is WorkspaceSnapshot{
 if(!object(x)||x.schema!==1||!(x.focus===null||parsePracticeFocus(JSON.stringify(x.focus)))||!object(x.references)||![1,2].includes(Number(x.references.schema))||!object(x.references.profiles))return false;
 const profiles=readLibrary(JSON.stringify(x.references));return Object.keys(profiles).length===Object.keys(x.references.profiles).length;
}
export function validArchiveRecord(x:unknown):x is ArchiveRecord{
 if(!object(x)||typeof x.id!=='string'||!/^[A-Za-z0-9_-]{1,120}$/.test(x.id)||typeof x.created!=='string'||!Number.isFinite(Date.parse(x.created))||!object(x.payload))return false;
 const p=x.payload;
 if(x.kind==='review')return validReview(p)&&p.id===x.id&&p.created===x.created;
 if(x.kind==='workspace')return validWorkspace(p);
 if(x.kind==='practice')return validPractice(p,x.id);
 if(x.kind!=='session'||!object(p.video)||![3,4,5,6].includes(Number(p.schema)))return false;
 // Structural validation against the claimed identity only. Actual original clip
 // must still pass readSessionFile when restoring to the editor.
 const v=p.video;
 if(typeof v.name!=='string'||!v.name||typeof v.size!=='number'||!Number.isSafeInteger(v.size)||v.size<=0||typeof v.duration!=='number')return false;
 try{parseSession(p,{name:v.name,size:v.size,duration:v.duration,aspect:typeof v.aspect==='number'?v.aspect:undefined,fingerprint:v.fingerprint as SessionData['video']['fingerprint']});return true;}catch{return false;}
}
export function parseBackup(value:unknown):Backup{
 if(!object(value)||!(value.schema===1||value.schema===2)||!Array.isArray(value.records)||value.records.length>500||!value.records.every(validArchiveRecord)||value.schema===1&&value.records.some(r=>r.kind==='practice'))throw Error('Invalid or incompatible backup. Nothing was imported.');
 return value as Backup;
}
export const reviewRecord=(r:Review):ArchiveRecord=>({kind:'review',id:r.id,created:r.created,payload:r});
export function mergeHistory(browser:Review[],archive:Review[]){
 const map=new Map<string,Review>();
 for(const r of [...browser,...archive])if(validReview(r))map.set(r.id,r);
 return [...map.values()].sort((a,b)=>Date.parse(b.created)-Date.parse(a.created)).slice(0,50);
}
async function request<T>(path:string,method='GET',content?:unknown):Promise<T>{
 const res=await fetch('/api/archive'+path,{method,cache:'no-store',headers:content===undefined?undefined:{'Content-Type':'application/json'},body:content===undefined?undefined:JSON.stringify(content)});
 if(!res.ok){const detail=await res.json().catch(()=>null);throw Error(typeof detail?.detail==='string'?detail.detail:'Local archive request failed ('+res.status+').');}
 return res.json() as Promise<T>;
}
export type SearchResult={engine:string;results:(Omit<ArchiveSummary,'bytes'>&{excerpt:string})[]};
export const archiveApi={
 search:(params:{query:string;scope:string;kind:string;phrase:boolean;aliases:boolean})=>request<SearchResult>('/search','POST',params),
 focuses:()=>request<unknown[]>('/focuses'),
 list:()=>request<ArchiveList>(''),
 recent:async(full=false)=>{const rows=await request<unknown[]>('/reviews'+(full?'?full=true':''));return rows.filter(validArchiveRecord).flatMap(r=>r.kind==='review'?[r.payload]:[]);},
 practices:async()=>{const rows=await request<unknown[]>('/practices');return rows.filter(validArchiveRecord).filter((r):r is PracticeRevision=>r.kind==='practice');},
 save:(r:ArchiveRecord)=>{if(!validArchiveRecord(r))throw Error('Current record failed archive validation. Nothing was saved.');return request<{added:number;duplicates:number}>('/records','POST',r);},
 get:async(kind:RecordKind,id:string)=>{const r=await request<unknown>('/records/'+kind+'/'+encodeURIComponent(id));if(!validArchiveRecord(r))throw Error('Archived record failed validation.');return r;},
 remove:(kind:RecordKind,id:string)=>request('/records/'+kind+'/'+encodeURIComponent(id),'DELETE'),
 backup:()=>request<Backup>('/backup'),
 restore:(b:Backup)=>request<{added:number;duplicates:number}>('/backup','POST',b),
};
export function downloadJson(value:unknown,name:string){
 const u=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:'application/json'}));
 const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
}

type Grade='good'|'warn'|'bad';
export type TrendRow={key:string;phase:string;name:string;target:string;observations:{date:string;state:Grade;value:string}[];toward:number;away:number;same:number;counts:Record<Grade,number>};
/** Exact target/checkpoint matches; only distinct sampled-content identities.
 * Old reviews without content identities remain readable but cannot enter trend.
 * Repeated saves of one clip use its first review, not its most favorable grade. */
export function practiceTrend(anchor:Review,history:Review[]):{clips:number;excluded:number;rows:TrendRow[]}{
 const seen=new Set<string>(),rows=new Map<string,TrendRow>();
 const ordered=[...history].filter(r=>r.evidencePolicy&&comparable(anchor,r)).sort((a,b)=>Date.parse(a.created)-Date.parse(b.created)||a.id.localeCompare(b.id));
 let excluded=0;
 for(const r of ordered){
  const f=r.clipIdentity?.fingerprint;
  if(!f||seen.has(f.digest)){excluded++;continue;}
  seen.add(f.digest);
  for(const s of r.snapshots)for(const m of s.feedback){
   if(!['good','warn','bad'].includes(m.state)||m.id==='hip'||m.id==='shoulder')continue;
   const key=JSON.stringify([s.position??s.phase,m.id,m.target]);
   let row=rows.get(key);
   if(!row){row={key,phase:s.position?s.position+' '+s.phase:s.phase,name:m.name,target:m.target,observations:[],toward:0,away:0,same:0,counts:{good:0,warn:0,bad:0}};rows.set(key,row);}
   const rank={good:0,warn:1,bad:2},state=m.state as Grade,prev=row.observations.at(-1)?.state;
   if(prev){const d=rank[state]-rank[prev];if(d<0)row.toward++;else if(d>0)row.away++;else row.same++;}
   row.observations.push({date:r.created,state,value:m.value});row.counts[state]++;
  }
 }
 return {clips:seen.size,excluded,rows:[...rows.values()].filter(r=>r.observations.length>=2).sort((a,b)=>b.observations.length-a.observations.length||a.phase.localeCompare(b.phase))};
}

export function filterReviewDates(history:Review[],start:string,end:string){
 return history.filter(r=>{const date=new Date(r.created);if(!Number.isFinite(date.getTime()))return false;const day=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');return (!start||day>=start)&&(!end||day<=end);});
}

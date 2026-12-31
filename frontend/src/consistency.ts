import {validMeasurement} from './measurement.js';
import {comparable,validReview,type Review} from './review.js';
import {positions,positionName,type Position} from './positions.js';
import type {Feedback} from './coaching.js';

// Saved reviews contain formatted values. Accept only the app's known units.
const definitions=new Map<string,[string,number]>([
 ['head',['Head movement',0]],['hipdrift',['Hip center movement',0]],['stance',['Stance width',0]],
 ['torso',['Torso angle change',90]],['shaft',['Shaft angle',90]],['elbow',['Lead elbow angle',180]],
 ['posture',['Torso angle from vertical',90]],['arm',['Lead arm angle',90]],
 ['hinge',['Forearm–shaft angle',180]],['shouldertilt',['Shoulder line tilt',90]]
]);
export function observation(f:Feedback){
 const def=definitions.get(f.id);
 if(!def||f.state==='unknown'||f.confidence===null||!Number.isFinite(f.confidence)||f.confidence<.65||f.confidence>1)return null;
 const [name,limit]=def;
 if(f.measurement!==undefined)return validMeasurement(f.id,f.measurement,f.value,f.state)?{name,value:f.measurement.value,unit:limit?'°':'%'}:null;
 if(!(limit?/^\d{1,3}\.\d°$/:/^\d{1,5}%$/).test(f.value))return null;
 const value=Number(f.value.slice(0,-1));
 if(!Number.isFinite(value)||value>(limit||60000))return null;
 return {name,value,unit:limit?'°':'%'};
}
function median(values:number[]){
 const a=[...values].sort((x,y)=>x-y),i=Math.floor(a.length/2);
 return a.length%2?a[i]:(a[i-1]+a[i])/2;
}
export function spread(values:number[]){
 if(values.length<3||!values.every(Number.isFinite))return null;
 const center=median(values);
 return {median:center,mad:median(values.map(x=>Math.abs(x-center))),min:Math.min(...values),max:Math.max(...values)};
}
type Sample={source:'numeric'|'rounded'|'timestamps';date:string;value:number;state:Feedback['state'];review:Review};
type Series={key:string;position:Position;metric:string;name:string;unit:string;target:string;samples:Sample[]};
function groupStats(samples:Sample[]){
 const measured=samples.map(s=>s.value);
 const graded=samples.filter(s=>['good','warn','bad'].includes(s.state));
 return {...spread(measured)!,graded:graded.length,within:graded.filter(s=>s.state==='good').length};
}
export function tempoRatio(r:Review){
 const times=(['P1','P4','P7'] as const).map(p=>r.snapshots.find(s=>s.position===p&&s.phase===positionName[p])?.t);
 const [start,top,impact]=times;
 if(start===undefined||top===undefined||impact===undefined||!(start<top&&top<impact)||impact>45.001)return null;
 const ratio=(top-start)/(impact-top);
 return Number.isFinite(ratio)?ratio:null;
}
export function consistency(anchor:Review,history:Review[]){
 const groups=new Map<string,Series>(),seen=new Set<string>();
 const ordered=history.filter(r=>validReview(r)&&r.evidencePolicy&&comparable(anchor,r)).sort((a,b)=>Date.parse(a.created)-Date.parse(b.created)||a.id.localeCompare(b.id));
 for(const r of ordered){
  const id=r.clipIdentity?.fingerprint?.digest;
  if(!id||seen.has(id))continue;
  seen.add(id);
  const ratio=tempoRatio(r);
  if(ratio!==null){
   const key='tempo';
   const g:Series=groups.get(key)??{key,position:'P7',metric:'tempo',name:'Address to top ÷ top to impact',unit:':1',target:'Timing only',samples:[]};
   g.samples.push({source:'timestamps',date:r.created,value:ratio,state:'info',review:r});
   groups.set(key,g);
  }
  for(const s of r.snapshots){
   const position=s.position;
   if(!position||s.phase!==positionName[position])continue;
   for(const f of s.feedback){
    if(position==='P1'&&['head','hipdrift','torso'].includes(f.id))continue;
    if(f.id==='stance'&&(position!=='P1'||r.profile.view!=='Face-on'))continue;
    const x=observation(f);if(!x)continue;
    const key=JSON.stringify([position,f.id,f.target]);
    const group:Series=groups.get(key)??{key,position,metric:f.id,name:x.name,unit:x.unit,target:f.target,samples:[]};
    group.samples.push({source:f.measurement?'numeric':'rounded',date:r.created,value:x.value,state:f.state,review:r});
    groups.set(key,group);
   }
  }
 }
 const rows=[...groups.values()].flatMap(g=>{
  const a=g.samples.map(s=>s.value),stats=spread(a);if(!stats)return [];
  const n=Math.floor(a.length/2);
  const split=n>=3&&Date.parse(g.samples[n-1].date)<Date.parse(g.samples[a.length-n].date)?
   {n,early:groupStats(g.samples.slice(0,n)),late:groupStats(g.samples.slice(-n))}:null;
  const graded=g.samples.filter(s=>['good','warn','bad'].includes(s.state));
  return [{...g,stats,split,graded:graded.length,within:graded.filter(s=>s.state==='good').length}];
 }).sort((a,b)=>positions.indexOf(a.position)-positions.indexOf(b.position)||a.name.localeCompare(b.name));
 return {clips:seen.size,rows};
}
export type Consistency=ReturnType<typeof consistency>;
export function consistencyCsv(result:Consistency){
 // No filenames, fingerprints, free text or user-entered target strings.
 const header='series,position,metric,unit,review_saved_utc,value,state,clips_with_measurement,matched_clips,median,median_absolute_deviation,minimum,maximum,group,source,device,height_cm,distance_cm,capture_fps,indexed_fps,variable_rate,width_px,height_px,annotation_clock';
 const rows=result.rows.flatMap((r,i)=>r.samples.map((s,j)=>[i+1,r.position,r.metric,r.unit==='°'?'degrees':r.unit===':1'?'backswing_downswing_ratio':'percent_address_torso',new Date(s.date).toISOString(),s.value,s.state,r.samples.length,result.clips,...[r.stats.median,r.stats.mad,r.stats.min,r.stats.max],!r.split?'all':j<r.split.n?'earlier':j>=r.samples.length-r.split.n?'later':'middle',s.source,s.review.capture?.device,s.review.capture?.heightCm,s.review.capture?.distanceCm,s.review.capture?.captureFps,s.review.capture?.indexedFps,s.review.capture?.variableRate,s.review.capture?.width,s.review.capture?.height,s.review.capture?.clock].join(',')));
 return [header,...rows].join('\r\n')+'\r\n';
}

import {useMemo,useState} from 'react';
import {proposeCheckpoints} from './checkpoints.js';
import {positions,allMarks,corePosition,inspectIntermediate,validPositionMarks} from './positions.js';
import type {Position} from './positions.js';
import type {Frame,Marks,Profile} from './coaching.js';
import {matchIndexedTime} from './poseEvidence.js';
import type {VideoIndex} from './videoTime.js';
import {fingerprintClip,MAX_SESSION_BYTES,parseSession} from './session.js';
import type {SessionData} from './session.js';

type Times=Partial<Record<Position,number>>;
export function predict(body:Frame[],club:Frame[],aspect:number,profile:Profile){
 const core=proposeCheckpoints(body,{},aspect,profile.shot),anchors:Marks={},times:Times={};
 for(const c of core.candidates){anchors[c.phase]=c.t;times[corePosition[c.phase]]=c.t;}
 const timeline=new Map<number,Frame['pose']>();
 for(const f of body)timeline.set(f.t,f.pose);
 for(const f of club)timeline.set(f.t,{...timeline.get(f.t),grip:f.pose.grip,clubhead:f.pose.clubhead});
 const samples=Array.from(timeline,([t,pose])=>({t,pose}));
 for(const c of inspectIntermediate(samples,anchors,{},aspect,profile.handed,profile.shot).items)times[c.position]=c.t;
 return times;
}

export function referenceTimes(s:SessionData,index:VideoIndex):Times{
 const other=s.video.frameIndex;
 if(s.analysisMode!=='Manual'||s.frames.length||s.clubFrames.length)throw Error('Use a separate manual session recorded before tracking.');
 if(s.video.annotationClock!=='presentation'||!other||other.timestamps.length!==index.timestamps.length||other.timestamps.some((t,i)=>t!==index.timestamps[i]))throw Error('Both sessions need the same decoded frame index and presentation clock.');
 if(!validPositionMarks(s.marks,s.detailMarks))throw Error('Check reference order.');
 return allMarks(s.marks,s.detailMarks);
}

export function score(index:VideoIndex,truth:Times,guess:Times,absent:Position[],tolerance:number){
 if(!Number.isInteger(tolerance)||tolerance<0||tolerance>5)throw Error('Invalid frame tolerance.');
 function frame(t?:number){
  if(t===undefined)return null;
  const i=matchIndexedTime(index,t);
  if(i===null)throw Error('A checkpoint does not match a decoded frame.');
  return i;
 }
 const rows=positions.map(position=>{
  const reference=frame(truth[position]),prediction=frame(guess[position]);
  if(reference!==null&&absent.includes(position))throw Error('Conflicting reference labels.');
  const frames=reference===null||prediction===null?null:prediction-reference;
  const ms=reference===null||prediction===null?null:1000*(index.timestamps[prediction]-index.timestamps[reference]);
  const outcome=reference===null?(!absent.includes(position)?'Unscored':prediction===null?'Correct skip':'False suggestion'):
   frames===null?'Missed':Math.abs(frames)<=tolerance?'Within tolerance':frames<0?'Early':'Late';
  return {position,reference,prediction,frames,ms,outcome};
 });
 const count=(label:string)=>rows.filter(r=>r.outcome===label).length;
 const timed=rows.filter(r=>r.ms!==null);
 return {tolerance,rows,labeled:timed.length+count('Missed'),timed:timed.length,hits:count('Within tolerance'),missed:count('Missed'),outside:count('Early')+count('Late'),falseSuggestions:count('False suggestion'),correctSkips:count('Correct skip'),unscored:count('Unscored'),meanAbsoluteMs:timed.length?timed.reduce((sum,r)=>sum+Math.abs(r.ms!),0)/timed.length:null};
}

type Props={clip:File;index:VideoIndex;duration:number;aspect:number;body:Frame[];club:Frame[];profile:Profile;jump:(t:number)=>void};
export default function CheckpointBenchmark({clip,index,duration,aspect,body,club,profile,jump}:Props){
 const [clipId,setClipId]=useState('');
 const [truth,setTruth]=useState<Times|null>(null),[absent,setAbsent]=useState<Position[]>([]),[tolerance,setTolerance]=useState(1);
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function load(f:File){
  setTruth(null);setAbsent([]);setMessage('');setBusy(true);
  try{
   if(f.size>MAX_SESSION_BYTES)throw Error('Reference exceeds 32 MB.');
   const raw=JSON.parse(await f.text()),fingerprint=await fingerprintClip(clip);
   if(!fingerprint||!raw?.video?.fingerprint||raw.schema!==6)throw Error('Export a current manual session with a clip fingerprint.');
   const s=parseSession(raw,{name:clip.name,size:clip.size,duration,aspect,fingerprint});
   const labels=referenceTimes(s,index);
   score(index,labels,{},[],0);
   setClipId(fingerprint.digest);setTruth(labels);
  }catch(e){setMessage(e instanceof Error?e.message:'Invalid reference.');}
  finally{setBusy(false);}
 }
 const report=useMemo(()=>{
  if(!truth)return null;
  try{return score(index,truth,predict(body,club,aspect,profile),absent,tolerance);}
  catch{return null;}
 },[truth,index,body,club,aspect,profile,absent,tolerance]);
 function save(){
  const {view,shot,club:clubName,handed}=profile;
  const data={schema:2,clipId,index,view,shot,club:clubName,handed,bodySamples:body.length,assistedSamples:club.length,frameBase:0,report};
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='checkpoint-'+clipId.slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 }
 return <details className="candidateBox"><summary>Checkpoint accuracy benchmark</summary>
 <p>Import a separate manual session for this clip. The test reruns detection with no confirmed marks. Shaft checks use assisted tracking when available. Reference marks stay separate from your swing.</p>
 <label>Manual reference JSON <input type="file" accept=".json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void load(f)}}/></label>
 <p role="status">{busy?'Checking reference…':message|| (truth&&!report?'Check decoded timestamps.':'')}</p>
 {report&&<>
 <label>Allowed error in frames <select value={tolerance} onChange={e=>setTolerance(Number(e.target.value))}>{[0,1,2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label>
 <p><strong>{report.hits} of {report.labeled} labeled positions within tolerance</strong> · {report.missed} missed · {report.outside} early or late · {report.falseSuggestions} false suggestions · {report.correctSkips} correct skips · {report.unscored} unscored</p>
 <p>Mean absolute error across {report.timed} paired frames · {report.meanAbsoluteMs===null?'Unavailable':report.meanAbsoluteMs.toFixed(1)+' ms'}</p>
 <p>Frame numbers start at zero. Negative errors mean early. Check Absent only if the swing never reached that position. Leave obscured positions unscored.</p>
 {report.rows.map(r=><div key={r.position} className="candidateRow"><div><strong>{r.position} · {r.outcome}</strong>
 {r.ms!==null&&<p>{r.frames} frames · {r.ms.toFixed(1)} ms</p>}</div>
 {r.reference===null?<label><input type="checkbox" checked={absent.includes(r.position)} onChange={e=>setAbsent(e.target.checked?[...absent,r.position]:absent.filter(p=>p!==r.position))}/> Absent</label>:<button className="secondary" onClick={()=>jump(index.timestamps[r.reference!])}>Reference {r.reference}</button>}
 {r.prediction!==null&&<button className="secondary" onClick={()=>jump(index.timestamps[r.prediction!])}>Suggested {r.prediction}</button>}</div>)}
 <button className="primary" onClick={save}>Export benchmark JSON</button><p>Includes a sampled clip fingerprint and frame timestamps. Compare exports in Multi-video benchmark below the workspace.</p>
 </>}</details>;
}

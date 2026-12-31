import {useState,memo} from 'react';
import {score} from './CheckpointBenchmark.js';
import {positions} from './positions.js';
import type {Position} from './positions.js';
import {clubs,shots} from './referenceProfiles.js';
import {isVideoIndex} from './videoTime.js';

type Report=ReturnType<typeof score>;
type Entry={club:string;shot:string;view:string;handed:string;tracking:string;clipId:string;report:Report};
const dimensions=['club','shot','view','handed','tracking','position','combination'] as const;
type Dimension=typeof dimensions[number];
const labels={club:'Club',shot:'Swing length / shot',view:'Camera angle',handed:'Handedness',tracking:'Tracking inputs',position:'Checkpoint',combination:'Club × shot × view'};
export function readEntry(value:unknown,tolerance:number):Entry{
 const x=value as Record<string,unknown>;
 if(x?.schema===1)throw Error('Older export lacks clip identity. Export the benchmark again in v0.5.17 or later.');
 if(x?.schema!==2||x.frameBase!==0||typeof x.clipId!=='string'||!/^[a-f0-9]{64}$/.test(x.clipId)||!isVideoIndex(x.index))throw Error('Invalid clip identity or frame index.');
 const {club,shot,view,handed,index,clipId,assistedSamples,bodySamples}=x;
 if(typeof club!=='string'||!clubs.includes(club)||typeof shot!=='string'||!shots.includes(shot)||
 (view!=='Face-on'&&view!=='Down the line')||(handed!=='Left'&&handed!=='Right')||
 typeof assistedSamples!=='number'||typeof bodySamples!=='number'||![assistedSamples,bodySamples].every(n=>Number.isInteger(n)&&n>=0&&n<=index.timestamps.length)||!bodySamples)throw Error('Invalid swing settings or sample counts.');
 const report=x.report as Report;
 if(!Array.isArray(report?.rows)||report.rows.length!==positions.length)throw Error('Expected P1 through P10.');
 const truth:Partial<Record<Position,number>>={},guess:typeof truth={},absent:Position[]=[];
 let lastRef=-1,lastGuess=-1;
 for(const [i,p] of positions.entries()){
  const row=report.rows[i];
  if(row?.position!==p)throw Error('Unexpected checkpoint order.');
  const {reference:r,prediction:g}=row;
  for(const f of [r,g])if(f!==null&&(!Number.isInteger(f)||f<0||f>=index.timestamps.length))throw Error('Invalid frame number.');
  if(r!==null){
   if(r<=lastRef)throw Error('Reference frames out of order.');
   truth[p]=index.timestamps[lastRef=r];
  }else if(row.outcome==='False suggestion'||row.outcome==='Correct skip')absent.push(p);
  if(g!==null){
   if(g<=lastGuess)throw Error('Predicted frames out of order.');
   guess[p]=index.timestamps[lastGuess=g];
  }
 }
 const original=score(index,truth,guess,absent,report.tolerance);
 if(original.rows.some((r,i)=>r.outcome!==report.rows[i].outcome))throw Error('Inconsistent checkpoint labels.');
 if(original.unscored===10)throw Error('No scored checkpoints.');
 return {club,shot,view,handed,clipId,tracking:assistedSamples?'Body + assisted shaft':'Body only',report:score(index,truth,guess,absent,tolerance)};
}
export function summarize(values:unknown[],dimension:Dimension,tolerance:number){
 const seen=new Set<string>(),groups=new Map<string,Report['rows']>();
 if(!values.length||values.length>100)throw Error('Choose 1–100 reports.');
 const synthetic=values.filter(v=>(v as {synthetic?:boolean})?.synthetic===true).length;
 if(synthetic&&synthetic!==values.length)throw Error("Keep synthetic examples separate from recorded clips.");
 for(const value of values){
  const entry=readEntry(value,tolerance);
  if(seen.has(entry.clipId))throw Error('Duplicate clip. Choose one report per recording.');
  seen.add(entry.clipId);
  for(const row of entry.report.rows){
   const key=dimension==='position'?row.position:dimension==='combination'?[entry.club,entry.shot,entry.view].join(' · '):entry[dimension];
   for(const name of ['All clips',key]){
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name)!.push(row);
   }
  }
 }
 return Array.from(groups,([group,rows])=>{
  const count=(s:string)=>rows.filter(r=>r.outcome===s).length;
  const paired=rows.filter(r=>r.ms!==null),hits=count('Within tolerance'),labeled=paired.length+count('Missed');
  return {group,synthetic:synthetic>0,clips:dimension==='position'&&group!=='All clips'?rows.length:rows.length/10,labeled,hits,hitPercent:labeled?100*hits/labeled:null,missed:count('Missed'),early:count('Early'),late:count('Late'),falseSuggestions:count('False suggestion'),correctSkips:count('Correct skip'),unscored:count('Unscored'),paired:paired.length,meanAbsoluteMs:paired.length?paired.reduce((n,r)=>n+Math.abs(r.ms!),0)/paired.length:null};
 });
}

function BenchmarkSet(){
 const [files,setFiles]=useState<unknown[]>([]),[dimension,setDimension]=useState<Dimension>('club'),[tol,setTol]=useState(1);
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const rows=files.length?summarize(files,dimension,tol):[];
 async function load(selected:File[]){
  setBusy(true);setFiles([]);setMessage('');
  try{
   if(selected.length>100||selected.some(f=>f.size>512*1024))throw Error('Choose up to 100 reports under 512 KB each.');
   const next:unknown[]=[];
   for(const f of selected){
    try{const data=JSON.parse(await f.text());readEntry(data,tol);next.push(data);}
    catch(e){throw Error(f.name+' — '+(e instanceof Error?e.message:'Unreadable report.'));}
   }
   summarize(next,dimension,tol);setFiles(next);
  }catch(e){setMessage(e instanceof Error?e.message:'Import failed.');}
  finally{setBusy(false);}
 }
 function save(){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify({dimension,toleranceFrames:tol,rows},null,2)],{type:'application/json'}));
  a.download='benchmark-summary-'+dimension+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 }
 return <details className="panel benchmarkSet"><summary>Multi-video benchmark</summary>
 <p>Select checkpoint JSON reports together. One recording per report. Each import replaces the current set and recalculates every result to the same frame tolerance.</p>
 <div className="syncBar"><label>Reports <input type="file" accept=".json" multiple disabled={busy} onChange={e=>{const selected=Array.from(e.target.files??[]);e.target.value='';if(selected.length)void load(selected)}}/></label>
 <label>Group by<select value={dimension} onChange={e=>setDimension(e.target.value as Dimension)}>{dimensions.map(d=><option value={d} key={d}>{labels[d]}</option>)}</select></label>
 <label>Allowed error in frames<select value={tol} onChange={e=>setTol(Number(e.target.value))}>{[0,1,2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label></div>
 <p role="status">{busy?'Checking reports…':message}</p>
 {rows.length>0&&<>
 {rows[0].synthetic&&<p><strong>Synthetic examples · These numbers illustrate scoring only.</strong></p>}<p>Hit rate includes every labeled frame, including misses. Timing error uses paired frames only. Compare tracking inputs before interpreting differences between groups.</p>
 <div style={{overflowX:'auto'}}><table><thead><tr>{['Group','Clips','Hits / labeled','Hit rate','Missed','Early','Late','False suggestions','Correct skips','Unscored','Paired','Mean absolute error'].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{rows.map(r=><tr key={r.group}><th>{r.group}</th><td>{r.clips}</td><td>{r.hits} / {r.labeled}</td><td>{r.hitPercent===null?'—':r.hitPercent.toFixed(1)+'%'}</td><td>{r.missed}</td><td>{r.early}</td><td>{r.late}</td><td>{r.falseSuggestions}</td><td>{r.correctSkips}</td><td>{r.unscored}</td><td>{r.paired}</td><td>{r.meanAbsoluteMs===null?'—':r.meanAbsoluteMs.toFixed(1)+' ms'}</td></tr>)}</tbody></table></div>
 <div className="syncBar"><button className="primary" onClick={save}>Export summary JSON</button><button className="secondary" onClick={()=>setFiles([])}>Clear set</button></div></>}
 </details>;
}
export default memo(BenchmarkSet);

import {lazy,Suspense,useState} from 'react';
import {consistencyCsv,type Consistency} from './consistency.js';
import {positionName} from './positions.js';
import type {Review} from './review';

const TrendChart=lazy(()=>import('./TrendChart.js'));
export default function ConsistencyPanel({result,onReview,scope}:{result:Consistency;onReview:(r:Review)=>void;scope:string}){
 const [key,setKey]=useState('');
 const row=result.rows.find(r=>r.key===key)??result.rows[0];
 const save=()=>{
  const url=URL.createObjectURL(new Blob([consistencyCsv(result)],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='swing-consistency.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 };
 if(!row)return <div className="consistency"><h3>Shot consistency · {scope}</h3><p className="hint">Save the same measurement on three comparable clips. Mark Address, Top and Impact for tempo. You can leave practice targets off.</p></div>;
 const {stats,unit,split,samples}=row;
 const fmt=(v:number,delta=false)=>Number(v.toFixed(unit===':1'?3:2))+(delta&&unit==='%'?' pp':delta&&unit===':1'?'':unit);
 const title=(r:typeof row)=>r.metric==='tempo'?'Swing tempo · backswing to downswing ratio':r.position+' '+positionName[r.position]+' · '+r.name+' · '+r.target;
 const explanation=split?Math.abs(split.late.mad-split.early.mad)<1e-8?'Same spread':split.late.mad<split.early.mad?'Narrower spread':'Wider spread':'';
 return <div className="consistency">
  <div className="panelTitle"><h3>Shot consistency · {scope}</h3><button type="button" className="secondary" onClick={save}>Export all series as CSV</button></div>
  <label>Checkpoint and measurement<select value={row.key} onChange={e=>setKey(e.target.value)}>{result.rows.map(r=><option key={r.key} value={r.key}>{title(r)}</option>)}</select></label>
  <Suspense fallback={<p>Loading local chart…</p>}><TrendChart key={row.key+samples.length} row={row} onReview={onReview}/></Suspense>
  <div className="spreadStats">{[['Measured clips',samples.length+' / '+result.clips],['Median',fmt(stats.median)],['Typical spread',fmt(stats.mad,true)],['Range',fmt(stats.min)+' – '+fmt(stats.max)],['Within target',row.graded?row.within+' / '+row.graded+' graded':'Ungraded']].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
  {split?<><div className="timingReview"><h4>{explanation}</h4>
  <table><thead><tr><th>Saved order</th><th>Median</th><th>Spread</th><th>Within target</th></tr></thead>
  <tbody>{[split.early,split.late].map((part,i)=><tr key={i}><td>{i?'Last':'First'} {split.n}</td><td>{fmt(part.median)}</td><td>{fmt(part.mad,true)}</td><td>{part.graded?part.within+' / '+part.graded:'Ungraded'}</td></tr>)}</tbody></table></div>
  {samples.length%2===1&&<p className="hint">The middle clip counts toward the overall figures only.</p>}
  {split.early.graded===split.n&&split.late.graded===split.n&&split.late.mad<split.early.mad&&split.late.within<split.early.within&&<p className="notice">Your later measurements clustered more tightly, but fewer met the target. Compare a later clip with an earlier on-target swing before repeating this change.</p>}</>:<p className="hint">Compare earlier and later spread with six measured clips saved in time order.</p>}
  <p className="hint">Typical spread is the median distance from the median. {unit===':1'?'Tempo divides address-to-top time by top-to-impact time. Check that the video speed stays constant and that the marks are accurate.':(unit==='%'?'Movement and width use address torso length. Spread is in percentage points (pp). ':'')+samples.filter(s=>s.source==='numeric').length+' full-precision observations · '+samples.filter(s=>s.source==='rounded').length+' legacy rounded observations. A tight group can still miss your target.'} Keep the same golfer and camera setup across clips.</p>
  <details><summary>Inspect {samples.length} measurements by review save date</summary>
  <div className="sampleList">{samples.map(s=><button type="button" className="secondary" key={s.review.id} onClick={()=>onReview(s.review)}><span>{new Date(s.date).toLocaleString()} · {s.review.videoName} · {s.source}</span><strong>{fmt(s.value)}</strong></button>)}</div></details>
 </div>;
}

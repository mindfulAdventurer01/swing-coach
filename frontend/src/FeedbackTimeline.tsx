import React,{useState} from 'react';
import type {Profile} from './coaching';
import type {Snapshot} from './review';
import {timelineRows,timelineMatches} from './feedbackTimeline';
import type {TimelineFilter} from './feedbackTimeline';
const labels={good:'On target',warn:'Near limit',bad:'Outside target',unknown:'Not measurable',info:'Measurement only'};
const filters:{value:TimelineFilter;label:string}[]=[{value:'all',label:'All'},{value:'attention',label:'Needs attention'},{value:'positive',label:'On target'},{value:'missing',label:'Missing data'}];
export default function FeedbackTimeline({snapshots,profile,onSeek,disabled}:{snapshots:Snapshot[];profile:Profile;onSeek:(t:number)=>void;disabled:boolean}){
 const [filter,setFilter]=useState<TimelineFilter>('all'),rows=timelineRows(snapshots,profile),shown=rows.filter(r=>timelineMatches(r.counts,filter));
 return <section className="checkpointFeedback"><div className="panelTitle"><div><h3>Checkpoint feedback timeline</h3><p>Confirmed positions only. Review the frame behind each flag.</p></div></div>
 {!rows.length?<p className="hint">Confirm Address, Top (actual turnaround) and Impact to begin the timeline.</p>:<>
 <div className="filterBar" aria-label="Filter checkpoint feedback">{filters.map(f=><button key={f.value} className={filter===f.value?'selected':'secondary'} aria-pressed={filter===f.value} onClick={()=>setFilter(f.value)}>{f.label}</button>)}</div>
 {shown.length===0&&<p className="hint">No confirmed positions match this filter.</p>}
 <div className="checkpointFeedbackList">{shown.map(s=><div className="checkpointFeedbackRow" key={s.position||s.phase}>
  <div className="feedbackRowTop"><div><strong>{s.position?s.position+' · ':''}{s.phase}</strong><span className="hint"> {s.t.toFixed(3)} s</span></div><button className="secondary" disabled={disabled} onClick={()=>onSeek(s.t)}>Review frame</button></div>
  <div className="flagCounts">{s.counts.bad>0&&<span className="flag bad">{s.counts.bad} outside target</span>}{s.counts.warn>0&&<span className="flag warn">{s.counts.warn} near limit</span>}{s.counts.good>0&&<span className="flag good">{s.counts.good} on target</span>}{s.counts.unknown>0&&<span className="flag unknown">{s.counts.unknown} not measurable</span>}{s.counts.info>0&&<span className="flag info">{s.counts.info} measurement only</span>}</div>
  <details><summary>Measurements and cues</summary>{s.rows.map(r=><div className="timelineMetric" key={r.id}><strong>{r.name}</strong><span className={'flag '+r.state}>{labels[r.state]} · {r.value}</span><p>{r.target!=='Not enabled'&&r.state!=='unknown'?'Target: '+r.target+' · ':''}{r.state==='bad'||r.state==='warn'?r.action:r.state==='unknown'?r.reason:r.state==='good'?'Keep consistent within this selected target.':'No active target.'}</p></div>)}</details>
 </div>)}</div>
 <p className="hint">Counts describe individual projected metrics, not a golf-swing score. Missing observations and unsupported 3D turn are not faults. An on-target metric does not establish that the whole checkpoint is ideal.</p></>}
 </section>;
}

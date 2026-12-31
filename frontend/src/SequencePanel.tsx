import {useState} from 'react';
import {segment,labels,readout,type Sequence,sequenceCoach} from './sequenceCoach.js';
import {positionName} from './positions.js';
import {drillFor} from './coachCues.js';
import type {Profile} from './coaching.js';
type Props={patternAt?:(position:import('./positions.js').Position,metric:string)=>import('./practiceRanking.js').Pattern|undefined;result:ReturnType<typeof sequenceCoach>;profile:Profile;disabled:boolean;hasFocus:boolean;onReplay?:(s:Sequence)=>void;onJump:(t:number)=>void;onFocus:(s:Sequence)=>void};
const keyOf=(s:Sequence)=>s.metric+s.from.position;
export default function SequencePanel({result,patternAt,profile,disabled,hasFocus,onReplay,onJump,onFocus}:Props){
 const [key,setKey]=useState('');
 const [phase,setPhase]=useState('');
 const phases:string[]=[...new Set(result.items.map(x=>segment(x.from.position)))];
 const active=phases.includes(phase)?phase:'';
 const options=result.items.filter(x=>!active||segment(x.from.position)===active);
 const s=options.find(x=>keyOf(x)===key)??options[0];
 if(!s)return <div className="sequence"><h3>Swing review</h3><p>{result.reason}</p></div>;
 const point=s.focus??s.to,drill=drillFor(s.metric,profile,point.position,patternAt?.(point.position,s.metric));
 return <div className="sequence">
 <div className="panelTitle"><h3>Swing review</h3><select aria-label="Swing phase" value={active} onChange={e=>{setPhase(e.target.value);setKey('')}}>
 <option value="">All phases</option>{phases.map(p=><option key={p} value={p}>{p}</option>)}</select>
 <select aria-label="Checkpoint comparison"  value={keyOf(s)} onChange={e=>setKey(e.target.value)}>{options.map(x=><option key={keyOf(x)} value={keyOf(x)}>{x.title} · {x.from.position} → {x.to.position}</option>)}</select></div>
 <p><strong>{segment(s.from.position)} · {s.summary}</strong></p>
 <div className="sequenceFrames">{[s.from,s.to].map(p=><button type="button" key={p.position} disabled={disabled} onClick={()=>onJump(p.t)}>
 <strong>{p.position} · {positionName[p.position]}</strong><span className={'flag '+p.state}>{labels[p.state]}</span>
 <b>{readout(p)}</b>{p.target&&<span>Target {p.target}</span>}<small>{p.sources.join(' + ')}</small><span>View frame · {p.t.toFixed(3)} s</span>
 </button>)}</div>
 {onReplay&&<div className="syncBar"><button type="button" className="primary" disabled={disabled} onClick={()=>onReplay(s)}>Replay {s.from.position} to {s.to.position} at ¼ speed</button></div>}
 <p>{s.delta} between frames. {s.why}</p>
 {[s.from,s.to].filter(p=>p.state==='warn'||p.state==='bad').map(p=><p key={p.position}><strong>{p.position}</strong> · {p.reason}</p>)}
 <p className="hint">Each checkpoint uses its own practice target. The two frames cannot pinpoint when a change began. {s.to.unit==='%'?'Percentages use address torso length.':''}</p>
 {s.focus?<><details open key={keyOf(s)}><summary>{drill.title}</summary><ol>{drill.steps.map(step=><li key={step}>{step}</li>)}</ol>
 <p>Retest {point.position} against {point.target}. {drill.retest}</p></details>
 <button type="button" disabled={disabled||hasFocus} className="secondary" onClick={()=>onFocus(s)}>{hasFocus?'Practice focus already active':'Practice '+s.title.toLowerCase()+' at '+point.position}</button></>:<p className="hint">{s.priority===2?'Record the same shot again and check both positions.':'Use the same club, shot and camera setup to repeat the comparison.'}</p>}
 </div>;
}

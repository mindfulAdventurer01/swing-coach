import {useState} from 'react';
import type {Review} from './review.js';
import type {PracticeFocus,FocusClip,ShotLog} from './practiceFocus.js';
import {compareFocus,completeFocus,rehearseFocus,attempts,progress,progressText,shotText,strikes,distanceChange,maxAttempts} from './practiceFocus.js';
import {drillFor} from './coachCues.js';

function downloadProgress(task:PracticeFocus){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([progressText(task)],{type:'text/plain;charset=utf-8'}));
 link.download='swing-practice-progress.txt';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

type Props={task:PracticeFocus;current:Review;clip:FocusClip|null;onChange:(task:PracticeFocus)=>boolean;onFinish:()=>Promise<boolean>;onClear:()=>void};
export default function PracticeFocusPanel({task,current,clip,onChange,onFinish,onClear}:Props){
 const [saving,setSaving]=useState(false);
 const [note,setNote]=useState(''),[strike,setStrike]=useState(''),[carry,setCarry]=useState(''),[goal,setGoal]=useState(''),[error,setError]=useState('');
 const drill=drillFor(task.metric,task.profile,task.position,task.pattern);
 const compare=clip?compareFocus(task,current,clip):{outcome:null,reason:'Load a matching retest recording.'};
 const list=attempts(task),stats=progress(task);
 function save(){
  if(!clip)return;
  const shot:ShotLog={};
  if(strike)shot.strike=strike as ShotLog['strike'];
  if(carry!=='')shot.carry=Number(carry);
  if(goal!=='')shot.goal=Number(goal);
  const next=completeFocus(task,current,clip,note,new Date().toISOString(),shot);
  if(!next){setError('Check the recording, measurement and distances before saving.');return;}
  if(onChange(next)){setNote('');setStrike('');setCarry('');setGoal('');setError('');}
 }
 return <div className="practicePlan focusPlan">
 <div className="panelTitle"><div><h3>Active practice focus</h3><p>{task.position||task.phase} · {task.name}</p></div>
 <button className="textbtn" disabled={saving} onClick={()=>{if(confirm('Discard the active focus without archiving? Previously saved snapshots stay in the archive.'))onClear()}}>Discard focus</button></div>
 <button className="secondary" disabled={saving} onClick={async()=>{setSaving(true);try{await onFinish();}finally{setSaving(false)}}}>{saving?'Archiving…':'Archive and finish'}</button>
 <p className="hint">Saves a local snapshot of this focus, saved retests and reference library before clearing the active focus. Save any pending retest first.</p>
 <p>Baseline {task.baseline.value} · Target {task.baseline.target} · {task.clip.name} at {task.baseline.t.toFixed(3)} s</p>
 <p>{task.profile.club} · {task.profile.shot} · {task.profile.view} · {task.profile.handed}-handed</p>
 <details open={task.status==='planned'}><summary>{drill.title}</summary><ol>{drill.steps.map(step=><li key={step}>{step}</li>)}</ol></details>
 {task.status==='planned'?<>
 <label>Practice note (optional)<textarea maxLength={500} rows={2} value={note} onChange={e=>setNote(e.target.value)}/></label>
 <button className="primary" onClick={()=>{if(onChange(rehearseFocus(task,note)))setNote('')}}>Mark rehearsal complete</button>
 </>:<>
 {task.note&&<p>{task.note}</p>}
 {list.length>0&&<div className="candidateBox">
 <h3>Progress · {list.length} of {maxAttempts} retests saved</h3>
 <p role="status">{stats.summary}</p><p><strong>{stats.next}</strong></p>
 <ol className="progressMarks" aria-label="Retests in order">{list.map((a,i)=><li key={i} className={'flag '+a.observation.state} title={distanceChange(task,a.observation)}>{i+1} · {a.observation.state==='good'?'In':a.observation.state==='warn'?'Near':'Out'}</li>)}</ol>
 <details><summary>Review all retests</summary>{list.map((a,i)=><div className="drillCard" key={i}>
 <strong>{i+1}. {a.clip.name} · {a.observation.value}</strong><p>{a.result} · {distanceChange(task,a.observation)}</p>
 <p>{shotText(a.shot)}</p>{a.note&&<p>{a.note}</p>}</div>)}</details>
 <button className="secondary" onClick={()=>downloadProgress(task)}>Export progress (.txt)</button>
 </div>}
 {list.length<maxAttempts&&<p>{drill.retest}</p>}
 <p className="hint">{compare.reason}</p>
 {compare.outcome&&clip&&<form onSubmit={e=>{e.preventDefault();save()}}>
 <p><strong>Retest {list.length+1} · {compare.outcome.observation.value} · {compare.outcome.result}</strong></p>
 <p>Compared with baseline · {distanceChange(task,compare.outcome.observation)}</p>
 <p>Optional shot details you measured or observed</p>
 <label>Strike<select value={strike} onChange={e=>setStrike(e.target.value)}><option value="">Unreported</option>{strikes.map(s=><option key={s}>{s}</option>)}</select></label>
 <div className="carryFields"><label>Target carry (yd)<input type="number" min="0" max="600" step="any" value={goal} onChange={e=>setGoal(e.target.value)}/></label>
 <label>Actual carry (yd)<input type="number" min="0" max="600" step="any" value={carry} onChange={e=>setCarry(e.target.value)}/></label></div>
 <label>Feel or ball flight<textarea maxLength={500} rows={2} value={note} onChange={e=>setNote(e.target.value)}/></label>
 {error&&<p role="alert">{error}</p>}<button className="primary" type="submit">Save retest result</button>
 </form>}
 </>}
 <p className="hint">Saved in this browser. Use a different recording for each retest. Matching a projected target alone cannot confirm better contact.</p>
 </div>;
}

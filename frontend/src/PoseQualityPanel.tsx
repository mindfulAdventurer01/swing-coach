import React from 'react';
import type {Joint} from './coaching';
import type {EvidenceMap,TimelineAudit,EvidenceStatus} from './poseEvidence';
import {summarizeQuality} from './poseEvidence';
type Quality=ReturnType<typeof summarizeQuality>;
const names:Record<EvidenceStatus,string>={measured:'Frame-matched model point',manual:'Manually placed',assisted:'Frame-matched assisted patch',estimated:'Interpolated (visual only)','low-score':'Low score (not graded)','outside':'Outside image','unverified-clock':'Timing unverified (not graded)','stale-seed':'Seed changed (retrack)','clock-conflict':'Timebase conflict','geometry-conflict':'Geometry conflict',missing:'Not observed'};
const usable=(status:EvidenceStatus)=>status==='manual'||status==='measured'||status==='assisted';
const title=(s:string)=>s.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
export default function PoseQualityPanel({audit,quality,evidence,selected,canCorrect,onSelect,showUncertain,onShowUncertain,estimates,onEstimates,onPrevious,onNext,hasPrevious,hasNext}:{audit:TimelineAudit;quality:Quality;evidence:EvidenceMap;selected:Joint;canCorrect:boolean;onSelect:(j:Joint)=>void;showUncertain:boolean;onShowUncertain:(v:boolean)=>void;estimates:boolean;onEstimates:(v:boolean)=>void;onPrevious:()=>void;onNext:()=>void;hasPrevious:boolean;hasNext:boolean}){
 const entries=Object.entries(evidence) as [Joint,NonNullable<EvidenceMap[Joint]>][];
 const available=entries.filter(([,v])=>usable(v.status)).length;
 return <section className="qualityPanel">
  <div className="panelTitle"><div><h3>Tracking evidence</h3><p>{available} of {entries.length} inspected landmarks eligible for measurements on this frame</p></div><span className={'qualityState '+(['indexed','presentation'].includes(audit.state)?'qualityOk':'')}>{audit.state==='indexed'?'Index matched':audit.state==='presentation'?'Presentation clock':audit.state==='empty'?'No body samples':'Review needed'}</span></div>
  <p className="hint">{audit.reason}{audit.state==='indexed'&&audit.maxDeltaMs!==null?' '+audit.matched+'/'+audit.total+' samples matched; max timestamp difference '+audit.maxDeltaMs.toFixed(2)+' ms.':''}</p>
  <div className="diagnosticActions"><button className="secondary" disabled={!hasPrevious} onClick={onPrevious}>Previous tracked frame</button><button className="secondary" disabled={!hasNext} onClick={onNext}>Next tracked frame</button></div>
  <div className="overlayToggles"><label className="check"><input type="checkbox" checked={showUncertain} onChange={e=>onShowUncertain(e.target.checked)}/>Show ungraded points</label><label className="check"><input type="checkbox" checked={estimates} onChange={e=>onEstimates(e.target.checked)}/>Interpolate short gaps (visual only)</label></div>
  <p className="hint">Solid points: frame-matched observations or manual edits. Hollow orange points: visual-only. Model and patch scores are not calibrated probabilities.</p>
  <details><summary>Landmark status on this frame</summary><div className="qualityJointGrid">{entries.map(([j,v])=><button className={'qualityJoint '+(j===selected?'selected':'')} disabled={!canCorrect} key={j} onClick={()=>onSelect(j)} title={canCorrect?'Select landmark to correct':'Pause in Hybrid mode to correct'}><span><strong>{title(j)}</strong><small>{names[v.status]}</small></span><span className={usable(v.status)?'qualityGood':'qualityMuted'}>{v.score===null?'—':Math.round(v.score*100)+'%'}</span></button>)}</div><p className="hint">Select a landmark, then click its true location on the paused frame to replace an uncertain observation. Manual placement remains visually inspectable.</p></details>
  {audit.total>0&&<details><summary>Clip-wide landmark coverage</summary><p className="hint">Raw sampled model observations passing the visible-image and engineering score checks; not accuracy or proof of temporal alignment.</p><div className="qualityJointGrid">{quality.map(q=><div className="qualityJoint" key={q.joint}><span><strong>{title(q.joint)}</strong><small>{q.low} low · {q.outside} outside · {q.missing} missing</small></span><span>{Math.round(100*q.usable/Math.max(1,q.total))}%</span></div>)}</div></details>}
 </section>;
}

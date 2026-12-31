import {segment,sequenceCoach,labels as sequenceLabels,readout} from './sequenceCoach.js';
import type {VideoIndex} from './videoTime.js';
import type {Review} from './review.js';
import {practiceRanking} from './practiceRanking.js';
import {positiveHighlights} from './review.js';
import {drillFor} from './coachCues.js';
import {scenarioFor} from './scenarioCatalog.js';
import {timelineRows} from './feedbackTimeline.js';
export type ReportEvidence=(t:number,id:string,position?:import('./positions.js').Position)=>ReturnType<typeof import('./poseEvidence.js').metricEvidence>;
// All user and imported strings are text, not Markdown syntax or raw HTML.
const md=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/[\r\n]+/g,' ').replace(/[\\`*_{}\[\]()#!|]/g,'\\$&');
const labels={good:'On target',warn:'Near limit',bad:'Outside target',unknown:'Not measurable',info:'Measurement only'};
export function formatReviewReport(review:Review,created:string,evidence?:ReportEvidence,index?:VideoIndex|null,history:Review[]=[]):string{
 const p=review.profile,scenario=scenarioFor(p),{ranked:priorities,patterns}=practiceRanking(review,history),positives=positiveHighlights(review.snapshots);
 const out=['# Swing Coach practice review','', 'Recorded review: '+md(created),'','Video: '+md(review.videoName),'',
  '- Context: '+md([p.club,p.shot,p.view,p.handed+'-handed'].join(' · ')),
  '- Mode: '+md(review.mode)+'; video aspect '+review.aspect.toFixed(3),
  '- Evidence policy: '+md(review.evidencePolicy||'Legacy / unspecified'),
  '- Built-in reference catalog: '+(scenario?md(scenario.version)+' (qualitative only)':'No matching template'),
  '- Target flags: '+(p.enabled?'Enabled for selected projected practice bands':'Disabled; measurement mode')];
 if(p.referencePin)out.push('- Personal exemplar: '+md(p.referencePin.sourceLabel)+' · '+md(p.referencePin.id)+' v'+p.referencePin.version+' · '+(p.referencePin.modified?'user-adjusted bands':'draft bands')+' · one unvalidated local sample.');
 else out.push('- Targets: exploratory/user-selected; not an authoritative ideal.');
 const sequence=sequenceCoach(review,evidence,index);
 if(sequence.items.length){
  out.push('','## Swing review','','Each frame is compared with its own selected target. Only confirmed adjacent positions are included.','');
  for(const s of sequence.items){
   out.push('### '+md(segment(s.from.position)+' · '+s.title+' · '+s.from.position+' → '+s.to.position),'',md(s.summary),'');
   for(const point of [s.from,s.to])out.push('- '+md([point.position,point.t.toFixed(3)+' s',readout(point),sequenceLabels[point.state],point.target,point.reason,...point.sources].filter(Boolean).join(' · ')));
   out.push('',md(s.delta+' between frames. '+s.why),'');
   if(s.focus&&s===sequence.items[0]){
    const drill=drillFor(s.metric,p,s.focus.position,patterns.find(x=>x.position===s.focus?.position&&x.feedback.id===s.metric)?.pattern);
    out.push('**'+md(drill.title)+'**','',...drill.steps.map((step,i)=>(i+1)+'. '+md(step)),'',md('Retest '+s.focus.position+' against '+s.focus.target+'. '+drill.retest),'');
   }
  }
 }else if(review.capture)out.push('','## Swing review','',md(sequence.reason),'');
 if(patterns.length)out.push('','## Patterns across swings','',...patterns.map(x=>'- '+md(x.position+' · '+x.feedback.name+' · '+x.summary)));
 out.push('','## Practice priorities','');
 if(!priorities.length)out.push('No eligible red or amber targets at the confirmed positions. This does not establish an ideal swing.');
 else for(const priority of priorities){
  const f=priority.feedback,drill=drillFor(f.id,p,priority.position,priority.pattern);
  out.push('### '+md((priority.position||priority.phase)+' — '+f.name),'','Frame '+priority.t.toFixed(3)+' s; '+md(labels[f.state])+'; measured '+md(f.value)+'; target '+md(f.target)+'.','',md(priority.summary),'',md(f.reason),'',md(priority.pattern==='mixed'?'Check consistency before choosing a correction.':f.action),'','**Rehearsal: '+md(drill.title)+'**','',...drill.steps.map((s,i)=>(i+1)+'. '+md(s)),'','Retest: '+md(drill.retest),'');
 }
 out.push('','## Positive observations','');
 if(!positives.length)out.push('No consistently on-target metric across the available graded checkpoints.');
 else positives.forEach(f=>out.push('- '+md(f.name)+' within target at '+f.good+' graded checkpoint(s).'));
 out.push('','## Confirmed positions','');
 for(const row of timelineRows(review.snapshots,p)){
  const c=row.counts;
  out.push('### '+md((row.position?row.position+' · ':'')+row.phase)+' — '+row.t.toFixed(3)+' s','',
   c.good+' on target; '+c.warn+' near limit; '+c.bad+' outside; '+c.unknown+' not measurable; '+c.info+' measurement only.','',
   '| Projected metric | Value | Result | Target | Evidence / next step |','|---|---|---|---|---|');
  for(const f of row.rows){
   const ev=evidence?.(row.t,f.id,row.position);
   const source=ev?ev.missing.length?'Missing: '+ev.missing.join(', '):'Sources: '+ev.sources.join(' + '):'';
   const action=f.state==='bad'||f.state==='warn'?f.action:f.reason;
   out.push('| '+[f.name,f.value,labels[f.state],f.target,[source,action].filter(Boolean).join('. ')].map(md).join(' | ')+' |');
  }
  out.push('');
 }
 out.push('## Interpretation and retest','',
  '- Review the marked frames; a flag is a comparison to a selected target, not a diagnosis or ball-flight cause.',
  '- Retest the same club, shot, camera setup, handedness, targets and evidence policy. Confirm the same positions and actual strike separately.',
  '- Missing observations are not faults. Scores are not calibrated confidence probabilities. True hip/shoulder rotation and authoritative ideal values are not established by a single uncalibrated camera.',
  '- This local Markdown report contains no video or images. It can be shared separately from the original clip.','');
 return out.join('\n');
}

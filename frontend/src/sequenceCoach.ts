import type {Review} from './review.js';
import type {Position} from './positions.js';
import {positionName,positions as checkpoints} from './positions.js';
import {validMeasurement} from './measurement.js';
import type {ReportEvidence} from './coachingReport.js';
import {matchIndexedTime} from './poseEvidence.js';
import type {VideoIndex} from './videoTime.js';

export function segment(p:Position){
 if(p==='P1')return 'Takeaway';
 if(p==='P2'||p==='P3')return 'Backswing';
 if(p==='P4'||p==='P5'||p==='P6')return 'Downswing';
 return 'Follow-through';
}
const topics=[
 ['hinge','Forearm and shaft','Compare the lead forearm and shaft together. A change in this projected angle alone cannot establish a flip or early release.'],
 ['shaft','Shaft angle','Check the grip and clubhead on both images. The angle from vertical cannot establish club path or face direction.'],
 ['posture','Torso position','Use the line joining shoulder and hip centers. It shows the tilt visible from this camera.'],
 ['torso','Change from address','Compare the torso line with address. The amount of change does not tell you which way the body moved.'],
 ['hipdrift','Hip center travel','Compare the midpoint of the hips with address. Total image displacement cannot identify an early extension or a lateral slide.'],
 ['arm','Lead arm','Check the shoulder and wrist on the same side. The arm line can look shorter when it points toward the camera.'],
 ['elbow','Lead elbow','Follow shoulder, elbow and wrist through both frames. Check any hidden joint before changing the swing.'],
 ['head','Head movement','Check the nose against address. A turning head can move that point even if the head center stays steady.']
] as const;
export type EventPoint={position:Position;t:number;value:number;unit:string;state:'good'|'warn'|'bad'|'info';target:string;reason:string;sources:string[]};
export type Sequence={metric:string;title:string;why:string;from:EventPoint;to:EventPoint;summary:string;delta:string;priority:number;focus:EventPoint|null};
export const labels={good:'Within target',warn:'Near limit',bad:'Outside target',info:'Measured only'};
export function readout(p:EventPoint){return Number(p.value.toFixed(2))+p.unit;}
export function sequenceCoach(review:Review,evidence?:ReportEvidence,index?:VideoIndex|null):{reason:string;items:Sequence[]}{
 const empty=(reason:string)=>({reason,items:[] as Sequence[]});
 if(review.capture?.clock!=='presentation'||!evidence)return empty('Use presentation timestamps and a review with landmark evidence to compare neighboring checkpoints.');
 if(review.profile.referencePin&&Math.abs(review.profile.referencePin.aspect-review.aspect)>=.02)return empty('Match the reference camera aspect before comparing positions.');
 const marks=new Map<Position,Review['snapshots'][number]>();
 let last=-1,lastFrame=-1;
 for(const s of review.snapshots){
  if(!s.position||s.phase!==positionName[s.position]||marks.has(s.position)||!Number.isFinite(s.t)||s.t<0||s.t>45.001||s.t<=last)return empty('Check the order and timestamps of your confirmed positions.');
  if(index){
   const i=matchIndexedTime(index,s.t);
   if(i===null||i<=lastFrame)return empty('Step to a distinct indexed frame for each checkpoint and confirm the marks again.');
   lastFrame=i;
  }
  last=s.t;marks.set(s.position,s);
 }
 if(checkpoints.some((p,i)=>i>0&&marks.has(p)&&checkpoints.slice(0,i).some(q=>marks.has(q)&&marks.get(q)!.t>=marks.get(p)!.t)))return empty('Review the swing checkpoint order.');
 if(!marks.has('P1')||!marks.has('P4')||!marks.has('P7'))return empty('Confirm Address, Top and Impact first.');
 if(!checkpoints.some((p,i)=>i>0&&marks.has(p)&&marks.has(checkpoints[i-1])))return empty('Confirm a visible neighboring checkpoint. Try P2 for takeaway, P3 for backswing, P5 or P6 for downswing, or P8 for follow-through.');
 const items:Sequence[]=[];
 for(const [metric,title,why] of topics){
  const points=checkpoints.map((position):EventPoint|null=>{
   const s=marks.get(position);if(!s)return null;
   const f=s.feedback.find(x=>x.id===metric);
   if(!f||!f.measurement||f.state==='unknown'||f.confidence===null||!Number.isFinite(f.confidence)||f.confidence<.65||f.confidence>1||!validMeasurement(metric,f.measurement,f.value,f.state))return null;
   const ev=evidence(s.t,metric,position);
   if(!ev||ev.missing.length||!ev.sources.length||(ev.score!==null&&(!Number.isFinite(ev.score)||ev.score<.65||ev.score>1)))return null;
   const graded=review.profile.enabled&&f.state!=='info';
   return {position,t:s.t,value:f.measurement.value,unit:f.measurement.unit==='degrees'?'°':'%',state:graded?f.state:'info',target:graded?f.target:'',reason:graded?f.reason:'',sources:ev.sources};
  });
  for(let i=1;i<points.length;i++){
   const from=points[i-1],to=points[i];if(!from||!to)continue;
   const diff=to.value-from.value,abs=Math.abs(diff);
   const delta=(abs<.005?'Less than 0.005':Number(abs.toFixed(2)))+(to.unit==='%'?' percentage points':'°')+(abs<.005?' change':diff>0?' higher':' lower');
   const issue=(p:EventPoint)=>p.state==='bad'||p.state==='warn';
   const pair=from.position+' → '+to.position;
   let summary=pair+' · Compare the two measurements without assigning a trend.',priority=0;
   if(from.state!=='info'&&to.state!=='info'){
    if(!issue(from)&&issue(to)){summary=from.position+' met its target. Review the change into '+to.position+'.';priority=5;}
    else if(issue(from)&&issue(to)){summary='Both positions missed their own targets. Start with '+from.position+'.';priority=4;}
    else if(issue(from)){summary=to.position+' met its target after a miss at '+from.position+'. Keep the later position in your retest.';priority=3;}
    else {summary='Both positions met their selected targets. Keep this sequence in your next swing.';priority=1;}
   }else if(issue(from)||issue(to)){summary='Only '+(issue(from)?from.position:to.position)+' has a graded result. Review that frame first.';priority=2;}
   const focus=issue(from)?from:issue(to)?to:null;
   items.push({metric,title,why,from,to,summary,delta,priority:priority*2+Number(focus?.state==='bad'),focus});
  }
 }
 items.sort((a,b)=>b.priority-a.priority||a.from.t-b.from.t);
 return items.length?{items,reason:''}:empty('Check that the same landmarks are visible at both neighboring positions. For release review, place the lead elbow, wrist, grip and clubhead at P6 and Impact. Missing points stay ungraded.');
}

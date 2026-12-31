import {defaultProfile,evaluate} from './coaching.js';
import type {Marks,Pose,Profile} from './coaching.js';
import {allMarks,positions,positionPhase,validPositionMarks} from './positions.js';
import type {DetailMarks,PositionTargets,PositionTarget} from './positions.js';
import {contextKey,scenarioFor,validReferencePin} from './scenarioCatalog.js';
import {targetFields} from './referenceProfiles.js';
type Input={primary:Profile;reference:Profile;primaryAspect:number;referenceAspect:number;marks:Marks;details:DetailMarks;poseAt:(t:number)=>Pose;sourceLabel:string;id:string;presentationClock:boolean};
type Result={profile:Profile|null;reason:string;positionCount:number;metricCount:number};
const mapping={shaft:['shaftTarget','shaftTolerance',10],elbow:['elbowTarget','elbowTolerance',12],posture:['postureTarget','postureTolerance',10],stance:['stanceTarget','stanceTolerance',.15],arm:['armTarget','armTolerance',10],hinge:['hingeTarget','hingeTolerance',12]} as const;
/** One matched, user-selected local exemplar creates *draft* positional bands.
 * No displacement maximum derived from a single observation, no guesses for
 * missing joints, no inference of true rotation, no grade outside marked phases. */
export function buildPersonalProfile(x:Input):Result{
 const empty=(reason:string):Result=>({profile:null,reason,positionCount:0,metricCount:0});
 if(!scenarioFor(x.primary)||contextKey(x.primary)!==contextKey(x.reference))return empty('Reference club, shot, view and handedness must match exactly.');
 if(!Number.isFinite(x.primaryAspect)||!Number.isFinite(x.referenceAspect)||x.referenceAspect<.05||x.referenceAspect>20||Math.abs(x.primaryAspect-x.referenceAspect)>=.02)return empty('Reference video geometry differs. Refilm from the same view and aspect.');
 if(!x.presentationClock)return empty('Reanalyse or manually annotate the reference using presentation timestamps; legacy nominal clocks cannot establish a baseline.');
 if(!validPositionMarks(x.marks,x.details)||x.marks.Address===undefined||x.marks.Top===undefined||x.marks.Impact===undefined)return empty('Reference needs confirmed address, actual turnaround and impact in order.');
 const profile=defaultProfile(x.primary.club,x.primary.shot,x.primary.view,x.primary.handed),base=x.poseAt(x.marks.Address),all=allMarks(x.marks,x.details);
 const targets:PositionTargets={};let metricCount=0,positionCount=0;
 for(const pos of positions){
  const t=all[pos];if(t===undefined)continue;
  const fields:PositionTarget={};
  for(const row of evaluate(x.poseAt(t),base,positionPhase(pos),profile,x.referenceAspect,pos)){
   if(row.state==='unknown'||!Object.hasOwn(mapping,row.id))continue;
   const [field,tolerance,width]=mapping[row.id as keyof typeof mapping];
   const value=Number.parseFloat(row.value)/(field==='stanceTarget'?100:1);
   const [lo,hi]=targetFields[field];
   if(!Number.isFinite(value)||value<lo||value>hi)continue;
   fields[field]=value;fields[tolerance]=width;metricCount++;
  }
  if(Object.keys(fields).length){targets[pos]=fields;positionCount++;}
 }
 if(!metricCount)return empty('No eligible projected angle or stance measurements in the reference. Inspect and manually correct its frames.');
 const pin={kind:'personal-exemplar' as const,id:x.id,version:1 as const,contextKey:contextKey(profile),sourceLabel:x.sourceLabel.slice(0,180),capture:'single-camera-2d' as const,verification:'unvalidated' as const,sampleCount:1 as const,aspect:x.referenceAspect,positionCount,metricCount,modified:false};
 if(!validReferencePin(pin,profile))return empty('Invalid reference identity.');
 return {profile:{...profile,enabled:false,gradeScope:'checkpoint-only',referencePin:pin,positionTargets:targets},positionCount,metricCount,reason:'Draft bands copied from one selected reference. Illustrative tolerances need review; flags remain disabled.'};
}

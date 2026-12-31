import {jointNames,nearest,distance} from './coaching.js';
import type {Frame,Joint,Point,Pose} from './coaching.js';
import {frameAt,poseGeometryCompatible} from './videoTime.js';
import type {VideoIndex} from './videoTime.js';

/** A score threshold is a conservative engineering setting, not a calibrated probability. */
export const MIN_SCORE=.65, MAX_PTS_ERROR=.0005, MAX_ESTIMATE_GAP=.075;
export const bodyJoints=jointNames.filter(j=>j!=='grip'&&j!=='clubhead');
export type PoseMeta={timebase:'container-presentation'|'approximate';width:number;height:number;rotation:number|null};
export type TimelineAudit={state:'empty'|'geometry-conflict'|'clock-conflict'|'unverified'|'presentation'|'indexed';matched:number;total:number;maxDeltaMs:number|null;reason:string};
export type FrameClock='presented'|'indexed'|'nominal'|'pending'|'checkpoint';
export type EvidenceStatus='measured'|'manual'|'assisted'|'low-score'|'outside'|'unverified-clock'|'stale-seed'|'estimated'|'missing'|'geometry-conflict'|'clock-conflict';
export type JointEvidence={status:EvidenceStatus;score:number|null;sampleTime:number|null};
export type EvidenceMap=Partial<Record<Joint,JointEvidence>>;
export function parsePoseMeta(value:unknown):PoseMeta|null{
 if(!value||typeof value!=='object')return null;
 const m=value as PoseMeta;
 if(!['container-presentation','approximate'].includes(m.timebase)||![m.width,m.height].every(n=>Number.isInteger(n)&&n>0&&n<=16384)||(m.rotation!==null&&(!Number.isFinite(m.rotation)||Math.abs(m.rotation)>360)))return null;
 return {timebase:m.timebase,width:m.width,height:m.height,rotation:m.rotation};
}
export function metaFromResponse(value:unknown):PoseMeta|null{
 if(!value||typeof value!=='object')return null;const v=value as Record<string,unknown>;
 const rotation=v.rotation_metadata===null||v.rotation_metadata===undefined?null:typeof v.rotation_metadata==='string'&&v.rotation_metadata.trim()?Number(v.rotation_metadata):v.rotation_metadata;
 return parsePoseMeta({timebase:v.timebase,width:v.width,height:v.height,rotation});
}
export function visiblePoint(p:Point|undefined):p is Point{
 return !!p&&[p.x,p.y,p.confidence].every(Number.isFinite)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&p.confidence>=0&&p.confidence<=1;
}
export function reliablePoint(p:Point|undefined):p is Point{return visiblePoint(p)&&p.confidence>=MIN_SCORE;}
/** Match the nearest indexed sample only within timestamp rounding tolerance and
 * strictly less than half a real neighboring frame interval. No offset search. */
export function matchIndexedTime(index:VideoIndex,t:number):number|null{
 if(!Number.isFinite(t)||!index.timestamps.length)return null;
 const times=index.timestamps,lo=frameAt(times,t),hi=Math.min(times.length-1,lo+1);
 const i=Math.abs(times[lo]-t)<=Math.abs(times[hi]-t)?lo:hi;
 const localGap=Math.min(i>0?times[i]-times[i-1]:Infinity,i+1<times.length?times[i+1]-times[i]:Infinity);
 return Math.abs(times[i]-t)<=Math.min(MAX_PTS_ERROR,localGap*.4)?i:null;
}
export function auditPoseTimeline(frames:Frame[],index:VideoIndex|null,meta:PoseMeta|null,aspect:number):TimelineAudit{
 const result=(state:TimelineAudit['state'],reason:string,matched=0,maxDeltaMs:number|null=null):TimelineAudit=>({state,reason,matched,total:frames.length,maxDeltaMs});
 if(!frames.length)return result('empty','No automatic body samples.');
 if(!Number.isFinite(aspect)||aspect<=0||!poseGeometryCompatible(index,aspect)||(meta&&((meta.rotation!==null&&meta.rotation!==0)||Math.abs(meta.width/meta.height-aspect)>.02)))return result('geometry-conflict','Decoded and displayed geometry may disagree; automatic body samples withheld.');
 let matched=0,maxDelta=0,prev=-1;
 if(index){
  for(const f of frames){const i=matchIndexedTime(index,f.t);if(i===null||i<=prev)continue;matched++;maxDelta=Math.max(maxDelta,Math.abs(index.timestamps[i]-f.t)*1000);prev=i;}
  if(matched!==frames.length)return result('clock-conflict','Pose timestamps do not uniquely match the decoded frame index. Reanalyze an upright clip; no automatic measurements used.',matched,matched?maxDelta:null);
 }
 if(!meta||meta.timebase!=='container-presentation')return result('unverified','Legacy or approximate pose timebase. Reanalyze for frame-matched measurements; these observations are visual only.',matched,index?maxDelta:null);
 if(index)return result('indexed','All sampled pose timestamps uniquely match the decoded index (not an inference-accuracy check).',matched,maxDelta);
 return result('presentation','Container presentation timestamps; compare only to matching presented frame times.');
}
function exactSample(frames:Frame[],t:number,index:VideoIndex|null){
 const best=nearest(frames,t,MAX_PTS_ERROR);
 if(!best)return undefined;
 if(index){const a=matchIndexedTime(index,t),b=matchIndexedTime(index,best.t);if(a===null||a!==b)return undefined;}
 return best;
}
function bracket(frames:Frame[],t:number){
 let lo=0,hi=frames.length;
 while(lo<hi){const m=(lo+hi)>>>1;if(frames[m].t<t)lo=m+1;else hi=m;}
 return [frames[lo-1],frames[lo]] as const;
}
/** Display interpolation: adjacent reliable points only, no missing frame bridging,
 * no interpolation near confirmed impact and no extrapolation. Never grade it. */
export function interpolateVisual(frames:Frame[],t:number,aspect:number,impact?:number):Pose{
 if(!Number.isFinite(t)||!Number.isFinite(aspect)||aspect<=0)return {};
 const [a,b]=bracket(frames,t);
 if(!a||!b||!(a.t<t&&t<b.t)||b.t-a.t>MAX_ESTIMATE_GAP||(impact!==undefined&&a.t<=impact+.03&&b.t>=impact-.03))return {};
 const pose:Pose={},u=(t-a.t)/(b.t-a.t);
 for(const j of bodyJoints){const p=a.pose[j],q=b.pose[j];if(!reliablePoint(p)||!reliablePoint(q)||distance(p,q,aspect)>.08)continue;
  pose[j]={x:p.x+u*(q.x-p.x),y:p.y+u*(q.y-p.y),confidence:Math.min(p.confidence,q.confidence)};
 }
 return pose;
}
export function bodyEvidence(frames:Frame[],t:number,index:VideoIndex|null,audit:TimelineAudit,clock:FrameClock,aspect:number,estimates=false,impact?:number){
 const measured:Pose={},display:Pose={},evidence:EvidenceMap={};
 const aligned=(audit.state==='indexed'&&(clock==='presented'||clock==='indexed'||clock==='checkpoint'))||(audit.state==='presentation'&&(clock==='presented'||clock==='checkpoint'));
 const blocked=audit.state==='geometry-conflict'||audit.state==='clock-conflict';
 const sample=!blocked&&clock!=='pending'?exactSample(frames,t,index):undefined;
 const estimated=!sample&&!blocked&&clock!=='pending'&&estimates?interpolateVisual(frames,t,aspect,impact):{};
 for(const j of bodyJoints){
  const p=sample?.pose[j],q=estimated[j];
  let status:EvidenceStatus='missing';
  if(blocked)status=audit.state as 'geometry-conflict'|'clock-conflict';
  else if(p){
   if(!visiblePoint(p))status='outside';
   else if(!reliablePoint(p)){status='low-score';display[j]=p;}
   else if(!aligned){status='unverified-clock';display[j]=p;}
   else {status='measured';measured[j]=p;display[j]=p;}
  }else if(q){status='estimated';display[j]=q;}
  evidence[j]={status,score:p?.confidence??q?.confidence??null,sampleTime:sample?.t??null};
 }
 return {measured,display,evidence,sampleTime:sample?.t??null};
}
export function summarizeQuality(frames:Frame[]){
 return bodyJoints.map(j=>{
  let usable=0,low=0,outside=0,missing=0;
  for(const f of frames){const p=f.pose[j];if(!p)missing++;else if(!visiblePoint(p))outside++;else if(!reliablePoint(p))low++;else usable++;}
  return {joint:j,usable,low,outside,missing,total:frames.length};
 });
}
/** Raw eligible phase input: keep each time, but remove low-confidence/off-screen points.
 * An unverified or incompatible timeline cannot produce auto candidates. */
export function phaseInput(frames:Frame[],audit:TimelineAudit):Frame[]{
 if(audit.state!=='indexed'&&audit.state!=='presentation')return [];
 return frames.map(f=>({t:f.t,pose:Object.fromEntries(bodyJoints.filter(j=>reliablePoint(f.pose[j])).map(j=>[j,f.pose[j]]))}));
}

/** Explain which observed inputs contribute to a projected metric. 3D turn is
 * deliberately excluded; an image-space point cannot establish axial turn. */
export function metricEvidence(id:string,handed:string,current:EvidenceMap,baseline:EvidenceMap,phase:string){
 const torso:Joint[]=['left_shoulder','right_shoulder','left_hip','right_hip'];
 const side=handed==='Left'?'right':'left';
 const shoulder=(side+'_shoulder') as Joint,elbow=(side+'_elbow') as Joint,wrist=(side+'_wrist') as Joint;
 const requirements:Record<string,{now:Joint[];base:Joint[]}>={
  head:{now:['nose'],base:['nose',...torso]},torso:{now:torso,base:torso},shaft:{now:['grip','clubhead'],base:[]},
  hipdrift:{now:['left_hip','right_hip'],base:torso},elbow:{now:[shoulder,elbow,wrist],base:[]},
  posture:{now:torso,base:[]},stance:{now:['left_ankle','right_ankle'],base:torso},
  arm:{now:[shoulder,wrist],base:[]},hinge:{now:[elbow,wrist,'grip','clubhead'],base:[]},
  shouldertilt:{now:['left_shoulder','right_shoulder'],base:[]}
 };
 const req=requirements[id];if(!req||(id==='stance'&&phase!=='Address'))return null;
 const missing:string[]=[],sources=new Set<string>();let score:number|null=null;
 for(const [which,list,map] of [['Current',req.now,current],['Address',req.base,baseline]] as const){
  for(const j of list){const item=map[j];if(!item||!['measured','manual','assisted'].includes(item.status)){missing.push(which+' '+j.replaceAll('_',' '));continue;}
   sources.add(item.status==='manual'?'manual placement':item.status==='assisted'?'assisted observation':'frame-matched model');
   if(item.status!=='manual'&&item.score!==null)score=score===null?item.score:Math.min(score,item.score);
  }
 }
 return {missing,sources:[...sources],score};
}

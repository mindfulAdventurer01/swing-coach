import {proposeCheckpoints} from './checkpoints.js';
import {positions,allMarks,corePosition,inspectIntermediate,validPositionMarks} from './positions.js';
import type {Position} from './positions.js';
import type {Frame,Marks,Profile} from './coaching.js';
import {matchIndexedTime} from './poseEvidence.js';
import type {VideoIndex} from './videoTime.js';
import type {SessionData} from './session.js';

type Times=Partial<Record<Position,number>>;
export function predict(body:Frame[],club:Frame[],aspect:number,profile:Profile){
 const core=proposeCheckpoints(body,{},aspect,profile.shot),anchors:Marks={},times:Times={};
 for(const c of core.candidates){anchors[c.phase]=c.t;times[corePosition[c.phase]]=c.t;}
 const timeline=new Map<number,Frame['pose']>();
 for(const f of body)timeline.set(f.t,f.pose);
 for(const f of club)timeline.set(f.t,{...timeline.get(f.t),grip:f.pose.grip,clubhead:f.pose.clubhead});
 const samples=Array.from(timeline,([t,pose])=>({t,pose}));
 for(const c of inspectIntermediate(samples,anchors,{},aspect,profile.handed,profile.shot).items)times[c.position]=c.t;
 return times;
}

export function referenceTimes(s:SessionData,index:VideoIndex):Times{
 const other=s.video.frameIndex;
 if(s.analysisMode!=='Manual'||s.frames.length||s.clubFrames.length)throw Error('Use a separate manual session recorded before tracking.');
 if(s.video.annotationClock!=='presentation'||!other||other.timestamps.length!==index.timestamps.length||other.timestamps.some((t,i)=>t!==index.timestamps[i]))throw Error('Both sessions need the same decoded frame index and presentation clock.');
 if(!validPositionMarks(s.marks,s.detailMarks))throw Error('Check reference order.');
 return allMarks(s.marks,s.detailMarks);
}

export function score(index:VideoIndex,truth:Times,guess:Times,absent:Position[],tolerance:number){
 if(!Number.isInteger(tolerance)||tolerance<0||tolerance>5)throw Error('Invalid frame tolerance.');
 function frame(t?:number){
  if(t===undefined)return null;
  const i=matchIndexedTime(index,t);
  if(i===null)throw Error('A checkpoint does not match a decoded frame.');
  return i;
 }
 const rows=positions.map(position=>{
  const reference=frame(truth[position]),prediction=frame(guess[position]);
  if(reference!==null&&absent.includes(position))throw Error('Conflicting reference labels.');
  const frames=reference===null||prediction===null?null:prediction-reference;
  const ms=reference===null||prediction===null?null:1000*(index.timestamps[prediction]-index.timestamps[reference]);
  const outcome=reference===null?(!absent.includes(position)?'Unscored':prediction===null?'Correct skip':'False suggestion'):
   frames===null?'Missed':Math.abs(frames)<=tolerance?'Within tolerance':frames<0?'Early':'Late';
  return {position,reference,prediction,frames,ms,outcome};
 });
 const count=(label:string)=>rows.filter(r=>r.outcome===label).length;
 const timed=rows.filter(r=>r.ms!==null);
 return {tolerance,rows,labeled:timed.length+count('Missed'),timed:timed.length,hits:count('Within tolerance'),missed:count('Missed'),outside:count('Early')+count('Late'),falseSuggestions:count('False suggestion'),correctSkips:count('Correct skip'),unscored:count('Unscored'),meanAbsoluteMs:timed.length?timed.reduce((sum,r)=>sum+Math.abs(r.ms!),0)/timed.length:null};
}

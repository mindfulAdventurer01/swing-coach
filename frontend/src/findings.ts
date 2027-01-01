import {distance,midpoint,verticalAngle,type Frame,type Pose} from './coaching.js';
import {proposeCheckpoints} from './checkpoints.js';
import {auditPoseTimeline,metaFromResponse,phaseInput} from './poseEvidence.js';
import {practiceReview,practiceSwings} from './practiceSwings.js';
import {validateFrames} from './session.js';

export type Finding={kind:'keep'|'review'|'focus'|'note'|'observed';text:string};
export type Observations={frames:Frame[];width:number;height:number;timebase:string;rotation_metadata?:unknown;
 quality?:{multi_pose_frames?:number;identity_uncertain?:boolean};cached?:boolean;cache_error?:string};
export type Tile={label:string;value:string;detail:string};
export type SwingReview={points:Finding[];tiles:Tile[];reps?:ReturnType<typeof practiceReview>};
const note=(text:string,tiles:Tile[]=[]):SwingReview=>({points:[{kind:'note',text}],tiles});

// Compare the golfer with their own setup in the image. These provisional
// full-swing review cues are deliberately independent of club and handedness.
export function swingReview(data:Observations,aspect?:number,duration=45):SwingReview{
 const meta=metaFromResponse(data);
 if(!meta||!validateFrames(data.frames,duration))throw Error('The saved analysis is incomplete. Try importing the video again.');
 const ratio=aspect??meta.width/meta.height;
 const audit=auditPoseTimeline(data.frames,null,meta,ratio);
 if(audit.state==='geometry-conflict')return note('The video orientation changed during analysis. Export an upright copy and try again.');
 if(audit.state!=='presentation')return note('The video timing was unclear. Try the original recording at normal speed.');
 if(data.quality?.identity_uncertain||data.quality?.multi_pose_frames)
  return note('I couldn’t follow just one golfer. Try a clip with only you in view.');
 const frames=phaseInput(data.frames,audit);
 const {candidates}=proposeCheckpoints(frames,{},ratio,'Full swing');
 const sample=(phase:string)=>frames.find(f=>f.t===candidates.find(c=>c.phase===phase)?.t);
 const start=sample('Address'),top=sample('Top'),back=sample('Impact');
 const swings=practiceSwings(frames);
 if(swings.length>1||!start||!top||!back){
  if(!swings.length)return note('I couldn’t follow the hands up and back down. Keep at least one wrist, both shoulders and hips in view.');
  const reps=practiceReview(frames,swings,ratio);
  return {...reps[0],reps};
 }
 // Use video timestamps. The return is estimated from wrist height, not ball contact.
 const tiles:Tile[]=[
  {label:'Setup to top',value:(top.t-start.t).toFixed(2)+' s',detail:'Video time'},
  {label:'Top to return',value:(back.t-top.t).toFixed(2)+' s',detail:'Hands near setup height'}
 ];
 const torso=(p:Pose)=>{
  const shoulders=midpoint(p.left_shoulder,p.right_shoulder),hips=midpoint(p.left_hip,p.right_hip);
  if(!shoulders||!hips||distance(shoulders,hips,ratio)<.06)return null;
  return {length:distance(shoulders,hips,ratio),tilt:verticalAngle(shoulders,hips,ratio)};
 };
 const positives:Finding[]=[],reviews:Finding[]=[];
 // Use multiple nearby frames. A single noisy landmark cannot trigger a correction.
 function medianAt(t:number,read:(pose:Pose)=>number|undefined){
  const values=frames.filter(f=>Math.abs(f.t-t)<=.085).map(f=>read(f.pose))
   .filter((v):v is number=>v!==undefined&&Number.isFinite(v)).sort((a,b)=>a-b);
  return values.length>=3?values[Math.floor(values.length/2)]:undefined;
 }
 const length=medianAt(start.t,p=>torso(p)?.length);
 const initialTilt=medianAt(start.t,p=>torso(p)?.tilt);
 if(!length||initialTilt===undefined)return note('Pause briefly at setup with both shoulders and hips in view.',tiles);
 const x=medianAt(start.t,p=>p.nose?.x),y=medianAt(start.t,p=>p.nose?.y);
 const movement=x===undefined||y===undefined?undefined:medianAt(top.t,p=>
  p.nose?Math.hypot((x-p.nose.x)*ratio,y-p.nose.y)/length:undefined);
 const lean=medianAt(back.t,p=>torso(p)?.tilt);
 if(movement!==undefined)tiles.push({label:'Head shift',value:Math.round(movement*100)+'%',detail:'At top, % of setup torso length'});
 tiles.push(lean===undefined
  ?{label:'Torso tilt',value:Math.round(initialTilt)+'°',detail:'At setup, from vertical'}
  :{label:'Torso tilt',value:Math.round(initialTilt)+'° → '+Math.round(lean)+'°',detail:'Setup to hand return'});
 let focus='';
 if(lean!==undefined){
  const change=lean-initialTilt;
  if(Math.abs(change)<=10)positives.push({kind:'keep',text:'Your upper body returned close to its starting angle as your hands came back down.'});
  else if(Math.abs(change)>15){
   reviews.push({kind:'review',text:change<0?'You appeared more upright as your hands came back down than you did at setup.':'Your upper body appeared more tilted as your hands came back down than it was at setup.'});
   focus='Rehearse a slow downswing and compare your upper-body angle with your setup in the same camera view.';
  }
 }
 if(movement!==undefined){
  if(movement<=.15)positives.push({kind:'keep',text:'Your head stayed close to its starting position at the top of the backswing.'});
  else if(movement>.20){
   reviews.push({kind:'review',text:'Your head shifted noticeably between setup and the top of your backswing.'});
   focus ||= 'Try a shorter backswing and see whether your head moves less. Keep the camera still for the comparison.';
  }
 }
 const result=[...positives,...reviews];
 if(focus)result.push({kind:'focus',text:focus});
 if(!result.length)return note('Compare the measurements with another swing filmed from the same position.',tiles);
 return {points:result,tiles};
}

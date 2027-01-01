import type {Frame} from './coaching.js';
import {torso,medianAt,posture,hipFeedback} from './posture.js';
import {proposeCheckpoints} from './checkpoints.js';
import {auditPoseTimeline,metaFromResponse,phaseInput} from './poseEvidence.js';
import {practiceReview,practiceSwings} from './practiceSwings.js';
import {validateFrames} from './session.js';

export type Finding={label?:'Posture'|'Hips';kind:'keep'|'review'|'focus'|'note'|'observed';text:string};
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
 const length=medianAt(frames,start.t,p=>torso(p,ratio)?.length);
 const initialTilt=medianAt(frames,start.t,p=>torso(p,ratio)?.tilt);
 if(!length||initialTilt===undefined)return {points:[posture(undefined,undefined),hipFeedback(frames,ratio,start.t,back.t,tiles)],tiles};
 const x=medianAt(frames,start.t,p=>p.nose?.x),y=medianAt(frames,start.t,p=>p.nose?.y);
 const movement=x===undefined||y===undefined?undefined:medianAt(frames,top.t,p=>
  p.nose?Math.hypot((x-p.nose.x)*ratio,y-p.nose.y)/length:undefined);
 const lean=medianAt(frames,back.t,p=>torso(p,ratio)?.tilt);
 if(movement!==undefined)tiles.push({label:'Head shift',value:Math.round(movement*100)+'%',detail:'At top, % of setup torso length'});
 tiles.push(lean===undefined
  ?{label:'Torso tilt',value:Math.round(initialTilt)+'°',detail:'At setup, from vertical'}
  :{label:'Torso tilt',value:Math.round(initialTilt)+'° → '+Math.round(lean)+'°',detail:'Setup to hand return'});
 const comparison=posture(initialTilt,lean);
 const result:Finding[]=[comparison,hipFeedback(frames,ratio,start.t,back.t,tiles)];
 let focus=comparison.kind==='review'?'Rehearse a slow downswing and compare your upper-body angle with your setup in the same camera view.':'';
 if(movement!==undefined){
  if(movement<=.15)result.push({kind:'keep',text:'Your head stayed close to its starting position at the top of the backswing.'});
  else if(movement>.20){
   result.push({kind:'review',text:'Your head shifted noticeably between setup and the top of your backswing.'});
   focus ||= 'Try a shorter backswing and see whether your head moves less. Keep the camera still for the comparison.';
  }
 }
 if(focus)result.push({kind:'focus',text:focus});
 return {points:result,tiles};
}

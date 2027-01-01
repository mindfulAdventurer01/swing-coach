import {distance,midpoint,verticalAngle,type Frame,type Pose} from './coaching.js';
import type {Finding,Tile} from './findings.js';

// The caller has already removed low-confidence and out-of-frame landmarks.
export function torso(p:Pose,aspect:number){
 const shoulders=midpoint(p.left_shoulder,p.right_shoulder),hips=midpoint(p.left_hip,p.right_hip);
 if(!shoulders||!hips||hips.y<=shoulders.y)return;
 const length=distance(shoulders,hips,aspect);
 if(length<.06)return;
 return {length,tilt:verticalAngle(shoulders,hips,aspect)};
}

export function medianAt(frames:Frame[],t:number,read:(pose:Pose)=>number|undefined){
 const values=frames.filter(f=>Math.abs(f.t-t)<=.085).map(f=>read(f.pose))
  .filter((v):v is number=>v!==undefined&&Number.isFinite(v)).sort((a,b)=>a-b);
 return values.length>=3?values[Math.floor(values.length/2)]:undefined;
}

export function posture(before:number|undefined,after:number|undefined,practice=false):Finding{
 const label='Posture';
 if(before===undefined||after===undefined){
  return {label,kind:'observed',text:'I couldn’t compare your torso angle. Keep both shoulders and hips visible as your hands rise and return.'};
 }
 const delta=after-before;
 const from=practice?'as your hands rose past hip height':'at setup';
 const numbers=Math.round(before)+'° '+from+' and '+Math.round(after)+'° on return.';
 const close=Math.abs(delta)<=10;
 const degrees=Math.abs(Math.round(after)-Math.round(before));
 const description=close?'Your torso returned to a similar angle':delta<0?
  'You came back '+degrees+'° more upright':'Your torso tilted '+degrees+'° farther from vertical';
 // Flag visible changes only. A rehearsal has no confirmed address.
 const kind=close?'keep':Math.abs(delta)>15?'review':'observed';
 return {label,kind,text:description+'. Tilt from vertical was '+numbers};
}

// Compare the same two instants as the posture cue. Screen-space travel
// can prompt a replay but cannot establish axial rotation or weight transfer.
export function hipFeedback(frames:Frame[],aspect:number,start:number,end:number,tiles:Tile[]):Finding{
 const label='Hips';
 const length=medianAt(frames,start,p=>torso(p,aspect)?.length);
 const center=(p:Pose)=>midpoint(p.left_hip,p.right_hip);
 const x=medianAt(frames,start,p=>center(p)?.x);
 const y=medianAt(frames,start,p=>center(p)?.y);
 const shift=!length||x===undefined||y===undefined?undefined:medianAt(frames,end,p=>{
  const hip=center(p);
  return hip?Math.hypot((hip.x-x)*aspect,hip.y-y)/length:undefined;
 });
 if(shift===undefined)return {label,kind:'observed',text:'I couldn’t compare hip position. Keep both hips in view through the return.'};
 const pct=Math.round(shift*100);
 tiles.push({label:'Hip shift',value:pct+'%',detail:'At return, % of starting torso length'});
 if(pct<=15)return {label,kind:'keep',text:'Your hips returned close to their starting position, with a shift of '+pct+'% of your torso length.'};
 if(pct>20)return {label,kind:'review',text:'Your hip center was farther from its starting position on return. The shift measured '+pct+'% of your torso length.'};
 return {label,kind:'observed',text:'Your hip center shifted by '+pct+'% of your torso length on return. Compare with another swing from this angle.'};
}

// Give one specific rehearsal, even if several changes crossed the review bands.
export function practiceCue(points:Finding[]):string|undefined{
 const priority=points.find(p=>p.kind==='review');
 switch(priority?.label){
  case 'Posture':return 'Make a slow rehearsal. Pause with your hands near hip height on the way up and down. Compare your chest angle at both stops.';
  case 'Hips':return 'Film a half swing with a fixed camera. Compare your belt line at the two hand passes while allowing your hips to turn.';
  case 'Head':return 'Try a shorter backswing. Check whether your head finishes closer to its starting position at the top.';
 }
}

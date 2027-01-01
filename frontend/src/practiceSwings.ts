import {medianAt,posture,torso,hipFeedback,practiceCue} from './posture.js';
import {midpoint,type Frame} from './coaching.js';
import type {Finding} from './findings.js';

// Only pass confidence-filtered frames. A high hand interval bracketed by low
// hands is useful for locating a rehearsal, even without a stationary address.
export type PracticeSwing={rise:number;high:number;lastHigh:number;returnTime:number};
type Sample={t:number;level:number};

export function practiceSwings(frames:Frame[]):PracticeSwing[]{
 const swings:PracticeSwing[]=[];
 let low:Sample[]=[],high:Sample[]=[],returning:Sample[]=[];
 let last=-Infinity;
 const reset=()=>{low=[];high=[];returning=[]};
 for(const {t,pose:p} of frames){
  const shoulders=midpoint(p.left_shoulder,p.right_shoulder);
  const hips=midpoint(p.left_hip,p.right_hip);
  const hand=midpoint(p.left_wrist,p.right_wrist)??p.right_wrist??p.left_wrist;
  if(!shoulders||!hips||!hand||hips.y-shoulders.y<.06)continue;
  const level=(hand.y-shoulders.y)/(hips.y-shoulders.y);
  const sample={t,level};
  if(t-last>.18)reset();
  last=t;
  if(level>=.75){
   if(high.length){
    returning.push(sample);
    if(returning.length<2)continue;
    const rise=low.at(-1)!.t,first=high[0].t,end=high.at(-1)!.t,back=returning[0].t;
    if(high.length>=3&&end-first>=.06&&first-rise>=.08&&back-end>=.05&&
       back-end<=.8&&back-rise<=3&&high.some(s=>s.level<=0)){
     swings.push({rise,high:first,lastHigh:end,returnTime:back});
    }
    low=returning;high=[];returning=[];
   }else low=[...low.slice(-1),sample];
  }else if(level<=.10&&low.length>=2){
   if(!high.length&&t-low.at(-1)!.t>.9){reset();continue}
   if(high.length&&t-high.at(-1)!.t>.18){reset();continue}
   high.push(sample);returning=[];
  }
 }
 return swings;
}

// Compare observed positions only. These timestamps do not establish address,
// the instant of transition, contact or the end of a full swing.
export function practiceReview(frames:Frame[],swings:PracticeSwing[],aspect:number){
 const durations=swings.map(s=>s.lastHigh-s.high);
 const sorted=[...durations].sort((a,b)=>a-b);
 const typical=(sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2;
 return swings.map((s,i)=>{
  const tiles=[
   {label:'Hands high',value:durations[i].toFixed(2)+' s',detail:'Near or above shoulders'},
   {label:'Hand motion',value:(s.returnTime-s.rise).toFixed(2)+' s',detail:'Near hip height and back'}
  ];
  const angles:number[]=[];
  for(const {t,pose:p} of frames){
   if(t<s.high||t>s.lastHigh)continue;
   const angle=torso(p,aspect)?.tilt;
   if(angle!==undefined)angles.push(angle);
  }
  if(angles.length>=3){
   angles.sort((a,b)=>a-b);
   tiles.push({label:'Torso tilt',value:Math.round(angles[Math.floor(angles.length/2)])+'°',detail:'From vertical, hands high'});
  }
  const longest=durations.indexOf(sorted.at(-1)!);
  const contrast=swings.length>=3&&durations[longest]-typical>.25;
  const tiltAt=(t:number)=>medianAt(frames,t,p=>torso(p,aspect)?.tilt);
  const points:Finding[]=[posture(tiltAt(s.rise),tiltAt(s.returnTime),true),hipFeedback(frames,aspect,s.rise,s.returnTime,tiles)];
  const cue=practiceCue(points);
  if(cue){
   points.push({kind:'focus',text:cue});
  }else if(contrast){
   const ref=i===longest?durations.findIndex(d=>d<=typical):i;
   points.push({kind:'focus',text:'Your hands stayed high for '+durations[longest].toFixed(2)+' s on swing '+(longest+1)+
    ' versus '+durations[ref].toFixed(2)+' s on swing '+(ref+1)+'. If you wanted the same rhythm, repeat the shorter pause.'});
  }else if(swings.length>1){
   points.push({kind:'focus',text:'Repeat the same swing length twice and compare how long your hands stay high.'});
  }
  return {points,tiles,seek:Math.max(0,s.rise-.45)};
 });
}

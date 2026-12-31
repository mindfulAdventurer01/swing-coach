import type {Frame,Marks,Phase,Point,Pose} from './coaching.js';

export const positions=['P1','P2','P3','P4','P5','P6','P7','P8','P9','P10'] as const;
export type Position=typeof positions[number];
export type DetailPosition='P2'|'P3'|'P5'|'P6'|'P8'|'P9';
export type DetailMarks=Partial<Record<DetailPosition,number>>;
export const detailPositions=['P2','P3','P5','P6','P8','P9'] as const;
export const positionName:Record<Position,string>={P1:'Address',P2:'Shaft parallel — backswing',P3:'Lead arm parallel — backswing',P4:'Top',P5:'Lead arm parallel — downswing',P6:'Shaft parallel — downswing',P7:'Impact',P8:'Shaft parallel — follow-through',P9:'Lead arm parallel — follow-through',P10:'Finish'};
export const corePosition:Record<keyof Marks,Position>={Address:'P1',Top:'P4',Impact:'P7',Finish:'P10'};
export function positionPhase(p:Position):Phase{
 if(p==='P1')return 'Address';if(p==='P4')return 'Top';if(p==='P7')return 'Impact';if(p==='P10')return 'Finish';if(p==='P2'||p==='P3')return 'Backswing';if(p==='P5'||p==='P6')return 'Downswing';return 'Follow-through';
}
export type PositionTarget={headMax?:number|null;torsoMax?:number|null;hipMax?:number|null;shaftTarget?:number|null;shaftTolerance?:number|null;elbowTarget?:number|null;elbowTolerance?:number|null;armTarget?:number|null;armTolerance?:number|null;hingeTarget?:number|null;hingeTolerance?:number|null;postureTarget?:number|null;postureTolerance?:number|null;stanceTarget?:number|null;stanceTolerance?:number|null};
export type PositionTargets=Partial<Record<Position,PositionTarget>>;
export function allMarks(core:Marks,details:DetailMarks):Partial<Record<Position,number>>{
 return {...details,P1:core.Address,P4:core.Top,P7:core.Impact,P10:core.Finish};
}
export function validPositionMarks(core:Marks,details:DetailMarks,duration=Infinity){
 let last=-1;
 for(const p of positions){const t=allMarks(core,details)[p];if(t===undefined)continue;if(!Number.isFinite(t)||t<0||t>duration||t<=last)return false;last=t;}
 return true;
}
export function canSetPosition(core:Marks,details:DetailMarks,p:Position,t:number){
 if(!Number.isFinite(t)||t<0)return false;
 const m=allMarks(core,details),index=positions.indexOf(p);
 return positions.every((key,i)=>i===index||m[key]===undefined||(i<index?m[key]!<t:m[key]!>t));
}
export function positionAt(t:number,core:Marks,details:DetailMarks,maxGap=.06):Position|undefined{
 if(!validPositionMarks(core,details))return;
 const m=allMarks(core,details);
 return positions.filter(p=>m[p]!==undefined&&Math.abs(m[p]!-t)<=maxGap).sort((a,b)=>Math.abs(m[a]!-t)-Math.abs(m[b]!-t))[0];
}
export type PositionCandidate={position:DetailPosition;t:number;offsetDegrees:number;spanMs:number;minScore:number;evidence:string};
const reliable=(p:Point|undefined):p is Point=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&Number.isFinite(p.confidence)&&p.confidence>=.65&&p.confidence<=1;
const shaftPositions=new Set<DetailPosition>(['P2','P6','P8']);
const group:(p:DetailPosition)=>[Position,Position]=p=>p==='P2'||p==='P3'?['P1','P4']:p==='P5'||p==='P6'?['P4','P7']:['P7','P10'];
function signedVertical(pose:Pose,shaft:boolean,handed:string,aspect:number){
 const lead=handed==='Left'?'right':'left';
 const a=shaft?pose.grip:pose[lead==='left'?'left_shoulder':'right_shoulder'],b=shaft?pose.clubhead:pose[lead==='left'?'left_wrist':'right_wrist'];
 if(!reliable(a)||!reliable(b))return null;
 const x=(b.x-a.x)*aspect,y=b.y-a.y,L=Math.hypot(x,y);
 return L>=.035?{y:y/L,side:Math.sign(x),score:Math.min(a.confidence,b.confidence)}:null;
}
type Skipped={position:DetailPosition;reason:string};
export function inspectIntermediate(frames:Frame[],core:Marks,details:DetailMarks,aspect:number,handed:string,shot:string){
 const m=allMarks(core,details),out:PositionCandidate[]=[],skipped:Skipped[]=[];
 if(!['Full swing','Three-quarter swing','Half swing'].includes(shot)||!validPositionMarks(core,details)||!Number.isFinite(aspect)||aspect<=0)return {items:out,skipped};
 const ordered=frames.filter(f=>Number.isFinite(f.t)).sort((x,y)=>x.t-y.t);
 for(const position of detailPositions){
  if(m[position]!==undefined)continue;
  const [lo,hi]=group(position),a=m[lo],b=m[hi];
  if(a===undefined||b===undefined)continue;
  const shaft=shaftPositions.has(position),line=shaft?'shaft':'lead arm';
  const skip=(reason:string)=>skipped.push({position,reason});
  const samples=ordered.filter(f=>f.t>a&&f.t<b&&canSetPosition(core,details,position,f.t)).map(f=>({t:f.t,v:signedVertical(f.pose,shaft,handed,aspect)}));
  if(b-a<.09||samples.filter(s=>s.v).length<3){skip('Need at least three clear '+line+' observations between '+lo+' and '+hi+'.');continue;}
  if(samples.some((s,i)=>i&&s.t-samples[i-1].t<.0005)){skip('Overlapping sample times. Check the clip timing.');continue;}
  // Require observations on both sides beyond a small horizontal noise band.
  // Keep invalid samples in the series so a dropout breaks the crossing.
  let prev=-1,count=0,broken=false;
  let pick:PositionCandidate|undefined;
  for(let i=0;i<samples.length;i++){
   const {t,v}=samples[i];
   if(!v||i>0&&t-samples[i-1].t>.100001){prev=-1;broken=true;}
   if(!v||Math.abs(v.y)<.035)continue;
   const start=prev;prev=i;
   if(start<0||samples[start].v!.y*v.y>=0)continue;
   count++;
   let left=start,right=i;
   // Two points alone can reflect a single bad detection. Require local support.
   if(right===left+1){
    const supports=(j:number,k:number)=>{
     const s=samples[j],u=samples[k];
     return s?.v&&s.v.side===v.side&&Math.abs(s.t-u.t)<=.100001&&s.v.y*u.v!.y>0&&Math.abs(s.v.y)>=Math.abs(u.v!.y)-.01;
    };
    if(supports(left-1,left))left--;
    else if(supports(right+1,right))right++;
    else continue;
   }
   const window=samples.slice(left,right+1),span=window[window.length-1].t-window[0].t;
   if(span>.200001||!v.side||window.some(s=>s.v!.side!==v.side))continue;
   const near=samples.slice(start,i+1).reduce((x,y)=>Math.abs(y.v!.y)<Math.abs(x.v!.y)?y:x);
   if(Math.abs(near.v!.y)>.21)continue;
   const offsetDegrees=Number((Math.asin(Math.abs(near.v!.y))*180/Math.PI).toFixed(1));
   const spanMs=Math.round(span*1000),minScore=Math.min(...window.map(s=>s.v!.score));
   pick={position,t:near.t,offsetDegrees,spanMs,minScore,evidence:'Projected '+line+' · '+offsetDegrees+'° from horizontal · '+window.length+' observations over '+spanMs+' ms · lowest point score '+minScore.toFixed(2)+'. Verify visually.'};
  }
  if(count===1&&pick)out.push(pick);
  else skip(count>1?'Multiple '+line+' crossings. Choose the frame manually.':broken?'Interrupted '+line+' tracking. Check the landmarks or mark manually.':'No clear '+line+' crossing. Skip if the shot never reaches this position.');
 }
 const items=out.filter((p,i)=>out.every((q,j)=>i===j||(i<j?p.t<q.t:p.t>q.t)));
 for(const p of out)if(!items.includes(p))skipped.push({position:p.position,reason:'Conflicting checkpoint order. Review manually.'});
 return {items,skipped};
}
export function proposeIntermediate(...args:Parameters<typeof inspectIntermediate>){return inspectIntermediate(...args).items;}

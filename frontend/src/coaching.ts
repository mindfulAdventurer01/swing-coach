import {measurementUnit,type Measurement} from './measurement.js';
import type {ReferencePin} from './scenarioCatalog.js';
import type {Position,PositionTargets} from './positions.js';
/** All coordinates are normalized screen coordinates, not world-space positions. */
export type Point={x:number;y:number;confidence:number};
export const jointNames=['nose','left_shoulder','right_shoulder','left_hip','right_hip','left_elbow','right_elbow','left_wrist','right_wrist','left_knee','right_knee','left_ankle','right_ankle','grip','clubhead'] as const;
export type Joint=typeof jointNames[number];
export type Pose=Partial<Record<Joint,Point>>;
export type Frame={t:number;pose:Pose};
export type Phase='Unmarked'|'Address'|'Backswing'|'Top'|'Downswing'|'Impact'|'Follow-through'|'Finish';
export type Marks=Partial<Record<'Address'|'Top'|'Impact'|'Finish',number>>;
export type View='Face-on'|'Down the line';
export type Profile={club:string;shot:string;view:View;handed:string;enabled:boolean;gradeScope?:'checkpoint-only';referencePin?:ReferencePin;headMax:number;torsoMax:number;shaftTarget:number|null;shaftTolerance:number;hipMax?:number|null;topElbowTarget?:number|null;impactElbowTarget?:number|null;elbowTolerance?:number;topHeadMax?:number|null;impactHeadMax?:number|null;topTorsoMax?:number|null;impactTorsoMax?:number|null;topHipMax?:number|null;impactHipMax?:number|null;positionTargets?:PositionTargets};
export type State='good'|'warn'|'bad'|'unknown'|'info';
export type Feedback={bandOffset?:number;measurement?:Measurement;id:string;name:string;state:State;value:string;target:string;reason:string;action:string;confidence:number|null};
export const defaultProfile=(club='7-iron',shot='Full swing',view:View='Down the line',handed='Right'):Profile=>({
 club,shot,view,handed,enabled:false,headMax:shot==='Full swing'?0.20:0.15,torsoMax:shot==='Full swing'?15:10,shaftTarget:null,shaftTolerance:10,hipMax:null,topElbowTarget:null,impactElbowTarget:null,elbowTolerance:12
});
export const distance=(a:Point,b:Point,aspect:number)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
export function midpoint(a?:Point,b?:Point):Point|undefined{return a&&b&&[a.x,a.y,a.confidence,b.x,b.y,b.confidence].every(n=>Number.isFinite(n)&&n>=0&&n<=1)?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,confidence:Math.min(a.confidence,b.confidence)}:undefined}
export function verticalAngle(a:Point,b:Point,aspect:number){return Math.atan2(Math.abs((a.x-b.x)*aspect),Math.abs(a.y-b.y))*180/Math.PI}
export function jointAngle(a:Point,b:Point,c:Point,aspect:number){
 const x=(a.x-b.x)*aspect,y=a.y-b.y,u=(c.x-b.x)*aspect,v=c.y-b.y;
 const mag=Math.hypot(x,y)*Math.hypot(u,v);
 return mag>1e-9?Math.acos(Math.max(-1,Math.min(1,(x*u+y*v)/mag)))*180/Math.PI:null;
}
export function nearest(frames:Frame[],t:number,maxGap=.09):Frame|undefined{
 let lo=0,hi=frames.length;
 while(lo<hi){let m=(lo+hi)>>1;if(frames[m].t<t)lo=m+1;else hi=m}
 const a=frames[lo],b=frames[lo-1];
 const best=!a?b:!b?a:Math.abs(a.t-t)<Math.abs(b.t-t)?a:b;
 return best&&Math.abs(best.t-t)<=maxGap?best:undefined;
}
export function phaseAt(t:number,m:Marks,tolerance=.06):Phase{
 if(m.Address===undefined||m.Top===undefined||m.Impact===undefined||!(m.Address<m.Top&&m.Top<m.Impact)|| (m.Finish!==undefined&&m.Finish<=m.Impact))return 'Unmarked';
 if(t<m.Address-tolerance)return 'Unmarked';
 if(Math.abs(t-m.Address)<=tolerance)return 'Address';
 if(Math.abs(t-m.Top)<=tolerance)return 'Top';
 if(Math.abs(t-m.Impact)<=tolerance)return 'Impact';
 if(m.Finish!==undefined&&t>=m.Finish-tolerance)return 'Finish';
 return t<m.Top?'Backswing':t<m.Impact?'Downswing':'Follow-through';
}
const confident=(p:Point|undefined):p is Point=>p!==undefined&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&Number.isFinite(p.confidence)&&p.confidence>=.65&&p.confidence<=1;
const pct=(n:number)=>Math.round(n*100)+'%';
const deg=(n:number)=>n.toFixed(1)+'°';
function metric(id:string,name:string,n:number|null,limit:number,formatted:string,target:string,conf:number|null,active:boolean,reason:string,action:string):Feedback{
 return {id,name,state:n===null?'unknown':!active?'info':n<=limit?'good':n<=limit*1.25?'warn':'bad',value:n===null?'—':formatted,target:active?target:'Not enabled',confidence:conf,reason:n===null?'Not enough reliable landmarks for this measurement.':!active?'Measured only; no active validated or user-selected target.':n<=limit?'Within your selected practice target.':reason,action:n===null?'Check camera framing or place the landmarks manually.':!active?'Review and enable a practice target if useful.':n<=limit?'Keep this movement consistent.':action};
}
export function bandDistance(value:number,center:number|null,limit:number,percentage:boolean){
 const offset=value-(center??0);
 const excess=(Math.abs(offset)-limit)*(percentage?100:1);
 if(!Number.isFinite(excess)||excess<=0)return '';
 const amount=excess<.005?'Less than 0.005':String(Number(excess.toFixed(2)));
 return amount+(percentage?' percentage points':'°')+(offset<0?' below the lower limit.':' above the upper limit.');
}
export function evaluate(pose:Pose,base:Pose,phase:Phase,profile:Profile,aspect:number,position?:Position):Feedback[]{
 const s=midpoint(pose.left_shoulder,pose.right_shoulder),h=midpoint(pose.left_hip,pose.right_hip);
 const bs=midpoint(base.left_shoulder,base.right_shoulder),bh=midpoint(base.left_hip,base.right_hip);
 const torso=confident(bs)&&confident(bh)?distance(bs,bh,aspect):0;
 const localOnly=profile.gradeScope==='checkpoint-only';
 const geometryMatches=!profile.referencePin||Math.abs(profile.referencePin.aspect-aspect)<.02;
 const active=profile.enabled&&geometryMatches&&!localOnly&&['Backswing','Top','Downswing','Impact'].includes(phase);
 const exact=position?profile.positionTargets?.[position]:undefined;
 const hasTarget=(target:number|null|undefined)=>profile.enabled&&geometryMatches&&target!=null;
 const heads=confident(pose.nose)&&confident(base.nose)&&torso>.035&&confident(bs)&&confident(bh);
 const head=heads?distance(pose.nose!,base.nose!,aspect)/torso:null;
 const lean=confident(s)&&confident(h)&&confident(bs)&&confident(bh)&&torso>.035&&distance(s,h,aspect)>.035?Math.abs(verticalAngle(s,h,aspect)-verticalAngle(bs,bh,aspect)):null;
 const shaft=confident(pose.grip)&&confident(pose.clubhead)&&distance(pose.grip,pose.clubhead,aspect)>.02?verticalAngle(pose.grip,pose.clubhead,aspect):null;
 const hip=confident(h)&&confident(bh)&&torso>.035?distance(h,bh,aspect)/torso:null;
 const lead=profile.handed==='Left'?'right':'left';
 const shoulder=pose[lead+'_shoulder' as Joint],elbow=pose[lead+'_elbow' as Joint],wrist=pose[lead+'_wrist' as Joint];
 const elbowAngle=confident(shoulder)&&confident(elbow)&&confident(wrist)?jointAngle(shoulder,elbow,wrist,aspect):null;
 const elbowTarget=exact?.elbowTarget??(localOnly?null:phase==='Top'?profile.topElbowTarget:phase==='Impact'?profile.impactElbowTarget:null)??null;
 const lt=exact?.elbowTolerance??profile.elbowTolerance??12;
 const shaftTarget=exact?.shaftTarget??(!localOnly&&phase==='Impact'?profile.shaftTarget:null)??null;
 const shaftTolerance=exact?.shaftTolerance??profile.shaftTolerance;
 const arm=confident(shoulder)&&confident(wrist)&&distance(shoulder,wrist,aspect)>.035?90-verticalAngle(shoulder,wrist,aspect):null;
 const armTarget=exact?.armTarget??null,armTol=exact?.armTolerance??10;
 const grip=pose.grip,clubhead=pose.clubhead;
 const hinge=confident(elbow)&&confident(wrist)&&confident(grip)&&confident(clubhead)&&distance(elbow,wrist,aspect)>.025&&distance(grip,clubhead,aspect)>.035?jointAngle(elbow,wrist,{x:wrist.x+clubhead.x-grip.x,y:wrist.y+clubhead.y-grip.y,confidence:Math.min(grip.confidence,clubhead.confidence)},aspect):null;
 const hingeTarget=exact?.hingeTarget??null,hingeTol=exact?.hingeTolerance??12;
 const sl=pose.left_shoulder,sr=pose.right_shoulder;
 const shoulderTilt=confident(sl)&&confident(sr)&&distance(sl,sr,aspect)>.035?90-verticalAngle(sl,sr,aspect):null;
 const posture=confident(s)&&confident(h)&&distance(s,h,aspect)>.035?verticalAngle(s,h,aspect):null;
 const postureTarget=exact?.postureTarget??null,postureTol=exact?.postureTolerance??10;
 const la=pose.left_ankle,ra=pose.right_ankle;
 const stance=phase==='Address'&&profile.view==='Face-on'&&confident(la)&&confident(ra)&&torso>.035?Math.abs((la.x-ra.x)*aspect)/torso:null;
 const stanceTarget=position==='P1'&&profile.view==='Face-on'?(exact?.stanceTarget??null):null,stanceTol=exact?.stanceTolerance??.15;
 const displacementGrade=phase!=='Address';
 const headLimit=exact?.headMax??(phase==='Top'?profile.topHeadMax:phase==='Impact'?profile.impactHeadMax:null)??profile.headMax;
 const torsoLimit=exact?.torsoMax??(phase==='Top'?profile.topTorsoMax:phase==='Impact'?profile.impactTorsoMax:null)??profile.torsoMax;
 const hipLimit=exact?.hipMax??(phase==='Top'?profile.topHipMax:phase==='Impact'?profile.impactHipMax:null)??profile.hipMax??null;
 const rows:Feedback[]=[
 metric('head','Projected head movement',head,headLimit,head===null?'':pct(head), '≤ '+pct(headLimit)+' of address torso length',heads?Math.min(pose.nose!.confidence,base.nose!.confidence,bs!.confidence,bh!.confidence):null,displacementGrade&&(active||hasTarget(exact?.headMax)),'The tracked nose moved beyond your selected screen-space target. Rotation can also move the nose.','Try slow half-swings and compare a stable camera view. Do not force your head still.'),
 metric('torso','Projected torso inclination',lean,torsoLimit,lean===null?'':deg(lean),'≤ '+deg(torsoLimit)+' change from address',lean===null?null:Math.min(s!.confidence,h!.confidence,bs!.confidence,bh!.confidence),displacementGrade&&(active||hasTarget(exact?.torsoMax)),'The visible shoulder-to-hip axis changed more than your selected limit; this is not true 3D spine tilt.','Rehearse a slow swing and review posture from the same camera angle. Avoid forcing a fixed spine angle.'),
 metric('shaft','Projected shaft angle',shaft===null?null:shaftTarget===null?0:Math.abs(shaft-shaftTarget),shaftTolerance,shaft===null?'':deg(shaft),shaftTarget===null?'No target':deg(shaftTarget)+' ± '+deg(shaftTolerance),shaft===null?null:Math.min(pose.grip!.confidence,pose.clubhead!.confidence),hasTarget(shaftTarget),'The drawn shaft differs from your selected checkpoint angle; direction and ball flight are not inferred.','Pause at this checkpoint and rehearse to it at half speed with a coach-approved reference.'),
 metric('hipdrift','Projected hip center movement',hip,hipLimit??.2,hip===null?'':pct(hip),hipLimit==null?'No target':'≤ '+pct(hipLimit)+' of address torso length',hip===null?null:Math.min(h!.confidence,bh!.confidence,bs!.confidence),displacementGrade&&hipLimit!=null&&(active||hasTarget(exact?.hipMax)),'Your visible hip center moved beyond your selected screen-space practice target. The image cannot determine pressure transfer.','Compare the same frame with your approved reference. Rehearse at half speed; allow natural weight transfer.'),
 metric('elbow','Projected lead elbow angle',elbowAngle===null?null:elbowTarget===null?0:Math.abs(elbowAngle-elbowTarget),lt,elbowAngle===null?'':deg(elbowAngle),elbowTarget===null?'No target':deg(elbowTarget)+' ± '+deg(lt),elbowAngle===null?null:Math.min(shoulder!.confidence,elbow!.confidence,wrist!.confidence),hasTarget(elbowTarget),'The projected lead elbow angle differs from your selected checkpoint target; perspective can alter the number.','Pause at this checkpoint and compare to your reference. Rehearse a comfortable slow half-swing without forcing the arm straight.'),
 metric('posture','Projected torso angle from vertical',posture===null?null:postureTarget===null?0:Math.abs(posture-postureTarget),postureTol,posture===null?'':deg(posture),postureTarget===null?'No target':deg(postureTarget)+' ± '+deg(postureTol),posture===null?null:Math.min(s!.confidence,h!.confidence),hasTarget(postureTarget),'The visible torso axis differs from your selected checkpoint target; it is not calibrated spine flexion.','Compare the setup from the same camera view; rehearse a comfortable posture without forcing a fixed bend.'),
 metric('stance','Projected stance width (face-on address)',stance===null?null:stanceTarget===null?0:Math.abs(stance-stanceTarget),stanceTol,stance===null?'':pct(stance),stanceTarget===null?'No target':pct(stanceTarget)+' ± '+pct(stanceTol)+' of torso length',stance===null?null:Math.min(la!.confidence,ra!.confidence,bs!.confidence,bh!.confidence),hasTarget(stanceTarget),'The ankle spacing projected into the image differs from your selected setup width. Camera position and body proportions affect it.','Review stance width on face-on footage of the same club and shot; select a comfortable setup rather than forcing a numerical width.'),
 metric('arm','Projected lead arm angle',arm===null?null:armTarget===null?0:Math.abs(arm-armTarget),armTol,arm===null?'':deg(arm),armTarget===null?'No target':deg(armTarget)+' ± '+deg(armTol),arm===null?null:Math.min(shoulder!.confidence,wrist!.confidence),hasTarget(armTarget),'The screen-space lead-arm angle differs from your selected checkpoint target. Perspective and foreshortening affect the number.','Rehearse slowly to the selected checkpoint and compare the arm line with your reference.'),
 metric('hinge','Projected forearm–shaft angle',hinge===null?null:hingeTarget===null?0:Math.abs(hinge-hingeTarget),hingeTol,hinge===null?'':deg(hinge),hingeTarget===null?'No target':deg(hingeTarget)+' ± '+deg(hingeTol),hinge===null?null:Math.min(elbow!.confidence,wrist!.confidence,grip!.confidence,clubhead!.confidence),hasTarget(hingeTarget),'The projected forearm-to-shaft angle differs from your selected checkpoint target. This is not an anatomical wrist-hinge angle.','Use a slow checkpoint rehearsal with the club, then compare your hand and shaft relationship with a coach-approved reference.'),
 {id:'shouldertilt',name:'Projected shoulder line tilt',state:shoulderTilt===null?'unknown':'info',value:shoulderTilt===null?'—':deg(shoulderTilt),target:'Visual diagnostic only',confidence:shoulderTilt===null?null:Math.min(sl!.confidence,sr!.confidence),reason:shoulderTilt===null?'Shoulder landmarks are missing or too close together.':'Visible shoulder line angle from horizontal; not axial shoulder turn.',action:'Compare only with footage from the same view.'},
 ...['Hip','Shoulder'].map((name):Feedback=>({id:name.toLowerCase(),name:name+' turn (3D)',state:'unknown',value:'—',target:'Not available',confidence:null,reason:'A single uncalibrated camera cannot verify true axial rotation.',action:'Review the visual landmark line; quantitative rotation is a future calibrated feature.'}))
 ];
 // Keep the observed geometric quantity, before formatting or taking target error.
 const raw:Record<string,number|null>={head,torso:lean,shaft,hipdrift:hip,elbow:elbowAngle,posture,stance,arm,hinge,shouldertilt:shoulderTilt};
 const bands:Record<string,[number|null,number]>={head:[null,headLimit],torso:[null,torsoLimit],hipdrift:[null,hipLimit??0],shaft:[shaftTarget,shaftTolerance],arm:[armTarget,armTol],hinge:[hingeTarget,hingeTol],elbow:[elbowTarget,lt],posture:[postureTarget,postureTol],stance:[stanceTarget,stanceTol]};
 for(const row of rows){
  const value=raw[row.id],unit=measurementUnit(row.id);
  if(value!=null&&bands[row.id]&&['good','warn','bad'].includes(row.state)){
   const [target,tolerance]=bands[row.id],diff=value-(target??0);
   row.bandOffset=Math.sign(diff)*Math.max(0,Math.abs(diff)-tolerance)*(unit==='percent_address_torso'?100:1);
  }
  if(value!=null&&bands[row.id]&&(row.state==='bad'||row.state==='warn')){
   const [center,limit]=bands[row.id];
   const detail=bandDistance(value,center,limit,unit==='percent_address_torso');
   if(detail)row.reason=detail+' '+row.reason;
  }
  if(value!=null&&unit&&Number.isFinite(value))row.measurement={unit,value:unit==='degrees'?value:value*100};
 }
 return rows;
}
export function suggestTop(frames:Frame[],m:Marks):number|undefined{
 if(m.Address===undefined||m.Impact===undefined||m.Impact<=m.Address)return;
 const candidates=frames.filter(f=>f.t>m.Address!+.1&&f.t<m.Impact!-.1).map(f=>({t:f.t,p:midpoint(f.pose.left_wrist,f.pose.right_wrist)})).filter(f=>confident(f.p));
 return candidates.length>=3?candidates.reduce((a,b)=>a.p!.y<b.p!.y?a:b).t:undefined;
}

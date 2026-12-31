import type {Marks,Pose,Joint} from './coaching.js';
import {jointNames} from './coaching.js';
import type {DetailMarks,Position} from './positions.js';
import {allMarks,positions,positionName,validPositionMarks} from './positions.js';
import type {AnnotationClock,VideoIndex} from './videoTime.js';
import {isVideoIndex,indexMatchesDuration,poseGeometryCompatible} from './videoTime.js';
import {matchIndexedTime,reliablePoint} from './poseEvidence.js';
import type {Drawing} from './annotations.js';
import {displayLine} from './annotations.js';
import type {Rect} from './videoGeometry.js';
export type CheckpointRow={position:Position;label:string;primary:number;reference?:number};
export function checkpointPlan(m:Marks,d:DetailMarks,duration:number,other?:{marks:Marks;details:DetailMarks;duration:number}):CheckpointRow[]{
 if(!Number.isFinite(duration)||duration<=0||!validPositionMarks(m,d,duration)||other&&(!Number.isFinite(other.duration)||other.duration<=0||!validPositionMarks(other.marks,other.details,other.duration)))return [];
 const a=allMarks(m,d),b=other?allMarks(other.marks,other.details):null;
 return positions.filter(p=>a[p]!==undefined&&(!b||b[p]!==undefined)).map(p=>({position:p,label:positionName[p],primary:a[p]!,...(b?{reference:b[p]!}:{})}));
}
export type CaptureMatch={requested:number;index:number;t:number;exact:boolean};
export type ColorFrame={index:number;t:number;rgb:string};
export type ColorCapture={schema:1;source:'ffmpeg-color-index-match-v1';width:number;height:number;index:VideoIndex;max_delta_ms:number;matches:CaptureMatch[];frames:ColorFrame[]};
export function validateColorCapture(x:unknown,times:number[],duration:number,aspect:number,known:VideoIndex|null):ColorCapture{
 const fail=()=>{throw Error('Color capture could not be verified against the local video timeline.')};
 if(!x||typeof x!=='object')return fail();
 const v=x as ColorCapture;
 if(v.schema!==1||v.source!=='ffmpeg-color-index-match-v1'||!isVideoIndex(v.index)||!indexMatchesDuration(v.index,duration)||!poseGeometryCompatible(v.index,aspect)||!Number.isFinite(v.max_delta_ms)||v.max_delta_ms<0||v.max_delta_ms>.50001)return fail();
 if(![v.width,v.height].every(n=>Number.isInteger(n)&&n>=16&&n<=640)||Math.abs(v.width/v.height-v.index.width/v.index.height)>.02)return fail();
 if(known&&(known.width!==v.index.width||known.height!==v.index.height||known.rotation!==v.index.rotation||known.sample_aspect_ratio!==v.index.sample_aspect_ratio||known.timestamps.length!==v.index.timestamps.length||known.timestamps.some((t,i)=>Math.abs(t-v.index.timestamps[i])>.0005)))return fail();
 if(!Array.isArray(v.matches)||v.matches.length!==times.length||!Array.isArray(v.frames)||v.frames.length>times.length)return fail();
 const ids=new Set<number>();
 for(let j=0;j<times.length;j++){
  const m=v.matches[j],t=times[j];if(!m||m.requested!==t||!Number.isInteger(m.index)||m.t!==v.index.timestamps[m.index]||!Number.isFinite(m.t))return fail();
  const exact=matchIndexedTime(v.index,t);
  if(m.exact!==(exact!==null)|| (exact!==null?m.index!==exact:m.t>t||(v.index.timestamps[m.index+1]??Infinity)<=t))return fail();
  ids.add(m.index);
 }
 if(v.frames.length!==ids.size)return fail();
 for(const f of v.frames){
  if(!f||!ids.delete(f.index)||f.t!==v.index.timestamps[f.index]||typeof f.rgb!=='string'||f.rgb.length!==v.width*v.height*4||!/^[A-Za-z0-9+/]+$/.test(f.rgb))return fail();
 }
 return v;
}
export const canAnnotateCapture=(m:CaptureMatch,clock:AnnotationClock)=>m.exact&&clock==='presentation';
export function ghostEligible(phase:boolean,drift:number|null,aspect:number,other:number,context:boolean|null,seeking:boolean){
 return phase&&!seeking&&context!==false&&Number.isFinite(aspect)&&Number.isFinite(other)&&aspect>0&&other>0&&Math.abs(aspect-other)<.02&&drift!==null&&Number.isFinite(drift)&&drift<=.05;
}
export const edges:[Joint,Joint][]=[['left_shoulder','right_shoulder'],['left_shoulder','left_hip'],['right_shoulder','right_hip'],['left_hip','right_hip'],['left_shoulder','left_elbow'],['left_elbow','left_wrist'],['right_shoulder','right_elbow'],['right_elbow','right_wrist'],['left_hip','left_knee'],['left_knee','left_ankle'],['right_hip','right_knee'],['right_knee','right_ankle'],['grip','clubhead']];
export function paintPose(c:CanvasRenderingContext2D,p:Pose,r:Rect,color='#67e8f9'){
 c.save();c.strokeStyle=color;c.fillStyle=color;c.lineWidth=2;c.lineCap='round';
 for(const [a,b] of edges){const x=p[a],y=p[b];if(!reliablePoint(x)||!reliablePoint(y))continue;c.beginPath();c.moveTo(r.x+x.x*r.w,r.y+x.y*r.h);c.lineTo(r.x+y.x*r.w,r.y+y.y*r.h);c.stroke();}
 for(const j of jointNames){const x=p[j];if(!reliablePoint(x))continue;c.beginPath();c.arc(r.x+x.x*r.w,r.y+x.y*r.h,3,0,Math.PI*2);c.fill();}
 c.restore();
}
export function paintDrawings(c:CanvasRenderingContext2D,drawings:Drawing[],r:Rect){
 c.save();c.strokeStyle='#facc15';c.lineWidth=2;c.lineCap='round';
 for(const d of drawings){const pts=displayLine(d).map(p=>({x:r.x+p.x*r.w,y:r.y+p.y*r.h}));if(pts.length<2)continue;c.beginPath();
 if(d.kind==='circle')c.arc(pts[0].x,pts[0].y,Math.hypot(pts[1].x-pts[0].x,pts[1].y-pts[0].y),0,Math.PI*2);else {c.moveTo(pts[0].x,pts[0].y);for(const p of pts.slice(1))c.lineTo(p.x,p.y);}
 c.stroke();}
 c.restore();
}

import {nearest,jointNames} from './coaching.js';
import type {Frame,Joint,Point,Pose} from './coaching.js';
import {annotationLookup,annotationKey} from './videoTime.js';
import {auditPoseTimeline,bodyEvidence,matchIndexedTime,MAX_PTS_ERROR,reliablePoint} from './poseEvidence.js';
import type {TimelineAudit,FrameClock,EvidenceMap} from './poseEvidence.js';
import {clubEligibility} from './clubEvidence.js';
import type {ClubProofs} from './clubEvidence.js';
import type {AnnotationClock,VideoIndex} from './videoTime.js';

export type AnalysisMode='Manual'|'Automatic'|'Hybrid';
export type DrawingKind='line'|'circle'|'angle'|'horizontal'|'vertical';
export type Drawing={id:string;kind:DrawingKind;points:Point[]};
export const drawingKinds:DrawingKind[]=['line','circle','angle','horizontal','vertical'];
export const pointsNeeded=(kind:DrawingKind)=>kind==='angle'?3:kind==='horizontal'||kind==='vertical'?1:2;
export type AnnotationData={manual:Record<string,Pose>;drawings:Record<string,Drawing[]>;guides:Drawing[]};
type FrameState={manual:Pose;drawings:Drawing[]};
export type AnnotationEdit=
 |{scope:'frame';key:string;label:string;before:FrameState;after:FrameState}
 |{scope:'guide';label:string;before:Drawing[];after:Drawing[]};
export type AnnotationHistory={data:AnnotationData;past:AnnotationEdit[];future:AnnotationEdit[]};
export const HISTORY_LIMIT=100, DRAWING_LIMIT=200, FRAME_LIMIT=18000;
export const emptyAnnotations=():AnnotationData=>({manual:{},drawings:{},guides:[]});
export const initialAnnotations=(data=emptyAnnotations()):AnnotationHistory=>({data,past:[],future:[]});
type DrawTarget={scope:'frame';key:string}|{scope:'guide'};
export type AnnotationAction=
 |{type:'replace';data?:AnnotationData}
 |{type:'undo'}|{type:'redo'}
 |{type:'point';key:string;joint:Joint;point:Point}
 |{type:'removePoint';key:string;joint:Joint}
 |{type:'clearFrame';key:string}
 |({type:'add';drawing:Drawing}&DrawTarget)
 |({type:'move';id:string;index:number;point:Point}&DrawTarget)
 |({type:'remove';id:string}&DrawTarget)
 |{type:'clearGuides'};

export function normalizedPointValid(p:unknown):p is Point{
 return !!p&&typeof p==='object'&&[ (p as Point).x,(p as Point).y,(p as Point).confidence].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1);
}
const frame=(data:AnnotationData,key:string):FrameState=>({manual:data.manual[key]||{},drawings:data.drawings[key]||[]});
function replaceFrame(data:AnnotationData,key:string,state:FrameState):AnnotationData{
 const manual={...data.manual},drawings={...data.drawings};
 if(Object.keys(state.manual).length)manual[key]=state.manual;else delete manual[key];
 if(state.drawings.length)drawings[key]=state.drawings;else delete drawings[key];
 return {...data,manual,drawings};
}
function apply(data:AnnotationData,edit:AnnotationEdit,forward:boolean):AnnotationData{
 return edit.scope==='guide'?{...data,guides:forward?edit.after:edit.before}:replaceFrame(data,edit.key,forward?edit.after:edit.before);
}
function commit(state:AnnotationHistory,edit:AnnotationEdit):AnnotationHistory{
 return {data:apply(state.data,edit,true),past:[...state.past,edit].slice(-HISTORY_LIMIT),future:[]};
}
function samePoint(a:Point|undefined,b:Point){return !!a&&a.x===b.x&&a.y===b.y&&a.confidence===b.confidence;}
function changeDrawings(drawings:Drawing[],a:Extract<AnnotationAction,{type:'add'|'move'|'remove'}>):Drawing[]|null{
 if(a.type==='add'){
  if(drawings.length>=DRAWING_LIMIT||drawings.some(d=>d.id===a.drawing.id)||!drawingKinds.includes(a.drawing.kind)||a.drawing.points.length!==pointsNeeded(a.drawing.kind)||!a.drawing.points.every(normalizedPointValid))return null;
  return [...drawings,a.drawing];
 }
 const i=drawings.findIndex(d=>d.id===a.id);if(i<0)return null;
 if(a.type==='remove')return drawings.filter((_,j)=>j!==i);
 const d=drawings[i];if(!Number.isInteger(a.index)||a.index<0||a.index>=d.points.length||!normalizedPointValid(a.point)||samePoint(d.points[a.index],a.point))return null;
 return drawings.map((item,j)=>j===i?{...d,points:d.points.map((p,k)=>k===a.index?a.point:p)}:item);
}
export function annotationReducer(state:AnnotationHistory,a:AnnotationAction):AnnotationHistory{
 if(a.type==='replace')return initialAnnotations(a.data);
 if(a.type==='undo'){
  const edit=state.past.at(-1);if(!edit)return state;
  return {data:apply(state.data,edit,false),past:state.past.slice(0,-1),future:[...state.future,edit]};
 }
 if(a.type==='redo'){
  const edit=state.future.at(-1);if(!edit)return state;
  return {data:apply(state.data,edit,true),past:[...state.past,edit].slice(-HISTORY_LIMIT),future:state.future.slice(0,-1)};
 }
 if(a.type==='clearGuides')return state.data.guides.length?commit(state,{scope:'guide',label:'Clear all guides',before:state.data.guides,after:[]}):state;
 if('scope' in a&&a.scope==='guide'){
  const before=state.data.guides,after=changeDrawings(before,a);
  return after?commit(state,{scope:'guide',label:a.type==='add'?'Add guide':a.type==='move'?'Move guide':'Delete guide',before,after}):state;
 }
 if(!('key' in a)||!(/^(?:t:)?\d+$/.test(a.key)))return state;
 const before=frame(state.data,a.key);
 if(!Object.keys(before.manual).length&&!before.drawings.length&&new Set([...Object.keys(state.data.manual),...Object.keys(state.data.drawings)]).size>=FRAME_LIMIT)return state;
 let after:FrameState,label:string;
 if(a.type==='clearFrame'){
  if(!Object.keys(before.manual).length&&!before.drawings.length)return state;
  after={manual:{},drawings:[]};label='Clear frame';
 }else if(a.type==='point'){
  if(!jointNames.includes(a.joint)||!normalizedPointValid(a.point)||samePoint(before.manual[a.joint],a.point))return state;
  after={...before,manual:{...before.manual,[a.joint]:a.point}};label='Place or correct landmark';
 }else if(a.type==='removePoint'){
  if(!before.manual[a.joint])return state;
  const manual={...before.manual};delete manual[a.joint];after={...before,manual};label='Remove manual landmark';
 }else{
  const drawings=changeDrawings(before.drawings,a);if(!drawings)return state;
  after={...before,drawings};label=a.type==='add'?'Add drawing':a.type==='move'?'Move drawing':'Delete drawing';
 }
 return commit(state,{scope:'frame',key:a.key,label,before,after});
}
export function displayLine(d:Drawing):Point[]{
 const p=d.points[0];
 if(d.kind==='horizontal')return [{...p,x:0},{...p,x:1}];
 if(d.kind==='vertical')return [{...p,y:0},{...p,y:1}];
 return d.points;
}
export type PoseSource='automatic'|'assisted'|'manual';
/** Automatic samples outside the visible image are not graded or drawn.
 * Keep the raw samples for inspection, and let manual edits win in Hybrid. */
export type ResolveOptions={audit:TimelineAudit;clock:FrameClock;aspect:number;estimates?:boolean;impact?:number;clubProofs?:ClubProofs};
export function resolvePose(mode:AnalysisMode,t:number,fps:number,clock:AnnotationClock,index:VideoIndex|null,manual:Record<string,Pose>,frames:Frame[],clubFrames:Frame[],options?:ResolveOptions){
 const pose:Pose={},displayPose:Pose={},sources:Partial<Record<Joint,PoseSource>>={},evidence:EvidenceMap={};
 const opts:ResolveOptions=options??{audit:auditPoseTimeline(frames,index,null,index?index.width/index.height:1),clock:'checkpoint',aspect:1};
 if(mode!=='Manual'){
  const body=bodyEvidence(frames,t,index,opts.audit,opts.clock,opts.aspect,!!opts.estimates,opts.impact);
  Object.assign(pose,body.measured);Object.assign(displayPose,body.display);Object.assign(evidence,body.evidence);
  for(const j of jointNames)if(body.display[j])sources[j]='automatic';
 }
 // Club samples are a separate observed patch-tracking stream. Require matching
 // timestamp, never use the previous broad frame-rate-dependent nearest window.
 if(mode==='Hybrid'&&opts.clock!=='pending'){
  const observed=nearest(clubFrames,t,MAX_PTS_ERROR);
  const status=observed?clubEligibility(observed,t,index,opts.clubProofs??{},manual,opts.clock,opts.aspect):'unverified-clock';
  if(observed)for(const j of ['grip','clubhead'] as const){const p=observed.pose[j];if(!normalizedPointValid(p))continue;displayPose[j]=p;sources[j]='assisted';
   evidence[j]={status:!reliablePoint(p)?'low-score':status,score:p.confidence,sampleTime:observed.t};
   if(status==='assisted'&&reliablePoint(p))pose[j]=p;
  }
 }
 if(mode!=='Automatic'&&opts.clock!=='pending'){
  const exactIndex=clock==='presentation'&&index?matchIndexedTime(index,t):null;
  const edited=clock==='presentation'?(manual[annotationKey(t,fps,clock)]??(exactIndex!==null&&index?manual[annotationKey(index.timestamps[exactIndex],fps,clock)]:undefined)):annotationLookup(manual,t,fps,clock,index);
  if(edited)for(const j of jointNames){const p=edited[j];if(!normalizedPointValid(p))continue;
   displayPose[j]=p;sources[j]='manual';evidence[j]={status:reliablePoint(p)?'manual':'low-score',score:null,sampleTime:t};
   if(reliablePoint(p))pose[j]=p;else delete pose[j];
  }
 }
 return {pose,displayPose,sources,evidence};
}
export type Shortcut='undo'|'redo'|'previous'|'next'|'toggle'|'cancel'|'delete';
export function annotationShortcut(key:string,ctrl:boolean,meta:boolean,shift:boolean,alt:boolean,editableTarget:boolean):Shortcut|null{
 if(editableTarget||alt)return null;
 const k=key.toLowerCase();
 if(ctrl||meta){if(k==='z')return shift?'redo':'undo';if(k==='y'&&!shift)return 'redo';return null;}
 if(key==='ArrowLeft')return 'previous';if(key==='ArrowRight')return 'next';
 if(key===' ')return 'toggle';if(key==='Escape')return 'cancel';if(key==='Delete'||key==='Backspace')return 'delete';
 return null;
}

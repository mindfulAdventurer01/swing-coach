import {edges} from './comparison.js';
import {displayLine,type Drawing} from './annotations.js';
import {jointNames,type Pose,type Point} from './coaching.js';
import {positions,type Position} from './positions.js';
import {matchIndexedTime,reliablePoint} from './poseEvidence.js';
import {annotationKey,poseGeometryCompatible,type VideoIndex} from './videoTime.js';

type Vector=[string,...number[]];
export type MovieLayers={
 index:VideoIndex;aspect:number;fps:number;clock:string;speed:number;
 drawings:Record<string,Drawing[]>;guides:Drawing[];poseAt:(time:number)=>Pose;
 marks:Partial<Record<Position,number>>;summary:{position?:Position;t:number;status:string}[];
};
const xy=(p:Point)=>[+p.x.toFixed(5),+p.y.toFixed(5)];
const vector=(d:Drawing):Vector=>[d.kind==='circle'?'circle':'line',...displayLine(d).flatMap(xy)];
export function moviePlan(o:MovieLayers){
 const {index,marks}=o;
 if(o.clock!=='presentation'||!poseGeometryCompatible(index,o.aspect))throw Error('Use presentation timestamps and upright, square-pixel footage.');
 if(index.timestamps.length>3600||index.timestamps.length<2||index.start_offset!==0)throw Error('Choose a clip starting at zero with 2–3,600 frames.');
 if(![1,.5,.25].includes(o.speed)||index.duration/o.speed>45.001)throw Error('Choose a higher speed or a shorter clip to keep the export within 45 seconds.');
 const labels=new Map<number,[number,string]>();
 for(const pos of positions){
  const time=marks[pos];if(time===undefined)continue;
  const i=matchIndexedTime(index,time);if(i===null)continue;
  if(labels.has(i))throw Error('Two checkpoints share a frame. Review the marks before exporting.');
  const status=o.summary.find(s=>s.position===pos&&s.t===time)?.status??'unknown';
  labels.set(i,[Number(pos.slice(1)),status]);
 }
 const frames:[number,Vector[],number,string][]=[];
 index.timestamps.forEach((t,i)=>{
  const pose=o.poseAt(t),items=(o.drawings[annotationKey(t,o.fps,'presentation')]??[]).map(vector);
  for(const [a,b] of edges){
   const x=pose[a],y=pose[b];
   if(reliablePoint(x)&&reliablePoint(y))items.push(['bone',...xy(x),...xy(y)]);
  }
  for(const j of jointNames){const p=pose[j];if(reliablePoint(p))items.push(['dot',...xy(p)]);}
  const [position,status]=labels.get(i)??[0,'unknown'];
  if(items.length||position)frames.push([i,items,position,status]);
 });
 if(!frames.length&&!o.guides.length)throw Error('No eligible overlays. Enable a layer, add a guide or mark an indexed frame.');
 return {schema:1,clock:o.clock,speed:o.speed,width:index.width,height:index.height,times:index.timestamps,frames,guides:o.guides.map(vector)};
}

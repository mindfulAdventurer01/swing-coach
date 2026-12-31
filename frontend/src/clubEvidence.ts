import type {Frame,Point,Pose} from './coaching.js';
import type {Gray,Pair} from './clubTrack.js';
import {trackClubPair} from './clubTrack.js';
import {annotationKey,annotationTime,isVideoIndex,indexMatchesDuration,poseGeometryCompatible} from './videoTime.js';
import type {AnnotationClock,VideoIndex} from './videoTime.js';
import {matchIndexedTime,reliablePoint,visiblePoint,MAX_PTS_ERROR} from './poseEvidence.js';
import type {FrameClock} from './poseEvidence.js';

export const CLUB_CAPTURE_SOURCE='ffmpeg-index-match-v1' as const;
export type ClubProof={source:typeof CLUB_CAPTURE_SOURCE;method:'seeded-patch';seedKey:string;seedTime:number;seedGrip:Point;seedHead:Point};
export type ClubProofs=Record<string,ClubProof>;
type PixelFrame={index:number;t:number;image:Gray};
export type CapturedFrames={source:typeof CLUB_CAPTURE_SOURCE;index:VideoIndex;seedIndex:number;frames:PixelFrame[];width:number;height:number;maxDeltaMs:number};
const rec=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const num=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
export const clubFrameKey=(t:number)=>annotationKey(t,30,'presentation');
const samePoint=(a:Point|undefined,b:Point)=>!!a&&a.x===b.x&&a.y===b.y&&a.confidence===b.confidence;

/** A proof records the provenance of a tracked point, not authenticity or a
 * validated detection probability. Legacy requested-seek samples have no proof. */
export function validClubProofs(raw:unknown,index:VideoIndex|null,frames:Frame[],clock:AnnotationClock):raw is ClubProofs{
 if(!rec(raw)||Object.keys(raw).length>18000)return false;
 const keys=new Map(frames.map(f=>[clubFrameKey(f.t),f]));
 for(const [key,p] of Object.entries(raw)){
  if(!rec(p)||Object.keys(p).some(k=>!['source','method','seedKey','seedTime','seedGrip','seedHead'].includes(k))||
     p.source!==CLUB_CAPTURE_SOURCE||p.method!=='seeded-patch'||clock!=='presentation'||!index||
     !num(p.seedTime)||typeof p.seedKey!=='string'||annotationKey(annotationTime(p.seedKey,30,'presentation'),30,'presentation')!==p.seedKey||
     matchIndexedTime(index,p.seedTime)===null||matchIndexedTime(index,p.seedTime)!==matchIndexedTime(index,annotationTime(p.seedKey,30,'presentation'))||
     !validSeedPoint(p.seedGrip)||!validSeedPoint(p.seedHead))return false;
  const f=keys.get(key);
  if(!f||matchIndexedTime(index,f.t)===null||Math.abs(f.t-p.seedTime)>.4005||!reliablePoint(f.pose.grip)||!reliablePoint(f.pose.clubhead)||f.pose.grip.confidence<.8||f.pose.clubhead.confidence<.8)return false;
 }
 return true;
}
function validSeedPoint(v:unknown):v is Point{
 return rec(v)&&Object.keys(v).every(k=>['x','y','confidence'].includes(k))&&num(v.x)&&num(v.y)&&num(v.confidence)&&reliablePoint(v as Point);
}
export function clubEligibility(frame:Frame,t:number,index:VideoIndex|null,proofs:ClubProofs,manual:Record<string,Pose>,clock:FrameClock,aspect:number):'assisted'|'unverified-clock'|'stale-seed'|'geometry-conflict'|'low-score'{
 const p=proofs[clubFrameKey(frame.t)];
 if(!p||!index||clock==='pending'||clock==='nominal'||matchIndexedTime(index,t)===null||matchIndexedTime(index,t)!==matchIndexedTime(index,frame.t))return 'unverified-clock';
 if(!poseGeometryCompatible(index,aspect))return 'geometry-conflict';
 if(!samePoint(manual[p.seedKey]?.grip,p.seedGrip)||!samePoint(manual[p.seedKey]?.clubhead,p.seedHead))return 'stale-seed';
 if(!reliablePoint(frame.pose.grip)||!reliablePoint(frame.pose.clubhead)||frame.pose.grip.confidence<.8||frame.pose.clubhead.confidence<.8)return 'low-score';
 return 'assisted';
}
export function indexesAgree(a:VideoIndex,b:VideoIndex){
 return a.width===b.width&&a.height===b.height&&a.rotation===b.rotation&&a.sample_aspect_ratio===b.sample_aspect_ratio&&Math.abs(a.duration-b.duration)<.001&&a.timestamps.length===b.timestamps.length&&a.timestamps.every((t,i)=>Math.abs(t-b.timestamps[i])<=MAX_PTS_ERROR);
}
export function readCapture(raw:unknown,seedTime:number,duration:number,aspect:number,prior:VideoIndex|null):CapturedFrames{
 if(!rec(raw)||raw.schema!==1||raw.source!==CLUB_CAPTURE_SOURCE||!isVideoIndex(raw.index)||!indexMatchesDuration(raw.index,duration)||!poseGeometryCompatible(raw.index,aspect))throw Error('Verified capture geometry or timeline did not match this clip.');
 const index=raw.index;
 if(prior&&!indexesAgree(index,prior))throw Error('Capture index differs from the current decoded index; rebuild and review the seed.');
 const width=raw.width,height=raw.height,seed=raw.seed_index,delta=raw.max_delta_ms;
 const scale=Math.min(1,640/Math.max(index.width,index.height));
 // Match expected capture scale within one pixel (Python/JS half rounding).
 if(!num(width)||!num(height)||!Number.isInteger(width)||!Number.isInteger(height)||width<16||height<16||width>640||height>640||
 Math.abs(width-index.width*scale)>1||Math.abs(height-index.height*scale)>1||!num(seed)||!Number.isInteger(seed)||seed!==matchIndexedTime(index,seedTime)||!num(delta)||delta<0||delta>.5||!Array.isArray(raw.frames)||raw.frames.length<1||raw.frames.length>49)throw Error('Invalid verified capture metadata.');
 const frames:PixelFrame[]=[];
 for(const x of raw.frames){
  if(!rec(x)||!num(x.index)||!Number.isInteger(x.index)||x.index<0||x.index>=index.timestamps.length||x.t!==index.timestamps[x.index]||
    (frames.length>0&&x.index!==frames[frames.length-1].index+1)||typeof x.gray!=='string'||x.gray.length!==4*Math.ceil(width*height/3))throw Error('Invalid captured frame sequence.');
  let decoded:string;try{decoded=atob(x.gray);}catch{throw Error('Invalid captured pixels.');}
  if(decoded.length!==width*height)throw Error('Invalid captured pixel count.');
  const pixels=Uint8Array.from(decoded,ch=>ch.charCodeAt(0));
  frames.push({index:x.index,t:x.t as number,image:{width,height,pixels}});
 }
 if(!frames.some(f=>f.index===seed)||frames.some(f=>Math.abs(f.index-seed)>24||Math.abs(f.t-index.timestamps[seed])>.4005))throw Error('Capture does not contain a valid seed neighborhood.');
 return {source:CLUB_CAPTURE_SOURCE,index,seedIndex:seed,width,height,maxDeltaMs:delta,frames};
}
export async function captureClubFrames(file:File,t:number,radius:number,duration:number,aspect:number,prior:VideoIndex|null,signal:AbortSignal){
 const body=new FormData();body.append('file',file);
 const response=await fetch('/api/club-capture?t='+encodeURIComponent(t)+'&radius='+encodeURIComponent(radius),{method:'POST',body,signal});
 const raw=await response.json();
 if(!response.ok)throw Error(typeof raw?.detail==='string'?raw.detail:'Verified frame capture failed.');
 return readCapture(raw,t,duration,aspect,prior);
}
export async function trackCapturedFrames(capture:CapturedFrames,seedKey:string,grip:Point,head:Point,signal:AbortSignal,onProgress:(n:number)=>void=()=>{},yieldControl=()=>new Promise<void>(r=>setTimeout(r,0))){
 const {width:w,height:h,frames,seedIndex,index}=capture;
 const seed=frames.findIndex(f=>f.index===seedIndex);
 if(seed<0||!reliablePoint(grip)||!reliablePoint(head))throw Error('Invalid club seed.');
 const pair:Pair={grip:{x:grip.x*w,y:grip.y*h},clubhead:{x:head.x*w,y:head.y*h}};
 const result:Frame[]=[],proofs:ClubProofs={},stops:string[]=[];
 let done=0;
 const check=()=>{if(signal.aborted)throw Error('Club tracking cancelled.');};
 for(const direction of [-1,1]){
  let previous=frames[seed],points=pair;
  for(let j=seed+direction;j>=0&&j<frames.length;j+=direction){
   check();const next=frames[j];
   if(Math.abs(next.t-previous.t)>.075){stops.push(direction<0?'backward: long frame gap':'forward: long frame gap');break;}
   const matched=trackClubPair(previous.image,next.image,points,18);
   done++;onProgress(done);await yieldControl();check();
   if(!matched){stops.push(direction<0?'backward: weak or ambiguous match':'forward: weak or ambiguous match');break;}
   points=matched.pair;previous=next;
   const f:Frame={t:next.t,pose:{grip:{x:points.grip.x/w,y:points.grip.y/h,confidence:matched.score},clubhead:{x:points.clubhead.x/w,y:points.clubhead.y/h,confidence:matched.score}}};
   if(!visiblePoint(f.pose.grip)||!visiblePoint(f.pose.clubhead))break;
   result.push(f);proofs[clubFrameKey(f.t)]={source:CLUB_CAPTURE_SOURCE,method:'seeded-patch',seedKey,seedTime:index.timestamps[seedIndex],seedGrip:{...grip},seedHead:{...head}};
  }
 }
 result.sort((a,b)=>a.t-b.t);
 return {frames:result,proofs,warning:stops.length?'Stopped '+stops.join('; ')+'. Review retained patches.':'Finished bounded decoded-frame tracking; inspect retained endpoint positions.'};
}
/** Reanalysis replaces only the requested neighborhood, keeps other data, and
 * preserves proof associations; no change if the new sequence is empty. */
export function mergeClubTrack(oldFrames:Frame[],oldProofs:ClubProofs,newFrames:Frame[],newProofs:ClubProofs,seedTime:number,radius:number){
 if(!newFrames.length)return {frames:oldFrames,proofs:oldProofs};
 const frames=[...oldFrames.filter(f=>Math.abs(f.t-seedTime)>radius+.001),...newFrames].sort((a,b)=>a.t-b.t);
 const proofs:ClubProofs={};
 for(const f of frames){const key=clubFrameKey(f.t),p=newProofs[key]??(Math.abs(f.t-seedTime)>radius+.001?oldProofs[key]:undefined);if(p)proofs[key]=p;}
 return {frames,proofs};
}

import type {Frame,Marks,Point,Pose,Profile} from './coaching.js';
import {jointNames} from './coaching.js';
import {detailPositions,validPositionMarks} from './positions.js';
import type {DetailMarks} from './positions.js';
import {isProfile,profileKey} from './referenceProfiles.js';
import {annotationKey,annotationTime,indexMatchesDuration,isVideoIndex} from './videoTime.js';
import type {AnnotationClock,VideoIndex} from './videoTime.js';
import {parsePoseMeta} from './poseEvidence.js';
import type {PoseMeta} from './poseEvidence.js';
import {validClubProofs} from './clubEvidence.js';
import type {ClubProofs} from './clubEvidence.js';
import {drawingKinds,pointsNeeded,normalizedPointValid,DRAWING_LIMIT,FRAME_LIMIT} from './annotations.js';
import type {AnalysisMode,AnnotationData,Drawing} from './annotations.js';

export const SESSION_SCHEMA=6, MAX_SESSION_BYTES=32*1024*1024;
export type ClipFingerprint={algorithm:'sampled-sha256-v1';digest:string};
export type ClipIdentity={name:string;size:number;duration:number;aspect?:number;fingerprint?:ClipFingerprint|null};
export type SessionData={schema:6;clubProofs:ClubProofs;poseMeta:PoseMeta|null;video:{name:string;size:number;duration:number;aspect?:number;fps:number;annotationClock:AnnotationClock;frameIndex:VideoIndex|null;fingerprint:ClipFingerprint|null};profile:Profile;profiles:Record<string,Profile>;marks:Marks;detailMarks:DetailMarks;manual:AnnotationData['manual'];drawings:AnnotationData['drawings'];guides:Drawing[];frames:Frame[];clubFrames:Frame[];analysisMode:AnalysisMode};
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const finite=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const fail=(field:string):never=>{throw Error('Invalid session: '+field+'. No current data was replaced.');};
function knownKeys(obj:Record<string,unknown>,allowed:readonly string[]){return Object.keys(obj).every(k=>allowed.includes(k));}
function validObservedPoint(x:unknown):x is Point{return record(x)&&knownKeys(x,['x','y','confidence'])&&finite(x.x,-4,5)&&finite(x.y,-4,5)&&finite(x.confidence,0,1);}
function validPose(x:unknown,manual:boolean,clubOnly=false):x is Pose{
 return record(x)&&knownKeys(x,clubOnly?['grip','clubhead']:jointNames)&&Object.values(x).every(p=>manual?validObservedPoint(p)&&normalizedPointValid(p):validObservedPoint(p));
}
function validDrawing(x:unknown):x is Drawing{
 if(!record(x)||!knownKeys(x,['id','kind','points'])||typeof x.id!=='string'||!x.id.length||x.id.length>120||!drawingKinds.includes(x.kind as Drawing['kind'])||!Array.isArray(x.points))return false;
 return x.points.length===pointsNeeded(x.kind as Drawing['kind'])&&x.points.every(p=>validObservedPoint(p)&&normalizedPointValid(p));
}
function drawingList(value:unknown):value is Drawing[]{
 return Array.isArray(value)&&value.length<=DRAWING_LIMIT&&value.every(validDrawing)&&new Set(value.map(d=>d.id)).size===value.length;
}
export function validateFrames(value:unknown,duration:number,clubOnly=false):value is Frame[]{
 if(!Array.isArray(value)||value.length>FRAME_LIMIT)return false;
 let prior=-1;
 for(const f of value){
  if(!record(f)||!knownKeys(f,['t','pose'])||!finite(f.t,0,duration+.06)||f.t<=prior||!validPose(f.pose,false,clubOnly))return false;
  prior=f.t;
 }
 return true;
}
function annotationsValid(value:unknown,clock:AnnotationClock,fps:number,duration:number,isDrawing:boolean){
 if(!record(value)||Object.keys(value).length>FRAME_LIMIT)return false;
 const tolerance=clock==='nominal'?.5/fps+.001:.001;
 return Object.entries(value).every(([k,v])=>{const t=annotationTime(k,fps,clock);return finite(t,0,duration+tolerance)&&annotationKey(t,fps,clock)===k&&(isDrawing?drawingList(v):validPose(v,true));});
}
function validFingerprint(x:unknown):x is ClipFingerprint{return record(x)&&knownKeys(x,['algorithm','digest'])&&x.algorithm==='sampled-sha256-v1'&&typeof x.digest==='string'&&/^[a-f0-9]{64}$/.test(x.digest);}
/** Bounded local fingerprint of first/mid/last 64 KiB + file size, not a full-file identity guarantee. */
export async function fingerprintClip(file:Blob):Promise<ClipFingerprint|null>{
 if(!globalThis.crypto?.subtle)return null;
 const chunk=65536,size=file.size,starts=[0,Math.max(0,Math.floor((size-chunk)/2)),Math.max(0,size-chunk)];
 const prefix=new TextEncoder().encode('swing-clip-sampled-v1:'+size+':');
 const parts=await Promise.all(starts.map(s=>file.slice(s,s+chunk).arrayBuffer()));
 const out=new Uint8Array(prefix.length+parts.reduce((n,p)=>n+p.byteLength,0));out.set(prefix);let offset=prefix.length;
 for(const p of parts){out.set(new Uint8Array(p),offset);offset+=p.byteLength;}
 const hash=await crypto.subtle.digest('SHA-256',out);
 return {algorithm:'sampled-sha256-v1',digest:[...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('')};
}
export function parseSession(value:unknown,clip:ClipIdentity):SessionData{
 if(!record(value)||![1,2,3,4,5,6].includes(value.schema as number)||!record(value.video))return fail('unsupported schema');
 const v=value.video;
 if(v.name!==clip.name||v.size!==clip.size||!Number.isFinite(clip.duration)||clip.duration<=0)return fail('select the original, loaded video');
 if(!finite(v.fps,1,1000))return fail('frame rate');
 const old=value.schema===1,clock=old?'nominal':v.annotationClock;
 if(clock!=='nominal'&&clock!=='presentation')return fail('annotation clock');
 if([3,4,5,6].includes(value.schema as number)){
  if(!finite(v.duration,0,86400)||Math.abs(v.duration-clip.duration)>.06)return fail('video duration does not match');
  if(v.aspect!==undefined&&(!finite(v.aspect,.05,20)||(clip.aspect!==undefined&&Math.abs(v.aspect-clip.aspect)>.02)))return fail('video aspect does not match');
  if(v.fingerprint!==null&&!validFingerprint(v.fingerprint))return fail('video fingerprint');
  if(v.fingerprint&&(!clip.fingerprint||clip.fingerprint.digest!==(v.fingerprint as ClipFingerprint).digest))return fail('sampled clip fingerprint could not be verified or does not match');
 }
 if(v.frameIndex!==null&&v.frameIndex!==undefined&&(!isVideoIndex(v.frameIndex)||!indexMatchesDuration(v.frameIndex,clip.duration)))return fail('frame index');
 const index=isVideoIndex(v.frameIndex)?v.frameIndex:null;
 if(!isProfile(value.profile))return fail('practice profile');
 const profiles=value.profiles??{};
 if(!record(profiles)||Object.keys(profiles).length>1000||!Object.entries(profiles).every(([k,p])=>isProfile(p)&&k===profileKey(p)))return fail('saved practice profiles');
 const marks=value.marks,details=value.detailMarks??{};
 if(!record(marks)||!knownKeys(marks,['Address','Top','Impact','Finish'])||!record(details)||!knownKeys(details,detailPositions)||!validPositionMarks(marks as Marks,details as DetailMarks,clip.duration+.001))return fail('checkpoint order or time');
 if(!annotationsValid(value.manual,clock,v.fps,clip.duration,false)||!annotationsValid(value.drawings,clock,v.fps,clip.duration,true))return fail('manual landmarks or drawings');
 const guides=([3,4,5,6].includes(value.schema as number))?value.guides:[];
 if(!drawingList(guides))return fail('persistent guides');
 if(!validateFrames(value.frames,clip.duration)||!validateFrames(value.clubFrames??[],clip.duration,true))return fail('analysis samples or order');
 const poseMeta=([4,5,6].includes(value.schema as number))&&value.poseMeta!==null?parsePoseMeta(value.poseMeta):null;
 if(([4,5,6].includes(value.schema as number))&&value.poseMeta!==null&&!poseMeta)return fail('body analysis metadata');
 const clubFrames=(value.clubFrames??[]) as Frame[],clubProofs=(value.schema===5||value.schema===6)?value.clubProofs:{};
 if(!validClubProofs(clubProofs,index,clubFrames,clock))return fail('club capture proofs');
 const mode=value.analysisMode??'Hybrid';
 if(!['Manual','Automatic','Hybrid'].includes(mode as string))return fail('analysis mode');
 return {schema:6,clubProofs,poseMeta,video:{name:clip.name,size:clip.size,duration:clip.duration,aspect:clip.aspect,fps:v.fps,annotationClock:clock,frameIndex:index,fingerprint:clip.fingerprint??null},
 profile:value.profile,profiles:profiles as Record<string,Profile>,marks:marks as Marks,detailMarks:details as DetailMarks,
 manual:value.manual as Record<string,Pose>,drawings:value.drawings as Record<string,Drawing[]>,guides,frames:value.frames,clubFrames,analysisMode:mode as AnalysisMode};
}
export async function readSessionFile(file:File,clip:File,duration:number,aspect:number){
 if(file.size>MAX_SESSION_BYTES)throw Error('Session JSON exceeds the 32 MB import limit.');
 const value=JSON.parse(await file.text());
 const fingerprint=await fingerprintClip(clip);
 return parseSession(value,{name:clip.name,size:clip.size,duration,aspect,fingerprint});
}

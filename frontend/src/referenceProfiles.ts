import type {Profile} from './coaching.js';
import {positions} from './positions.js';
import type {PositionTarget} from './positions.js';
import {clubs,shots,contextKey,validReferencePin} from './scenarioCatalog.js';
export {clubs,shots};
export const profileKey=contextKey;
export type ReferenceRecord={profile:Profile;note:string;updated:string};
export type ReferenceLibrary=Record<string,ReferenceRecord>;
const finite=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const optional=(v:unknown,min:number,max:number)=>v===null||v===undefined||finite(v,min,max);
export const targetFields={
 headMax:[.01,1],torsoMax:[1,90],hipMax:[.01,1],shaftTarget:[0,90],shaftTolerance:[1,90],elbowTarget:[0,180],elbowTolerance:[1,90],armTarget:[0,90],armTolerance:[1,90],hingeTarget:[0,180],hingeTolerance:[1,90],postureTarget:[0,90],postureTolerance:[1,90],stanceTarget:[.1,3],stanceTolerance:[.01,1]
} as const;
export function validPositionTargets(value:unknown){
 if(value===undefined)return true;
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 return Object.entries(value).every(([code,target])=>positions.includes(code as typeof positions[number])&&target&&typeof target==='object'&&!Array.isArray(target)&&Object.entries(target as PositionTarget).every(([field,v])=>{
  if(!Object.hasOwn(targetFields,field))return false;const [min,max]=targetFields[field as keyof typeof targetFields];return optional(v,min,max);
 }));
}
export function isProfile(p:unknown):p is Profile{
 if(!p||typeof p!=='object')return false;
 const v=p as Profile;
 return clubs.includes(v.club)&&shots.includes(v.shot)&&['Face-on','Down the line'].includes(v.view)&&['Left','Right'].includes(v.handed)&&typeof v.enabled==='boolean'&&(v.gradeScope===undefined||v.gradeScope==='checkpoint-only')&&(v.referencePin===undefined||(v.gradeScope==='checkpoint-only'&&validReferencePin(v.referencePin,v)))&&
  finite(v.headMax,.01,1)&&finite(v.torsoMax,1,90)&&(v.shaftTarget===null||finite(v.shaftTarget,0,90))&&finite(v.shaftTolerance,1,45)&&optional(v.hipMax,.01,1)&&optional(v.topElbowTarget,0,180)&&optional(v.impactElbowTarget,0,180)&&optional(v.elbowTolerance,1,90)&&
  optional(v.topHeadMax,.01,1)&&optional(v.impactHeadMax,.01,1)&&optional(v.topTorsoMax,1,90)&&optional(v.impactTorsoMax,1,90)&&optional(v.topHipMax,.01,1)&&optional(v.impactHipMax,.01,1)&&validPositionTargets(v.positionTargets);
}
export function readLibrary(raw:string|null):ReferenceLibrary{
 if(!raw)return{};
 try{const decoded=JSON.parse(raw);if(!decoded||![1,2].includes(decoded.schema)||!decoded.profiles||typeof decoded.profiles!=='object'||Array.isArray(decoded.profiles))return{};
 const entries=Object.entries(decoded.profiles).filter(([k,v])=>{const r=v as ReferenceRecord;return !!r&&isProfile(r.profile)&&k===profileKey(r.profile)&&typeof r.note==='string'&&r.note.length<=500&&typeof r.updated==='string';});
 return Object.fromEntries(entries.slice(0,1000)) as ReferenceLibrary;
 }catch{return {}}
}
export function encodeLibrary(profiles:ReferenceLibrary){return JSON.stringify({schema:2,profiles},null,2)}

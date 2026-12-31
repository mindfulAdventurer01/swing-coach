import type {Marks} from './coaching.js';
import {checkpointNames} from './checkpoints.js';
import {allMarks,positions,positionName,validPositionMarks} from './positions.js';
import type {DetailMarks} from './positions.js';
export type Anchor={name:string;primary:number;reference:number};
export type Alignment={anchors:Anchor[];start:number;end:number};
export type MappedTime={time:number;rate:number;segment:string};
function valid(t:unknown,duration:number):t is number{return typeof t==='number'&&Number.isFinite(t)&&t>=0&&t<=duration}
/** Phase alignment uses only confirmed checkpoints and does not infer impact. */
export function makeAlignment(primary:Marks,reference:Marks,primaryDuration:number,referenceDuration:number,primaryDetails:DetailMarks={},referenceDetails:DetailMarks={}):Alignment|null{
 if(!Number.isFinite(primaryDuration)||!Number.isFinite(referenceDuration)||primaryDuration<=0||referenceDuration<=0)return null;
 const names=checkpointNames.filter(n=>n!=='Finish'||(primary.Finish!==undefined&&reference.Finish!==undefined));
 const anchors:Anchor[]=[];
 for(const name of names){const p=primary[name],r=reference[name];if(!valid(p,primaryDuration)||!valid(r,referenceDuration))return null;anchors.push({name,primary:p,reference:r})}
 if(anchors.some((a,i)=>i>0&&(a.primary<=anchors[i-1].primary||a.reference<=anchors[i-1].reference)))return null;
 if(!validPositionMarks(primary,primaryDetails,primaryDuration)||!validPositionMarks(reference,referenceDetails,referenceDuration))return null;
 const primaryAll=allMarks(primary,primaryDetails),referenceAll=allMarks(reference,referenceDetails);
 const shared=positions.filter(code=>primaryAll[code]!==undefined&&referenceAll[code]!==undefined&&primaryAll[code]!>=anchors[0].primary&&primaryAll[code]!<=anchors.at(-1)!.primary);
 const result=shared.map(code=>({name:['P1','P4','P7','P10'].includes(code)?positionName[code]:code,primary:primaryAll[code]!,reference:referenceAll[code]!}));
 return {anchors:result,start:result[0].primary,end:result.at(-1)!.primary};
}
export function mapTime(time:number,alignment:Alignment):MappedTime{
 const a=alignment.anchors;
 const t=Math.max(alignment.start,Math.min(alignment.end,time));
 let i=0;
 while(i<a.length-2&&t>=a[i+1].primary)i++;
 const start=a[i],end=a[i+1],rate=(end.reference-start.reference)/(end.primary-start.primary);
 return {time:start.reference+(t-start.primary)*rate,rate,segment:start.name+' → '+end.name};
}
export function compareTiming(alignment:Alignment){
 return alignment.anchors.slice(1).map((end,i)=>({segment:alignment.anchors[i].name+' → '+end.name,primary:end.primary-alignment.anchors[i].primary,reference:end.reference-alignment.anchors[i].reference}));
}

/** Real elapsed time from each confirmed address; no tempo warping. */
export function makeElapsedAlignment(primary:Marks,reference:Marks,pDuration:number,rDuration:number):Alignment|null{
 const p=primary.Address,r=reference.Address;
 if(!valid(p,pDuration)||!valid(r,rDuration)||!Number.isFinite(pDuration)||!Number.isFinite(rDuration))return null;
 const span=Math.min(pDuration-p,rDuration-r);
 if(span<=0)return null;
 return {anchors:[{name:'Address',primary:p,reference:r},{name:'End of shared elapsed time',primary:p+span,reference:r+span}],start:p,end:p+span};
}

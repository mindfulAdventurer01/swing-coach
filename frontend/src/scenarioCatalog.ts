import type {Profile} from './coaching.js';
import type {Position} from './positions.js';

export const clubs=['Driver','Fairway wood','Hybrid','3-iron','4-iron','5-iron','6-iron','7-iron','8-iron','9-iron','Pitching wedge','Gap wedge','Sand wedge','Lob wedge'];
export const shots=['Full swing','Three-quarter swing','Half swing','Pitch','Chip','Punch'];
export const views=['Face-on','Down the line'] as const, hands=['Left','Right'] as const;
export type ScenarioContext=Pick<Profile,'club'|'shot'|'view'|'handed'>;
export const contextKey=(p:ScenarioContext)=>[p.club,p.shot,p.view,p.handed].join('|');
export const CATALOG_VERSION='1.0.0';
export type ScenarioReference={id:string;version:string;context:ScenarioContext;family:string;status:'qualitative-template'|'specialty-review';origin:'Swing Coach original editorial template';verification:'unvalidated';capture:'single-camera-2d';numericTargets:0;core:Position[];optional:Position[];focus:string[];viewNote:string;note:string};
const familyOf=(club:string)=>club==='Driver'?'Tee-shot':club==='Fairway wood'||club==='Hybrid'?'Wood / hybrid':club.endsWith('wedge')?'Wedge':club==='3-iron'||club==='4-iron'||club==='5-iron'?'Long iron':club==='6-iron'||club==='7-iron'?'Mid iron':'Short iron';
export function scenarioFor(p:ScenarioContext):ScenarioReference|null{
 if(!clubs.includes(p.club)||!shots.includes(p.shot)||!views.includes(p.view)||!hands.includes(p.handed as typeof hands[number]))return null;
 const context={club:p.club,shot:p.shot,view:p.view,handed:p.handed},family=familyOf(p.club);
 const compact=['Pitch','Chip','Punch'].includes(p.shot),short=p.shot!=='Full swing';
 // Not prohibited combinations; no conventional built-in guidance is asserted for these specialty choices.
 const specialty=p.club==='Driver'&&['Pitch','Chip','Punch'].includes(p.shot)||
 ['Fairway wood','Hybrid','3-iron','4-iron','5-iron','6-iron','7-iron'].includes(p.club)&&p.shot==='Pitch';
 const focus=family==='Tee-shot'?['Review the setup and projected shaft/body positions for the intended tee shot.','Compare contact and finish with a same-driver recording, not an iron reference.']:
 family==='Wedge'?['Label the intended carry and swing length before comparing.','Compare the same wedge and shot intention; strike and carry are separate outcomes.']:
 family==='Wood / hybrid'?['Record whether the ball is teed or played from the ground in the reference notes.','Compare a matching club and lie rather than importing a driver or iron shape.']:
 ['Compare a recording of this exact numbered iron, in the same shot context.','Review projected hand, shaft and torso positions at the intended turnaround and impact.'];
 const lengthNote=p.shot==='Full swing'?'Mark the entire motion; optional intermediate checkpoints are useful only when visibly reached.':
 p.shot==='Three-quarter swing'?'Do not force a full-swing top or finish; mark the intended shorter turnaround.':
 p.shot==='Half swing'?'Compare the actual turnaround and finish of repeatable half swings, not full-swing positions.':
 p.shot==='Pitch'?'Match the intended pitch length and carry; lead-arm/shaft-parallel positions may never occur.':
 p.shot==='Chip'?'Use the actual compact turnaround and strike. Do not add full-swing arm-parallel checkpoints.':
 'Match the intended low/shortened punch and actual turnaround; do not force a full finish.';
 return {id:'scenario:'+contextKey(context),version:CATALOG_VERSION,context,family,status:specialty?'specialty-review':'qualitative-template',origin:'Swing Coach original editorial template',verification:'unvalidated',capture:'single-camera-2d',numericTargets:0,
 core:['P1','P4','P7'],optional:compact?['P2','P6','P8','P10']:['P2','P3','P5','P6','P8','P9','P10'],
 focus:specialty?['Unusual club/shot pairing: use a matched personal or coach-reviewed reference; no automatic ideal is assumed.']:[...focus,lengthNote],
 viewNote:p.view==='Face-on'?'Use projected lateral motion, stance and visible shoulder/shaft lines. These are not 3D turn angles.':'Use the visible torso, arm and shaft lines. Perspective and camera alignment materially affect the comparison.',
 note:short?'The Top marker means the actual turnaround, even for a compact shot. Unreached positions are not faults.':'The top is the actual turnaround; no exact body shape or numeric angle is implied.'
 };
}
export function coverageMatrix(){return clubs.flatMap(club=>shots.flatMap(shot=>views.flatMap(view=>hands.map(handed=>scenarioFor({club,shot,view,handed})!))));}

/** An explicit pin for one chosen local exemplar. Targets are editable user
 * practice bands, never population or coach-approved ranges. */
export type ReferencePin={kind:'personal-exemplar';id:string;version:1;contextKey:string;sourceLabel:string;capture:'single-camera-2d';verification:'unvalidated';sampleCount:1;aspect:number;positionCount:number;metricCount:number;modified:boolean};
export function validReferencePin(v:unknown,p:ScenarioContext):v is ReferencePin{
 if(!v||typeof v!=='object'||Array.isArray(v))return false;
 const x=v as ReferencePin,keys=['kind','id','version','contextKey','sourceLabel','capture','verification','sampleCount','aspect','positionCount','metricCount','modified'];
 return Object.keys(x).length===keys.length&&Object.keys(x).every(k=>keys.includes(k))&&x.kind==='personal-exemplar'&&x.version===1&&x.capture==='single-camera-2d'&&x.verification==='unvalidated'&&x.sampleCount===1&&x.contextKey===contextKey(p)&&typeof x.id==='string'&&/^[a-zA-Z0-9-]{8,100}$/.test(x.id)&&typeof x.sourceLabel==='string'&&x.sourceLabel.length>0&&x.sourceLabel.length<=180&&Number.isFinite(x.aspect)&&x.aspect>=.05&&x.aspect<=20&&Number.isInteger(x.positionCount)&&x.positionCount>=1&&x.positionCount<=10&&Number.isInteger(x.metricCount)&&x.metricCount>=1&&x.metricCount<=60&&typeof x.modified==='boolean';
}
export function compatiblePins(a:Profile,b:Profile){
 if(!a.referencePin&&!b.referencePin)return true;
 return !!a.referencePin&&!!b.referencePin&&a.referencePin.id===b.referencePin.id&&a.referencePin.version===b.referencePin.version&&a.referencePin.aspect===b.referencePin.aspect;
}

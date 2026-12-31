import test from 'node:test';
import assert from 'node:assert/strict';
import {scenarioFor,coverageMatrix,contextKey,validReferencePin,compatiblePins} from './.test/scenarioCatalog.js';
import {buildPersonalProfile} from './.test/personalReference.js';
import {defaultProfile,evaluate} from './.test/coaching.js';
import {isProfile,readLibrary,encodeLibrary} from './.test/referenceProfiles.js';
import {comparable} from './.test/review.js';
import {parseSession} from './.test/session.js';
const profile=defaultProfile('9-iron','Half swing','Face-on','Right');
const pt=(x,y,c=1)=>({x,y,confidence:c});
const base={nose:pt(.5,.2),left_shoulder:pt(.42,.32),right_shoulder:pt(.58,.32),left_hip:pt(.44,.56),right_hip:pt(.56,.56),left_elbow:pt(.39,.43),left_wrist:pt(.38,.54),grip:pt(.38,.54),clubhead:pt(.52,.91),left_ankle:pt(.36,.9),right_ankle:pt(.64,.9)};
const top={...base,left_elbow:pt(.38,.28),left_wrist:pt(.32,.18),grip:pt(.32,.18),clubhead:pt(.54,.12)};
const impact={...base,grip:pt(.48,.53),clubhead:pt(.57,.91)};
const input={primary:profile,reference:{...profile},primaryAspect:1.25,referenceAspect:1.25,marks:{Address:0,Top:.4,Impact:.8},details:{},poseAt:t=>t===0?base:t===.4?top:impact,sourceLabel:'reference.mp4',id:'personal-001',presentationClock:true};
test('336 unique exact scenario identities across every listed club, shot, view and hand',()=>{
 const rows=coverageMatrix();
 assert.equal(rows.length,336);assert.equal(new Set(rows.map(r=>r.id)).size,336);
 assert.ok(rows.every(r=>r.numericTargets===0&&r.verification==='unvalidated'&&r.capture==='single-camera-2d'));
 assert.ok(rows.some(r=>r.context.club==='9-iron'));assert.ok(rows.some(r=>r.context.club==='8-iron'));
 assert.equal(scenarioFor({...profile,club:'Putter'}),null);
});
test('compact and specialty scenarios avoid full-swing or cross-view assumptions',()=>{
 const chip=scenarioFor({...profile,club:'Sand wedge',shot:'Chip'});
 assert(!chip.optional.includes('P3'));assert(chip.core.includes('P4'));
 assert.equal(scenarioFor({...profile,club:'Driver',shot:'Chip'}).status,'specialty-review');
 assert.notEqual(scenarioFor(profile).viewNote,scenarioFor({...profile,view:'Down the line'}).viewNote);
 assert.notEqual(contextKey(profile),contextKey({...profile,club:'8-iron'}));
});
test('single exemplar creates only eligible positional measurements, flags off',()=>{
 const r=buildPersonalProfile(input);
 assert.ok(r.profile);const p=r.profile;
 assert.equal(r.positionCount,3);assert(p.positionTargets.P4.shaftTarget>=0);
 assert.equal(p.enabled,false);assert.equal(p.gradeScope,'checkpoint-only');assert.equal(p.referencePin.sampleCount,1);
 assert.equal(p.positionTargets.P1.stanceTolerance,.15);
 assert.equal(p.positionTargets.P4.stanceTarget,undefined);assert.equal(p.positionTargets.P4.headMax,undefined);
 assert.equal(p.positionTargets.P5,undefined);assert(isProfile(p));
 assert(validReferencePin(p.referencePin,profile));
});
test('mismatched geometry, club, view, hand, legacy clock and unmarked/empty observations fail closed',()=>{
 for(const x of [{reference:{...profile,club:'8-iron'}},{reference:{...profile,view:'Down the line'}},{reference:{...profile,handed:'Left'}},{referenceAspect:1.4},{presentationClock:false},{marks:{Address:0,Impact:.8}},{poseAt:()=>({})}]){
  assert.equal(buildPersonalProfile({...input,...x}).profile,null);
 }
 const partial=buildPersonalProfile({...input,poseAt:t=>t===.4?{left_shoulder:top.left_shoulder,left_wrist:top.left_wrist}:{}});
 assert.equal(partial.metricCount,1);assert.equal(partial.profile.positionTargets.P4.shaftTarget,undefined);
});
test('personal flags only at exact explicitly configured checkpoints, not geometry-mismatched or motion frames',()=>{
 const p={...buildPersonalProfile(input).profile,enabled:true};
 const at=(phase,position,aspect=1.25)=>evaluate(top,base,phase,p,aspect,position);
 assert.equal(at('Top','P4').find(r=>r.id==='shaft').state,'good');
 assert.equal(at('Top','P4').find(r=>r.id==='head').state,'info');
 assert.equal(at('Backswing',undefined).find(r=>r.id==='shaft').state,'info');
 assert.equal(at('Top','P4',1.3).find(r=>r.id==='shaft').state,'info');
 const changed={...top,clubhead:pt(.32,.7)};
 assert.equal(evaluate(changed,base,'Top',p,1.25,'P4').find(r=>r.id==='shaft').state,'bad');
});
test('pin survives library/session and protects context; history comparison requires same pin and scope',()=>{
 const p=buildPersonalProfile(input).profile;
 const key=contextKey(p),obj={[key]:{profile:p,note:'Example',updated:'2026-12-30'}};
 assert.deepEqual(readLibrary(encodeLibrary(obj)),obj);
 assert.equal(isProfile({...p,club:'8-iron'}),false);
 assert.equal(isProfile({...p,gradeScope:undefined}),false);
 assert.equal(isProfile({...p,referencePin:{...p.referencePin,verification:'coach-approved'}}),false);
 assert.equal(compatiblePins(p,{...p,referencePin:{...p.referencePin,id:'different-001'}}),false);
 const rev={id:'a',created:'',videoName:'test',profile:p,evidencePolicy:'frame-matched-v2',snapshots:[],mode:'Hybrid',aspect:1.25};
 assert.equal(comparable(rev,{...rev,id:'b'}),true);
 assert.equal(comparable(rev,{...rev,profile:{...p,referencePin:{...p.referencePin,id:'different-001'}}}),false);
 const clip={name:'a.mp4',size:100,duration:1,aspect:1.25};
 const session={schema:6,clubProofs:{},poseMeta:null,video:{...clip,fps:30,annotationClock:'presentation',frameIndex:null,fingerprint:null},profile:p,profiles:{},marks:{},detailMarks:{},manual:{},drawings:{},guides:[],frames:[],clubFrames:[],analysisMode:'Hybrid'};
 assert.deepEqual(parseSession(session,clip).profile.referencePin,p.referencePin);
 assert.equal(parseSession({...session,schema:5,profile},clip).schema,6);
});

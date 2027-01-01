import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultProfile,evaluate,phaseAt,nearest,verticalAngle,jointAngle,suggestTop} from './.test/coaching.js';
const p=(x,y,confidence=1)=>({x,y,confidence});
const base={nose:p(.5,.2),left_shoulder:p(.4,.35),right_shoulder:p(.6,.35),left_hip:p(.45,.65),right_hip:p(.55,.65)};
const marks={Address:0,Top:1,Impact:2,Finish:3};
test('unmarked and out-of-order checkpoint sequences suppress phase classification',()=>{assert.equal(phaseAt(1,{}),'Unmarked');assert.equal(phaseAt(1,{Address:1,Top:.5,Impact:2}),'Unmarked');assert.equal(phaseAt(1,marks),'Top');assert.equal(phaseAt(1.5,marks),'Downswing')});
test('targets are opt-in, missing references are not flagged',()=>{let profile=defaultProfile(); assert.equal(evaluate(base,base,'Top',profile,1)[0].state,'info');profile.enabled=true;assert.equal(evaluate(base,{},'Top',profile,1)[0].state,'unknown');assert.equal(evaluate(base,base,'Unmarked',profile,1)[0].state,'info')});
test('positive and negative flags follow configured target, in image proportions',()=>{let profile={...defaultProfile(),enabled:true};assert.equal(evaluate(base,base,'Top',profile,1)[0].state,'good');assert.equal(evaluate({...base,nose:p(.6,.2)},base,'Top',profile,1)[0].state,'bad');assert.equal(evaluate({...base,nose:p(.565,.2)},base,'Top',profile,1)[0].state,'warn')});
test('low confidence and unavailable rotations never get a numeric coaching grade',()=>{const rows=evaluate({...base,nose:p(.8,.2,.4)},base,'Top',{...defaultProfile(),enabled:true},1);assert.equal(rows[0].state,'unknown');assert.equal(rows.find(r=>r.id==='hip').state,'unknown');assert.equal(rows.find(r=>r.id==='shoulder').state,'unknown')});
test('shaft uses manually drawn geometry, optional impact target only',()=>{const pose={...base,grip:p(.5,.4),clubhead:p(.5,.8)};let profile={...defaultProfile(),enabled:true,shaftTarget:0};assert.equal(evaluate(pose,base,'Impact',profile,1)[2].state,'good');assert.equal(evaluate(pose,base,'Top',profile,1)[2].state,'info');assert.equal(evaluate(base,base,'Impact',profile,1)[2].state,'unknown')});
test('time matching rejects distant frames',()=>{const frames=[{t:0,pose:base},{t:1,pose:base}];assert.equal(nearest(frames,.5),undefined);assert.equal(nearest(frames,1.03).t,1)});
test('geometry accounts for video aspect ratio',()=>{assert.ok(Math.abs(verticalAngle(p(0,0),p(.5,1),2)-45)<1e-8);assert.equal(jointAngle(p(0,0),p(0,1),p(1,1),2),90)});
test('top candidate requires address and impact and three reliable samples',()=>{const frames=[.2,.4,.6].map((t,i)=>({t,pose:{left_wrist:p(.4,[.5,.2,.4][i]),right_wrist:p(.5,[.5,.2,.4][i])}}));assert.equal(suggestTop(frames,{Address:0,Impact:1}),.4);assert.equal(suggestTop(frames,{}),undefined)});

import {proposeCheckpoints,canMark} from './.test/checkpoints.js';
import {checkpointsReviewed,practicePriorities,comparable,compareSnapshots,parseHistory} from './.test/review.js';
function swingFrames(){
 const anchors=[[0,.6],[.3,.6],[1.1,.15],[1.5,.6],[2.1,.2],[2.6,.2]];
 const result=[];
 for(let i=0;i<=78;i++){
  const t=i/30;let j=1;while(j<anchors.length-1&&t>anchors[j][0])j++;
  const [a,ya]=anchors[j-1],[b,yb]=anchors[j],y=ya+(yb-ya)*(t-a)/(b-a);
  result.push({t,pose:{...base,left_wrist:p(.48,y),right_wrist:p(.52,y)}});
 }
 return result;
}
test('candidate phases on a clean synthetic wrist trajectory are ordered and tentative',()=>{
 const r=proposeCheckpoints(swingFrames(),{},1,'Full swing');
 assert.deepEqual(r.candidates.map(c=>c.phase),['Address','Top','Impact','Finish']);
 assert.ok(r.candidates.every(c=>c.quality==='tentative'));
 assert.ok(r.candidates.every((c,i)=>i===0||c.t>r.candidates[i-1].t));
 assert.ok(Math.abs(r.candidates[1].t-1.1)<.13);
 assert.match(r.candidates[2].evidence,/ball contact is not detected/);
});
test('candidate engine abstains on still clips, low coverage and unsupported shots',()=>{
 const frames=swingFrames();
 assert.equal(proposeCheckpoints(frames.map(f=>({...f,pose:{...base,left_wrist:p(.48,.6),right_wrist:p(.52,.6)}})),{},1,'Full swing').candidates.length,0);
 assert.equal(proposeCheckpoints(frames.map(f=>({...f,pose:{...f.pose,left_wrist:p(.48,.6,.2)}})),{},1,'Full swing').candidates.length,0);
 assert.equal(proposeCheckpoints(frames,{},1,'Chip').candidates.length,0);
});
test('candidate engine respects existing manual marks and rejects invalid mark ordering',()=>{
 const r=proposeCheckpoints(swingFrames(),{Address:.2,Impact:1.5},1,'Full swing');
 assert.ok(r.candidates.some(c=>c.phase==='Top'));
 assert.ok(r.candidates.every(c=>c.phase!=='Address'&&c.phase!=='Impact'));
 assert.equal(canMark({Address:.2,Impact:1.5},'Top',1.1),true);
 assert.equal(canMark({Address:.2,Impact:1.5},'Top',1.6),false);
});
test('candidate engine cannot cross a major tracking gap',()=>{
 const r=proposeCheckpoints(swingFrames().filter(f=>f.t<.8||f.t>1.4),{Address:.2,Impact:1.5},1,'Full swing');
 assert.equal(r.candidates.length,0);
});
test('checkpoint summaries require ordered confirmations and prioritize unique issues',()=>{
 const profile={...defaultProfile(),enabled:true};
 const poseAt=t=>t===0?base:{...base,nose:p(.8,.2)};
 assert.deepEqual(checkpointsReviewed({},poseAt,profile,1),[]);
 const s=checkpointsReviewed(marks,poseAt,profile,1);
 assert.deepEqual(s.map(x=>x.phase),['Top','Impact']);
 assert.equal(practicePriorities(s)[0].feedback.id,'head');
 assert.equal(practicePriorities(s).filter(x=>x.feedback.id==='head').length,1);
});
test('history comparisons require matching conditions and do not compare unavailable values',()=>{
 const profile={...defaultProfile(),enabled:true};
 const snapshots=checkpointsReviewed(marks,()=>base,profile,1);
 const a={id:'a',created:'2026-01-01',videoName:'clip.mp4',profile,snapshots,mode:'Hybrid',aspect:1};
 assert.equal(comparable(a,{...a,id:'b'}),true);
 assert.equal(comparable(a,{...a,profile:{...profile,club:'Driver'}}),false);
 assert.equal(comparable(a,{...a,aspect:2}),false);
 assert.equal(comparable(a,{...a,mode:'Manual'}),false);
 assert.equal(compareSnapshots(snapshots,snapshots).length,10);
 assert.equal(parseHistory(JSON.stringify([a])).length,1);
 assert.deepEqual(parseHistory('invalid JSON'),[]);
});

test('optional hip and elbow feedback are explicit and phase-sensitive',()=>{
 const profile={...defaultProfile(),enabled:true,hipMax:.1,topElbowTarget:90,elbowTolerance:5};
 const pose={...base,left_elbow:p(.4,.5),left_wrist:p(.55,.5),left_hip:p(.65,.65),right_hip:p(.75,.65)};
 const top=evaluate(pose,base,'Top',profile,1);
 assert.equal(top.find(r=>r.id==='hipdrift').state,'bad');
 assert.equal(top.find(r=>r.id==='elbow').state,'good');
 assert.equal(top.find(r=>r.id==='shouldertilt').state,'info');
 const impact=evaluate(pose,base,'Impact',profile,1);
 assert.equal(impact.find(r=>r.id==='elbow').state,'info');
 assert.equal(evaluate(pose,base,'Top',{...profile,handed:'Left'},1).find(r=>r.id==='elbow').state,'unknown');
});

import {makeAlignment,mapTime,compareTiming} from './.test/alignment.js';
import {matchPatch,trackClubPair} from './.test/clubTrack.js';
test('phase alignment maps exact checkpoints and interpolates unequal segment timing',()=>{
 const a=makeAlignment({Address:.5,Top:1.5,Impact:2,Finish:3},{Address:.2,Top:2.2,Impact:3.2,Finish:4.2},4,5);
 assert.ok(a);
 assert.ok(Math.abs(mapTime(1,a).time-1.2)<1e-9);
 assert.ok(Math.abs(mapTime(1.5,a).time-2.2)<1e-9);
 assert.ok(Math.abs(mapTime(1.75,a).time-2.7)<1e-9);
 assert.equal(mapTime(1.75,a).rate,2);
 assert.equal(mapTime(-3,a).time,.2);
 assert.equal(mapTime(20,a).time,4.2);
 assert.deepEqual(compareTiming(a).map(s=>s.primary),[1,.5,1]);
});
test('alignment rejects missing, unordered and out-of-range checkpoints; finish is optional',()=>{
 assert.equal(makeAlignment({Address:0,Top:1},{Address:0,Top:1,Impact:2},3,3),null);
 assert.equal(makeAlignment({Address:0,Top:2,Impact:1},{Address:0,Top:1,Impact:2},3,3),null);
 assert.equal(makeAlignment({Address:0,Top:1,Impact:20},{Address:0,Top:1,Impact:2},3,3),null);
 const a=makeAlignment({Address:0,Top:1,Impact:2,Finish:3},{Address:0,Top:1.5,Impact:2.5},3,3);
 assert.ok(a);assert.equal(a.end,2);assert.equal(a.anchors.length,3);
});
function imageWithPatterns(positions){
 const width=100,height=80,pixels=new Uint8Array(width*height).fill(100);
 for(const {x,y,seed} of positions){
  let state=seed;
  for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){state=(Math.imul(state,1664525)+1013904223)>>>0;pixels[(y+dy)*width+x+dx]=state>>>24;}
 }
 return {width,height,pixels};
}
test('seeded club pair follows distinct translated patches and checks round-trip consistency',()=>{
 const prev=imageWithPatterns([{x:24,y:25,seed:1},{x:63,y:50,seed:2}]);
 const next=imageWithPatterns([{x:29,y:22,seed:1},{x:68,y:47,seed:2}]);
 const result=trackClubPair(prev,next,{grip:{x:24,y:25},clubhead:{x:63,y:50}},12);
 assert.deepEqual(result?.pair,{grip:{x:29,y:22},clubhead:{x:68,y:47}});
 assert.ok(result.score>.99);
});
test('seeded patch tracking abstains for textureless, ambiguous, or lost points',()=>{
 const blank=imageWithPatterns([]),prev=imageWithPatterns([{x:24,y:25,seed:1},{x:63,y:50,seed:2}]);
 assert.equal(matchPatch(blank,blank,{x:24,y:25}),null);
 const dup=imageWithPatterns([{x:18,y:25,seed:1},{x:35,y:25,seed:1}]);
 assert.equal(matchPatch(prev,dup,{x:24,y:25},14),null);
 assert.equal(trackClubPair(prev,imageWithPatterns([{x:29,y:22,seed:1}]),{grip:{x:24,y:25},clubhead:{x:63,y:50}},12),null);
});

import {profileKey,isProfile,readLibrary,encodeLibrary} from './.test/referenceProfiles.js';
test('checkpoint-specific target overrides apply only at their intended phase',()=>{
 const profile={...defaultProfile(),enabled:true,headMax:.3,topHeadMax:.05,impactHeadMax:.3};
 const pose={...base,nose:p(.54,.2)};
 assert.equal(evaluate(pose,base,'Top',profile,1)[0].state,'bad');
 assert.equal(evaluate(pose,base,'Impact',profile,1)[0].state,'good');
 assert.equal(evaluate(pose,base,'Downswing',profile,1)[0].state,'good');
});
test('reference library keeps keyed configurations and rejects invalid imported target values',()=>{
 const p={...defaultProfile(),topHeadMax:.1,impactTorsoMax:10},k=profileKey(p);
 assert.ok(isProfile(p));assert.equal(isProfile({...p,topHeadMax:-1}),false);
 assert.equal(isProfile({...p,club:'unknown'}),false);
 const obj={[k]:{profile:p,note:'User-selected reference',updated:'2026-12-30'}};
 assert.deepEqual(readLibrary(encodeLibrary(obj)),obj);
 assert.deepEqual(readLibrary(encodeLibrary({bad:obj[k]})),{});
 assert.deepEqual(readLibrary(encodeLibrary({[k]:{...obj[k],profile:{...p,shaftTarget:999}}})),{});
});

import {positions,positionAt,canSetPosition,validPositionMarks,proposeIntermediate} from './.test/positions.js';
import {positiveHighlights,recurringIssues} from './.test/review.js';
import {validPositionTargets} from './.test/referenceProfiles.js';
test('detailed P1–P10 checkpoints must fit the confirmed chronological sequence',()=>{
 const details={P2:.4,P3:.8,P5:1.3,P6:1.7,P8:2.2,P9:2.7};
 assert.equal(validPositionMarks(marks,details,3),true);
 assert.equal(canSetPosition(marks,details,'P6',1.2),false);
 assert.equal(canSetPosition(marks,details,'P4',.6),false);
 assert.equal(positionAt(1.72,marks,details),'P6');
 assert.equal(positionAt(2.50,marks,details),undefined);
 assert.equal(validPositionMarks(marks,{P3:1.1}),false);
 assert.equal(positionAt(1,marks,{P3:1.1}),undefined);
});
function detailedTrajectory(){
 const frames=[];
 for(let i=0;i<=60;i++){
  const t=i/20,g=t<1?0:t<2?1:2;
  const shaftAt=[.3,1.65,2.25][g],armAt=[.7,1.25,2.75][g];
  const dy=(cross)=>Math.max(-.18,Math.min(.18,(cross-t)*.40));
  frames.push({t,pose:{...base,grip:p(.3,.4),clubhead:p(.55,.4+dy(shaftAt)),left_wrist:p(.65,.35+dy(armAt))}});
 }
 return frames;
}
test('intermediate candidates follow uniquely observed projected arm and shaft crossings',()=>{
 const r=proposeIntermediate(detailedTrajectory(),marks,{},1,'Right','Full swing');
 assert.deepEqual(r.map(c=>c.position),['P2','P3','P5','P6','P8','P9']);
 assert.ok(Math.abs(r[0].t-.3)<.06);
 assert.ok(Math.abs(r[3].t-1.65)<.06);
 assert.ok(r.every(c=>c.evidence.includes('Verify visually')));
});
test('intermediate suggestions reject unsupported shots, tracking gaps and existing marks',()=>{
 const frames=detailedTrajectory();
 assert.deepEqual(proposeIntermediate(frames,marks,{},1,'Right','Chip'),[]);
 const r=proposeIntermediate(frames.filter(f=>f.t<.2||f.t>.4),marks,{P3:.7},1,'Right','Full swing');
 assert.ok(!r.some(c=>c.position==='P2'||c.position==='P3'));
 assert.ok(r.some(c=>c.position==='P6'));
 const low=frames.map(f=>({...f,pose:{...f.pose,grip:p(.3,.4,.1),left_wrist:p(.65,.4,.1)}}));
 assert.deepEqual(proposeIntermediate(low,marks,{},1,'Right','Full swing'),[]);
});
test('specific shaft, arm and forearm-shaft targets grade only a confirmed position',()=>{
 const pose={...base,left_shoulder:p(.3,.4),left_elbow:p(.4,.4),left_wrist:p(.5,.4),grip:p(.5,.4),clubhead:p(.5,.7)};
 const profile={...defaultProfile(),enabled:true,positionTargets:{P6:{shaftTarget:0,shaftTolerance:5,armTarget:0,hingeTarget:90,hingeTolerance:5}}};
 const graded=evaluate(pose,base,'Downswing',profile,1,'P6');
 assert.equal(graded.find(r=>r.id==='shaft').state,'good');
 assert.equal(graded.find(r=>r.id==='arm').state,'good');
 assert.equal(graded.find(r=>r.id==='hinge').state,'good');
 assert.equal(evaluate(pose,base,'Downswing',profile,1).find(r=>r.id==='hinge').state,'info');
 assert.equal(evaluate({...pose,clubhead:p(.5,.7,.1)},base,'Downswing',profile,1,'P6').find(r=>r.id==='hinge').state,'unknown');
 assert.equal(evaluate(pose,base,'Downswing',{...profile,enabled:false},1,'P6').find(r=>r.id==='shaft').state,'info');
});
test('detailed snapshots include only confirmed marks and positive highlights',()=>{
 const profile={...defaultProfile(),enabled:true};
 const s=checkpointsReviewed(marks,()=>base,profile,1,{P2:.4,P6:1.7});
 assert.deepEqual(s.map(x=>x.position),['P1','P2','P4','P6','P7','P10']);
 assert.ok(positiveHighlights(s).some(x=>x.name==='Projected head movement'&&x.good===4));
 assert.deepEqual(checkpointsReviewed(marks,()=>base,profile,1,{P2:1.2}),[]);
});
test('recurring issues count distinct matching clips, not repeated saves or multiple frames',()=>{
 const profile={...defaultProfile(),enabled:true};
 const snapshots=checkpointsReviewed(marks,t=>t===0?base:{...base,nose:p(.85,.2)},profile,1,{P2:.4,P6:1.7});
 const a={id:'current',created:'',videoName:'current.mp4',profile,snapshots,mode:'Hybrid',aspect:1};
 const old={...a,id:'old',videoName:'prior.mp4'};
 const repeats=recurringIssues(a,[old,{...old,id:'duplicate'},{...a,id:'saved-current'},{...old,id:'wrong',videoName:'wrong.mp4',profile:{...profile,club:'Driver'}}]);
 assert.deepEqual(repeats.find(r=>r.name==='Projected head movement'),{name:'Projected head movement',flagged:2,observed:2});
});
test('reference validation rejects unknown position keys and out-of-range hinge targets',()=>{
 assert.equal(validPositionTargets({P2:{shaftTarget:90,hingeTarget:120}}),true);
 assert.equal(validPositionTargets({P11:{shaftTarget:90}}),false);
 assert.equal(validPositionTargets({P6:{hingeTarget:181}}),false);
 assert.equal(validPositionTargets({P6:{madeUp:1}}),false);
 const a={...defaultProfile(),positionTargets:{P2:{shaftTarget:90}}};
 assert.ok(isProfile(a));
});
test('alignment optionally uses shared detailed checkpoints without inventing unshared positions',()=>{
 const a=makeAlignment(marks,{Address:0,Top:2,Impact:3,Finish:4},3,4,{P2:.4,P3:.7,P6:1.6},{P2:.8,P6:2.8,P8:3.4});
 assert.ok(a);
 assert.deepEqual(a.anchors.map(x=>x.name),['Address','P2','Top','P6','Impact','Finish']);
 assert.equal(mapTime(.4,a).time,.8);
 assert.equal(mapTime(1.6,a).time,2.8);
});

import {contextCue,drillFor,recordedTempo,sources} from './.test/coachCues.js';
test('contextual coaching separates driver setup, wedge distance control and iron contact',()=>{
 assert.equal(contextCue({...defaultProfile(),club:'Driver'},'P1').references[0],'driver');
 assert.equal(contextCue({...defaultProfile(),club:'Pitching wedge',shot:'Half swing'},'P4').references[0],'wedge');
 assert.equal(contextCue(defaultProfile(),'P7').references[0],'irons');
 const drill=drillFor('hinge',{...defaultProfile(),club:'Sand wedge',shot:'Half swing'},'P6');
 assert.ok(drill.references.includes('wedge'));
 assert.ok(drill.steps.every(Boolean));
 assert.ok(drill.references.every(r=>sources[r].url.startsWith('https://')));
});
test('recorded tempo uses confirmed timing without imposing a target',()=>{
 assert.deepEqual(recordedTempo({Address:.25,Top:1.25,Impact:1.5}),{backswing:1,downswing:.25,ratio:4});
 assert.equal(recordedTempo({Address:0,Top:1}),null);
 assert.equal(recordedTempo({Address:1,Top:.5,Impact:2}),null);
});

test('address grades static posture and face-on stance, never tautological zero displacement',()=>{
 const profile={...defaultProfile(),view:'Face-on',enabled:true,positionTargets:{P1:{headMax:.01,torsoMax:1,hipMax:.01,postureTarget:0,stanceTarget:1,stanceTolerance:.05}}};
 const pose={...base,left_ankle:p(.35,.9),right_ankle:p(.65,.9)};
 const result=evaluate(pose,pose,'Address',profile,1,'P1');
 assert.equal(result.find(x=>x.id==='head').state,'info');
 assert.equal(result.find(x=>x.id==='torso').state,'info');
 assert.equal(result.find(x=>x.id==='hipdrift').state,'info');
 assert.equal(result.find(x=>x.id==='posture').state,'good');
 assert.equal(result.find(x=>x.id==='stance').state,'good');
 assert.equal(evaluate(pose,pose,'Address',{...profile,view:'Down the line'},1,'P1').find(x=>x.id==='stance').state,'unknown');
});

import {inspectIntermediate} from './.test/positions.js';
function inspectArm(offsets,times,hand='Right'){
 const frames=offsets.map((dy,i)=>({t:times?.[i]??.2+i*.02,pose:dy===null?{}:{right_shoulder:p(.4,.4),right_wrist:p(.65,.4+dy,.78),left_shoulder:p(.4,.4),left_wrist:p(.65,.4+dy,.82)}}));
 return inspectIntermediate(frames,{Address:0,Top:1},{},1,hand,'Full swing');
}
test('irregular timestamps retain the actual closest observation and weakest point score',()=>{
 const c=inspectArm([.05,.001,-.04],[.122,.158,.19]).items[0];
 assert.equal(c.t,.158);assert.equal(c.spanMs,68);assert.equal(c.minScore,.82);assert.equal(c.offsetDegrees,.2);
});
test('left handed swing uses the right shoulder and wrist',()=>{
 assert.equal(inspectArm([.04,0,-.04],undefined,'Left').items[0].minScore,.78);
});
test('missing observation breaks a crossing even inside the old timing tolerance',()=>{
 const r=inspectArm([.07,.03,null,-.02,-.05]);
 assert.equal(r.items.length,0);assert.match(r.skipped.find(x=>x.position==='P3').reason,/Interrupted/);
});
test('rapid reversal cannot masquerade as a unique crossing',()=>{
 const r=inspectArm([.04,0,-.04,0,.04]);
 assert.equal(r.items.length,0);assert.match(r.skipped.find(x=>x.position==='P3').reason,/Multiple/);
});
test('a touch, jitter, a plateau or an isolated pair cannot establish a crossing',()=>{
 for(const ys of [[.05,0,.04],[.001,-.002,.003],[.05,0,0,0,-.05],[.04,-.04]]){
 const ts=ys.length===5?[.1,.18,.26,.34,.42]:undefined;
 assert.equal(inspectArm(ys,ts).items.length,0);
 }
});
test('overlapping times and long gaps withhold suggestions',()=>{
 for(const ts of [[.1,.1,.12],[.1,.12,.23]])assert.equal(inspectArm([.05,0,-.04],ts).items.length,0);
});
test('a reversed grip and clubhead direction blocks only that checkpoint',()=>{
 const frames=detailedTrajectory();frames[6].pose.clubhead=p(.05,.4);
 const r=inspectIntermediate(frames,marks,{},1,'Right','Full swing');
 assert.deepEqual(r.items.map(c=>c.position),['P3','P5','P6','P8','P9']);
});

import {predict,score,referenceTimes} from './.test/CheckpointBenchmark.js';
const benchIndex={timestamps:[0,.02,.045,.1,.15,.16,.17,.25,.33,.43]};
test('benchmark reruns core detector from body observations alone',()=>{
 const times=predict(swingFrames(),[],1,defaultProfile());
 assert.ok(times.P1<times.P4&&times.P4<times.P7&&times.P7<times.P10);
 assert.equal(times.P2,undefined);
});
test('variable frame durations affect milliseconds independently of frame tolerance',()=>{
 const r=score(benchIndex,{P1:0,P4:.1,P7:.33},{P1:.02,P4:.045,P7:.43},[],1);
 assert.equal(r.hits,3);assert.equal(r.rows[3].frames,-1);assert.ok(Math.abs(r.meanAbsoluteMs-175/3)<.001);
});
test('benchmark separates abstentions, false positives and unlabeled predictions',()=>{
 const r=score(benchIndex,{P1:0,P4:.1},{P1:.045,P2:.1,P5:.15},['P2','P8'],1);
 assert.equal(r.missed,1);assert.equal(r.outside,1);assert.equal(r.falseSuggestions,1);assert.equal(r.correctSkips,1);assert.equal(r.unscored,6);assert.equal(r.timed,1);
});
test('zero predictions report no timing statistic',()=>{
 const r=score(benchIndex,{P4:.1},{},[],0);assert.equal(r.meanAbsoluteMs,null);assert.equal(r.missed,1);
});
test('reject invalid tolerance, off-index times and conflicting labels',()=>{
 assert.throws(()=>score(benchIndex,{}, {},[],NaN));
 assert.throws(()=>score(benchIndex,{P1:.04},{},[],0));
 assert.throws(()=>score(benchIndex,{P1:0},{},['P1'],0));
});
test('reference requires independent manual session and matching clock',()=>{
 const s={analysisMode:'Manual',frames:[],clubFrames:[],video:{frameIndex:benchIndex,annotationClock:'presentation'},marks:{Address:0},detailMarks:{}};
 assert.equal(referenceTimes(s,benchIndex).P1,0);
 assert.throws(()=>referenceTimes({...s,frames:swingFrames()},benchIndex));
 assert.throws(()=>referenceTimes(s,{timestamps:[0,.02]}));
 assert.throws(()=>referenceTimes({...s,analysisMode:'Hybrid'},benchIndex));
});
test('exact tolerance distinguishes early, late and exact predictions',()=>{
 const r=score(benchIndex,{P1:.02,P4:.1,P7:.17},{P1:0,P4:.1,P7:.25},[],0);
 assert.equal(r.hits,1);assert.equal(r.rows[0].outcome,'Early');assert.equal(r.rows[6].outcome,'Late');
});

import {summarize,readEntry} from './.test/BenchmarkSet.js';
function sampleEntry(id='a',tolerance=1){
 const index={...benchIndex,duration:.45,nominal_fps:30,variable_rate:true,width:800,height:600,rotation:0,sample_aspect_ratio:'1:1',source:'ffprobe-decoded',start_offset:0};
 return {schema:2,clipId:id.repeat(64),index,frameBase:0,club:'7-iron',view:'Down the line',shot:'Full swing',handed:'Right',assistedSamples:0,bodySamples:10,report:score(index,{P1:0,P4:.1,P7:.25},{P1:.02,P4:.1,P8:.33},['P8'],tolerance)};
}
test('pooling recalculates from decoded rows under one tolerance',()=>{
 const a=sampleEntry('a',0),b=sampleEntry('b',3);
 a.report.hits=1000;b.report.rows[0].ms=5000;
 const [total]=summarize([a,b],'club',1);
 assert.equal(total.clips,2);assert.equal(total.hits,4);assert.equal(total.missed,2);assert.equal(total.falseSuggestions,2);
 assert.equal(total.meanAbsoluteMs,10);assert.equal(total.labeled,6);
 assert.equal(summarize([a,b],'club',0)[0].late,2);
});
test('unequal clip sizes use pooled labeled and paired counts',()=>{
 const b=sampleEntry('b');b.report=score(b.index,{P1:0},{P1:.1},[],1);
 const r=summarize([sampleEntry(),b],'view',1)[0];
 assert.equal(r.hitPercent,50);assert.equal(r.meanAbsoluteMs,40);
});
test('checkpoint grouping retains unscored and absent observations separately',()=>{
 const rows=summarize([sampleEntry()],'position',1);
 assert.equal(rows.length,11);assert.equal(rows[8].falseSuggestions,1);assert.equal(rows[2].unscored,1);
 assert.equal(rows[2].hitPercent,null);assert.equal(rows[7].meanAbsoluteMs,null);
});
test('all comparison dimensions separate distinct settings',()=>{
 const b={...sampleEntry('b'),club:'Driver',shot:'Half swing',handed:'Left',view:'Face-on',assistedSamples:4};
 for(const d of ['club','shot','handed','view','tracking','combination'])assert.equal(summarize([sampleEntry(),b],d,1).length,3);
});
test('duplicate clips rejected across settings and legacy files require re-export',()=>{
 assert.throws(()=>summarize([sampleEntry(),{...sampleEntry(),club:'Driver'}],'club',1),/Duplicate/);
 assert.throws(()=>readEntry({schema:1},1),/Older/);
});
test('invalid or ambiguous exported rows are rejected',()=>{
 for(const mutate of [x=>x.report.rows.pop(),x=>x.report.rows.reverse(),x=>x.report.rows[0].reference=99,x=>x.index.timestamps=[0,0],x=>x.report.rows[0].outcome='Missed',x=>x.clipId='']){
  const x=sampleEntry();mutate(x);assert.throws(()=>readEntry(x,1));
 }
});
test('unlabeled set rejected while explicit negative-only report is allowed',()=>{
 const x=sampleEntry();x.report=score(x.index,{}, {},[],1);assert.throws(()=>readEntry(x,1));
 x.report=score(x.index,{}, {},['P1'],1);const r=summarize([x],'club',1)[0];
 assert.equal(r.correctSkips,1);assert.equal(r.hitPercent,null);
});
test('demonstration reports remain separate from recorded clips',async()=>{
 const {readFileSync}=await import('node:fs');
 const data=[1,2,3].map(i=>JSON.parse(readFileSync(new URL('../examples/benchmark/synthetic-'+i+'.json',import.meta.url),'utf8')));
 const r=summarize(data,'club',1)[0];assert.equal(r.synthetic,true);assert.equal(r.hits,7);assert.equal(r.labeled,9);
 assert.throws(()=>summarize([...data,sampleEntry()],'club',1),/synthetic/);
});

import {practiceRanking} from './.test/practiceRanking.js';
import {formatReviewReport as rankingReport} from './.test/coachingReport.js';
function rankingClip(id,angle=55){
 const profile={...defaultProfile(),enabled:true,shaftTarget:40,shaftTolerance:5,positionTargets:{P4:{shaftTarget:40,shaftTolerance:5}}};
 const raw=Math.abs(angle-40);
 const row={id:'shaft',name:'Shaft',value:angle.toFixed(1)+'°',target:'40.0° ± 5.0°',confidence:.9,state:raw<=5?'good':raw<=6.25?'warn':'bad',action:'Rehearse',reason:'Flagged',measurement:{value:angle,unit:'degrees'}};
 return {id,created:'2026-12-'+id.padStart(2,'0'),videoName:id+'.mp4',profile,mode:'Hybrid',aspect:1,clipIdentity:{size:123,fingerprint:{digest:id.padStart(64,'0'),algorithm:'sampled-sha256-v1'}},snapshots:[{position:'P7',phase:'Impact',t:1,feedback:[row]}]};
}
test('repeat requires identical position, target, context and reliable numeric input',()=>{
 const c=rankingClip('1');
 for(const mutate of [r=>Object.assign(r.snapshots[0],{position:'P4',phase:'Top'}),r=>r.profile.club='Driver',r=>r.snapshots[0].feedback[0].target='different',r=>r.snapshots[0].feedback[0].confidence=.4,r=>delete r.snapshots[0].feedback[0].measurement]){
  const old=rankingClip('2');mutate(old);assert.equal(practiceRanking(c,[old]).patterns.length,0);
 }
});
test('renamed copies and duplicate saves cannot establish a repeat',()=>{
 const c=rankingClip('1'),old=rankingClip('2'),copy={...c,id:'copy',videoName:'new.mp4'};
 assert.equal(practiceRanking(c,[copy]).patterns.length,0);
 const p=practiceRanking(c,[copy,old,{...old,id:'other'}]).ranked[0];
 assert.equal(p.observed,2);assert.equal(p.pattern,'repeated');
});
test('newest five comparable recordings only and newest save per recording',()=>{
 const history=[1,2,3,4,5,6].map(n=>rankingClip(String(n),n===1?20:55));
 const r=practiceRanking(rankingClip('7'),history).ranked[0];
 assert.equal(r.observed,6);assert.equal(r.pattern,'repeated');
 const update={...rankingClip('6',40),id:'latest',created:'2026-12-31'};
 assert.equal(practiceRanking(rankingClip('7'),[...history,update]).ranked[0].repeats,5);
});
test('opposite misses trigger consistency checks in both plan and Markdown',()=>{
 const a=rankingClip('1'),b=rankingClip('2',20);
 const r=practiceRanking(a,[b]).ranked[0];
 assert.equal(r.pattern,'mixed');assert.equal(r.above,1);assert.equal(r.below,1);
 const report=rankingReport(a,'today',undefined,null,[b]);
 assert.match(report,/Check consistency before correcting/);assert.match(report,/1 above and 1 below/);
});
test('recovered checkpoint provides encouragement and no correction',()=>{
 const r=practiceRanking(rankingClip('3',40),[rankingClip('1'),rankingClip('2')]);
 assert.equal(r.ranked.length,0);assert.equal(r.patterns[0].pattern,'recovered');
});
test('repeat wins over isolated red flag and mixed findings come last',()=>{
 const c=rankingClip('1',46);
 c.snapshots[0].feedback.push({...c.snapshots[0].feedback[0],id:'head',state:'bad',measurement:{value:40,unit:'percent_address_torso'},value:'40%'});
 assert.equal(practiceRanking(c,[]).ranked[0].feedback.id,'head');
 assert.equal(practiceRanking(c,[rankingClip('2')]).ranked[0].feedback.id,'shaft');
 assert.equal(practiceRanking(c,[rankingClip('2',20)]).ranked[0].feedback.id,'head');
});
test('disabled targets suppress historical corrections',()=>{
 const c=rankingClip('1');c.profile.enabled=false;
 assert.deepEqual(practiceRanking(c,[rankingClip('2')]),{ranked:[],patterns:[]});
});
test('pattern drills use distinct retests and preserve shot instructions',()=>{
 const profile={...defaultProfile(),club:'Sand wedge',shot:'Half swing'};
 const mixed=drillFor('hinge',profile,'P6','mixed'),repeat=drillFor('hinge',profile,'P6','repeated');
 assert.match(mixed.retest,/alternate/);assert.match(repeat.retest,/next two/);
 assert.ok(mixed.steps.some(s=>s.includes('carry')));assert.ok(repeat.steps.some(s=>s.includes('P6')));
 assert.match(drillFor('stance',profile,'P1').title,/setup/);
});

import {summaryBullets} from './.test/review.js';
test('brief uses graded checkpoints only for praise or corrections, including mixed results',()=>{
 const row=(state,id)=>({state,id,name:id,value:'15°',target:'10°',action:'Check setup.'});
 const samples=[{phase:'Top',feedback:[row('good','arm'),row('unknown','hip'),row('warn','elbow')]},
  {phase:'Impact',feedback:[row('bad','arm'),row('info','tilt')]}];
 const brief=summaryBullets(samples);
 assert.deepEqual(brief.map(x=>x.kind),['keep','work','work']);
 assert.match(brief[0].text,/arm at Top/);
 assert.match(brief[1].text,/arm at Impact.*Check setup/);
 assert.deepEqual(summaryBullets([]),[]);
});
test('brief limits neutral measurements and excludes unavailable results',()=>{
 const samples=checkpointsReviewed({Address:0,Top:1,Impact:2},()=>base,defaultProfile(),1,{});
 const brief=summaryBullets(samples);
 assert.equal(brief.length,2);
 assert.ok(brief.every(item=>item.kind==='neutral'&&!item.text.includes('Address')));
});

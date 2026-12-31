import test from 'node:test';
import assert from 'node:assert/strict';
import {auditPoseTimeline,bodyEvidence,interpolateVisual,summarizeQuality,phaseInput,matchIndexedTime,metaFromResponse} from './.test/poseEvidence.js';
import {resolvePose} from './.test/annotations.js';
import {evaluate,defaultProfile,phaseAt} from './.test/coaching.js';
import {positionAt} from './.test/positions.js';
import {proposeCheckpoints} from './.test/checkpoints.js';
const pt=(x=.2,y=.25,confidence=.9)=>({x,y,confidence});
const f=(t,x=.2,c=.9)=>({t,pose:{nose:pt(x,.25,c)}});
const idx={source:'ffprobe-decoded',timestamps:[0,.016,.033,.05,.067,.12],duration:.15,nominal_fps:60,variable_rate:true,width:160,height:90,rotation:0,sample_aspect_ratio:'1:1',start_offset:0};
const meta={width:160,height:90,rotation:null,timebase:'container-presentation'};
const frames=[f(0),f(.033,.22),f(.067,.24)];
const aspect=16/9;
const audit=(fs=frames,i=idx,m=meta)=>auditPoseTimeline(fs,i,m,aspect);
const at=(t,fs=frames,i=idx,m=meta,clock='presented',est=false,impact)=>bodyEvidence(fs,t,i,audit(fs,i,m),clock,aspect,est,impact);

test('pose audit verifies every sample uniquely corresponds to indexed VFR time',()=>{
 const a=audit();assert.equal(a.state,'indexed');assert.equal(a.matched,3);assert.equal(a.maxDeltaMs,0);
 assert.equal(matchIndexedTime(idx,.0330001),2);assert.equal(matchIndexedTime(idx,.04),null);
});
test('constant shifted or duplicate frame association is rejected without offset guessing',()=>{
 assert.equal(audit(frames.map(x=>({...x,t:x.t+.005}))).state,'clock-conflict');
 assert.equal(audit([f(0),f(.0001),f(.033)]).state,'clock-conflict');
 assert.deepEqual(at(.033,frames.map(x=>({...x,t:x.t+.005}))).measured,{});
});
test('known rotation and non-square sample aspect withhold body evidence',()=>{
 assert.equal(audit(frames,{...idx,rotation:90}).state,'geometry-conflict');
 assert.equal(audit(frames,{...idx,sample_aspect_ratio:'2:1'}).state,'geometry-conflict');
 assert.equal(audit(frames,idx,{...meta,rotation:90}).state,'geometry-conflict');
});
test('sampled and unsampled frame identities do not borrow nearest neighbor',()=>{
 assert.equal(at(.033).measured.nose.x,.22);
 assert.deepEqual(at(.016).measured,{});
 assert.deepEqual(at(.05).measured,{});
 assert.deepEqual(at(.12).measured,{});
});
test('nominal clock, legacy metadata, and approximate timestamps are visual only',()=>{
 for(const result of [at(.033,frames,idx,null),at(.033,frames,idx,{...meta,timebase:'approximate'}),at(.033,frames,idx,meta,'nominal')]){
  assert.deepEqual(result.measured,{});assert.equal(result.evidence.nose.status,'unverified-clock');assert.equal(result.display.nose.x,.22);
 }
 assert.deepEqual(phaseInput(frames,audit(frames,idx,null)),[]);
});
test('no index still matches actual presented PTS but not an approximate index fallback',()=>{
 assert.equal(at(.033,frames,null,meta,'presented').measured.nose.x,.22);
 assert.equal(at(.033,frames,null,meta,'indexed').evidence.nose.status,'unverified-clock');
});
test('short adjacent high-score interpolation is display-only with no fabricated grades',()=>{
 const x=at(.016,frames,idx,meta,'presented',true);
 assert.ok(x.display.nose.x>.2&&x.display.nose.x<.22);
 assert.equal(x.evidence.nose.status,'estimated');assert.deepEqual(x.measured,{});
 assert.equal(evaluate(x.measured,{},'Top',{...defaultProfile(),enabled:true},aspect).find(r=>r.id==='head').state,'unknown');
});
test('do not extrapolate, span a low-score/missing sample, long gap, jump or impact',()=>{
 for(const result of [
  interpolateVisual(frames,.08,aspect),interpolateVisual(frames,-.01,aspect),
  interpolateVisual([f(0),f(.1)],.05,aspect),
  interpolateVisual([f(0),f(.033,.22,.4)],.016,aspect),
  interpolateVisual([f(0),{t:.016,pose:{}},f(.033)],.01,aspect),
  interpolateVisual([f(0),f(.033,.8)],.016,aspect),
  interpolateVisual(frames,.016,aspect,.02)
 ])assert.deepEqual(result,{});
});
test('raw low-score and outside points do not enter measurement or phase input',()=>{
 const data=[f(0,.2,.4),f(.033,1.1),{t:.067,pose:{}}];
 const r=at(0,data);assert.equal(r.evidence.nose.status,'low-score');assert.deepEqual(r.measured,{});assert.equal(r.display.nose.confidence,.4);
 assert.equal(at(.033,data).evidence.nose.status,'outside');assert.deepEqual(phaseInput(data,audit(data)).map(x=>x.pose),[{},{},{}]);
 const coverage=summarizeQuality(data).find(x=>x.joint==='nose');assert.deepEqual(coverage,{joint:'nose',usable:0,low:1,outside:1,missing:1,total:3});
});
test('manual override restores eligible measurement even when body clock conflicts',()=>{
 const data=[f(.003)],manual={'t:33000':{nose:pt(.8,.3,1)}};
 const result=resolvePose('Hybrid',.033,60,'presentation',idx,manual,data,[],{audit:audit(data),clock:'presented',aspect});
 assert.equal(result.pose.nose.x,.8);assert.equal(result.evidence.nose.status,'manual');
 assert.equal(data[0].pose.nose.x,.2);
});
test('assisted seek-time club samples remain visible but not graded',()=>{
 const result=resolvePose('Hybrid',.033,60,'presentation',idx,{},frames,[{t:.033,pose:{grip:pt(),clubhead:pt(.4)}}],{audit:audit(),clock:'presented',aspect});
 assert.equal(result.pose.grip,undefined);assert.equal(result.displayPose.grip.x,.2);
 assert.equal(result.evidence.grip.status,'unverified-clock');
});
test('checkpoint classification can use actual-frame tolerance in high FPS video',()=>{
 const marks={Address:0,Top:.5,Impact:1};
 assert.equal(positionAt(.516,marks,{},.0005),undefined);
 assert.equal(phaseAt(.516,marks,.0005),'Downswing');
 assert.equal(phaseAt(.5,marks,.0005),'Top');
});
test('parse analysis metadata rejects invalid data and preserves explicit approximate timebase',()=>{
 assert.deepEqual(metaFromResponse({width:160,height:90,rotation_metadata:'0',timebase:'approximate'}),{...meta,rotation:0,timebase:'approximate'});
 assert.equal(metaFromResponse({width:0,height:90,timebase:'container-presentation'}),null);
 assert.equal(metaFromResponse({width:160,height:90,rotation_metadata:'bad',timebase:'container-presentation'}),null);
});
test('ambiguous separate complete swings are not silently selected',()=>{
 const trajectory=()=>{const anchors=[[0,.6],[.3,.6],[1.1,.15],[1.5,.6],[2.1,.2],[2.6,.2]],res=[];for(let i=0;i<=78;i++){const t=i/30;let j=1;while(j<anchors.length-1&&t>anchors[j][0])j++;const [a,ya]=anchors[j-1],[b,yb]=anchors[j],y=ya+(yb-ya)*(t-a)/(b-a);res.push({t,pose:{left_shoulder:pt(.4,.3),right_shoulder:pt(.6,.3),left_hip:pt(.45,.6),right_hip:pt(.55,.6),left_wrist:pt(.48,y),right_wrist:pt(.52,y)}});}return res;};
 const one=trajectory();const r=proposeCheckpoints([...one,...one.map(f=>({...f,t:f.t+3}))],{},1,'Full swing');
 assert.equal(r.candidates.length,0);assert.match(r.message,/More than one plausible/);
});
import {metricEvidence} from './.test/poseEvidence.js';
import {comparable} from './.test/review.js';
test('measurement evidence names current and address inputs and minimum actual model score',()=>{
 const m={status:'measured',score:.83,sampleTime:.033},manual={status:'manual',score:null,sampleTime:0};
 const current={nose:m},base={nose:manual,left_shoulder:manual,right_shoulder:m,left_hip:manual,right_hip:manual};
 const e=metricEvidence('head','Right',current,base,'Top');assert.deepEqual(e.missing,[]);assert.deepEqual(e.sources,['frame-matched model','manual placement']);assert.equal(e.score,.83);
 assert.deepEqual(metricEvidence('head','Right',{},base,'Top').missing,['Current nose']);assert.equal(metricEvidence('hip','Right',current,base,'Top'),null);
});
test('reviews created before evidence policy change cannot silently compare with stronger policy',()=>{
 const a={profile:defaultProfile(),aspect:1,mode:'Hybrid'};
 assert.equal(comparable(a,{...a,evidencePolicy:'frame-matched-v1'}),false);
 assert.equal(comparable({...a,evidencePolicy:'frame-matched-v1'},{...a,evidencePolicy:'frame-matched-v1'}),true);
});
test('presented manual correction is not borrowed from a prior indexed frame',()=>{
 const manual={'t:33000':{nose:pt(.8,.3,1)}};
 const result=resolvePose('Hybrid',.04,60,'presentation',idx,manual,frames,[],{audit:audit(),clock:'presented',aspect});
 assert.equal(result.pose.nose,undefined);assert.equal(result.sources.nose,undefined);
});

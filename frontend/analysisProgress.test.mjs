import test from 'node:test';
import assert from 'node:assert/strict';
import {validAnalysisProgress,describeProgress} from './.test/analysisProgress.js';
const good={id:'abc',state:'running',cancel_requested:false,uploaded_bytes:1024,decoded_frames:20,sampled_frames:8,clip_seconds:.6};
test('progress validates current run and monotonic counter relationships',()=>{assert.ok(validAnalysisProgress(good,'abc'));assert.ok(!validAnalysisProgress(good,'other'));assert.ok(!validAnalysisProgress({...good,sampled_frames:21},'abc'));assert.ok(!validAnalysisProgress({...good,clip_seconds:NaN},'abc'));});
test('progress avoids estimated completion and distinguishes acknowledgement',()=>{assert.match(describeProgress(good,false),/20 decoded · 8 sampled/);assert.match(describeProgress(good,true),/awaiting/);assert.match(describeProgress({...good,cancel_requested:true},true),/acknowledged/);assert.match(describeProgress(null,false),/Waiting/);});

import {setupHint,measurementHint,tooLarge} from './.test/analysisProgress.js';
test('setup lists model and packages separately and handles offline status',()=>{
 const partial={pose_ready:false,model_present:false,missing_pose_packages:['numpy','av']};
 assert.match(setupHint(partial),/pose_landmarker_full.task.*numpy, av/);
 assert.doesNotMatch(setupHint({...partial,model_present:true}),/\.task/);
 assert.equal(setupHint({...partial,pose_ready:true}),'');
 assert.match(setupHint(null),/local server/);
 assert.equal(tooLarge(150*1024*1024),false);
 assert.equal(tooLarge(150*1024*1024+1),true);
});
test('coaching distinguishes missing baseline from unreliable address observations',()=>{
 const missing=['Current nose','Address nose','Address left hip','Address right hip'];
 assert.match(measurementHint('head',missing,false,true,false),/Mark Address.*Current nose/);
 assert.match(measurementHint('head',missing,true,true,false),/Address right hip/);
 assert.match(measurementHint('shaft',['Current grip'],true,true,false),/Grip and Clubhead/);
 assert.match(measurementHint('stance',[],true,false,true),/face-on/);
 assert.match(measurementHint('hip',[],true,true,false),/uncalibrated/);
});

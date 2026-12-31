import test from 'node:test';
import assert from 'node:assert/strict';
import {validAnalysisProgress,describeProgress} from './.test/analysisProgress.js';
const good={id:'abc',state:'running',cancel_requested:false,uploaded_bytes:1024,decoded_frames:20,sampled_frames:8,clip_seconds:.6};
test('progress validates current run and monotonic counter relationships',()=>{assert.ok(validAnalysisProgress(good,'abc'));assert.ok(!validAnalysisProgress(good,'other'));assert.ok(!validAnalysisProgress({...good,sampled_frames:21},'abc'));assert.ok(!validAnalysisProgress({...good,clip_seconds:NaN},'abc'));});
test('progress avoids estimated completion and distinguishes acknowledgement',()=>{assert.match(describeProgress(good,false),/20 decoded · 8 sampled/);assert.match(describeProgress(good,true),/awaiting/);assert.match(describeProgress({...good,cancel_requested:true},true),/acknowledged/);assert.match(describeProgress(null,false),/Waiting/);});

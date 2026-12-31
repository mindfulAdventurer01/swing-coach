import test from 'node:test';
import assert from 'node:assert/strict';
import {makeElapsedAlignment,mapTime} from './.test/alignment.js';
import {checkpointPlan,validateColorCapture,canAnnotateCapture,ghostEligible} from './.test/comparison.js';
test('elapsed comparison shares real time rather than changing tempo',()=>{
 const a=makeElapsedAlignment({Address:.5},{Address:1.25},3,2.5);
 assert.equal(a.start,.5);assert.equal(a.end,1.75);
 assert.equal(mapTime(1,a).time,1.75);assert.equal(mapTime(1,a).rate,1);
 assert.equal(makeElapsedAlignment({}, {Address:0},2,2),null);
 assert.equal(makeElapsedAlignment({Address:2},{Address:0},2,2),null);
});
test('checkpoint sheets preserve order and shared checkpoints without requiring all core marks',()=>{
 const m={Address:0,Top:1,Impact:2}, d={P2:.25,P6:1.75};
 assert.deepEqual(checkpointPlan(m,d,3).map(p=>p.position),['P1','P2','P4','P6','P7']);
 assert.deepEqual(checkpointPlan(m,d,3,{marks:{Address:.1,Impact:2.2},details:{},duration:3}).map(p=>[p.position,p.reference]),[['P1',.1],['P7',2.2]]);
 assert.deepEqual(checkpointPlan(m,{P2:1.1},3),[]);
});
const idx={timestamps:[0,.1,.23],duration:.3,nominal_fps:10,variable_rate:true,width:32,height:16,rotation:0,sample_aspect_ratio:'1:1',source:'ffprobe-decoded',start_offset:0};
const rgb='A'.repeat(32*16*4);
const fixture=()=>({schema:1,source:'ffmpeg-color-index-match-v1',width:32,height:16,index:idx,max_delta_ms:0,matches:[{requested:0,index:0,t:0,exact:true},{requested:.15,index:1,t:.1,exact:false}],frames:[{index:0,t:0,rgb},{index:1,t:.1,rgb}]});
test('color response validated and approximations cannot be annotated',()=>{
 const a=validateColorCapture(fixture(),[0,.15],.3,2,idx);
 assert.equal(canAnnotateCapture(a.matches[0],'presentation'),true);
 assert.equal(canAnnotateCapture(a.matches[1],'presentation'),false);
 assert.equal(canAnnotateCapture(a.matches[0],'nominal'),false);
});
test('forged matches, pixels, geometry and index rejected',()=>{
 for(const mutate of [
  a=>a.matches[1].exact=true,a=>a.matches[1].t=.23,a=>a.matches[1].index=2,a=>a.frames[0].rgb='abc',a=>a.max_delta_ms=.6,a=>a.width=64,a=>a.frames[1].index=0
 ]){const a=fixture();mutate(a);assert.throws(()=>validateColorCapture(a,[0,.15],.3,2,idx));}
 assert.throws(()=>validateColorCapture(fixture(),[0,.15],.3,2,{...idx,timestamps:[0,.11,.23]}));
});
test('ghost appears only on aligned, actually presented, matching geometry frames',()=>{
 assert.equal(ghostEligible(true,.03,1.77,1.77,null,false),true);
 assert.equal(ghostEligible(true,.06,1.77,1.77,true,false),false);
 assert.equal(ghostEligible(true,.03,1.77,1.77,false,false),false);
 assert.equal(ghostEligible(true,.03,1.77,1.77,true,true),false);
 assert.equal(ghostEligible(false,.03,1.77,1.77,true,false),false);
 assert.equal(ghostEligible(true,.03,1.77,.56,true,false),false);
 assert.equal(ghostEligible(true,null,1.77,1.77,true,false),false);
});
import {moviePlan} from './.test/movie.js';
const movie=()=>({index:idx,aspect:2,fps:10,clock:'presentation',speed:1,marks:{P1:0,P4:.15,P7:.23},summary:[{position:'P7',t:.23,status:'bad'}],guides:[{kind:'vertical',points:[{x:.2,y:.5}]}],drawings:{},poseAt:t=>t===.1?{nose:{x:.5,y:.6,confidence:.8},grip:{x:1,y:.2,confidence:.1}}:{}});
test('movie includes exact checkpoint states and eligible joints only',()=>{
 const plan=moviePlan(movie());assert.deepEqual(plan.guides,[['line',.2,0,.2,1]]);
 assert.deepEqual(plan.frames,[[0,[],1,'unknown'],[1,[['dot',.5,.6]],0,'unknown'],[2,[],7,'bad']]);
});
test('movie refuses stale clocks, conflicting marks and unsupported playback settings',()=>{
 for(const change of [{clock:'nominal'},{aspect:1},{speed:.1},{marks:{P1:0,P4:.0001}}])assert.throws(()=>moviePlan({...movie(),...change}));
});

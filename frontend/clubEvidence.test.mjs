import test from 'node:test';
import assert from 'node:assert/strict';
import {readCapture,validClubProofs,clubEligibility,clubFrameKey,trackCapturedFrames,mergeClubTrack,CLUB_CAPTURE_SOURCE} from './.test/clubEvidence.js';
import {auditPoseTimeline} from './.test/poseEvidence.js';
import {resolvePose} from './.test/annotations.js';
import {parseSession} from './.test/session.js';
import {defaultProfile} from './.test/coaching.js';
import {trackClubPair} from './.test/clubTrack.js';
const index={source:'ffprobe-decoded',timestamps:[0,.03,.061,.1,.2],duration:.24,nominal_fps:30,variable_rate:true,width:100,height:80,rotation:0,sample_aspect_ratio:'1:1',start_offset:0};
const aspect=1.25,pt=(x,y,confidence=1)=>({x,y,confidence}),grip=pt(.24,.3125),head=pt(.63,.625),seedKey=clubFrameKey(.03);
const proof={source:CLUB_CAPTURE_SOURCE,method:'seeded-patch',seedKey,seedTime:.03,seedGrip:grip,seedHead:head};
const manual={[seedKey]:{grip,clubhead:head}},frame={t:.061,pose:{grip:pt(.29,.275,.93),clubhead:pt(.68,.5875,.93)}},proofs={[clubFrameKey(frame.t)]:proof};
function image(dx=0,dy=0,swap=false){
 const width=100,height=80,pixels=new Uint8Array(width*height).fill(100);
 for(const [x,y,seed] of [[24+dx,25+dy,swap?2:1],[63+dx,50+dy,swap?1:2]]){
  let state=seed;
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){state=(Math.imul(state,1664525)+1013904223)>>>0;pixels[(y+i)*width+x+j]=state>>>24;}
 }
 return {width,height,pixels};
}
function raw(){
 return {schema:1,source:CLUB_CAPTURE_SOURCE,index,seed_index:1,width:100,height:80,max_delta_ms:.0003,frames:[image(-2,2),image(),image(5,-3),image(7,-4),image(8,-4)].map((im,i)=>({index:i,t:index.timestamps[i],gray:Buffer.from(im.pixels).toString('base64')}))};
}
test('capture verifies independently indexed frames and dimensions, accepts VFR',()=>{
 const c=readCapture(raw(),.0300001,.24,aspect,index);
 assert.equal(c.seedIndex,1);assert.equal(c.frames[2].t,.061);assert.equal(c.frames[2].image.pixels.length,8000);
});
test('capture rejects wrong duration, geometry, timestamp, sequence, pixels and prior index',()=>{
 for(const alter of [r=>r.index={...r.index,rotation:90},r=>r.index={...r.index,duration:3},r=>r.frames[1].t=.031,r=>r.frames.splice(2,1),r=>r.frames[1].gray='AA==',r=>r.max_delta_ms=.501,r=>r.seed_index=2]){
  const r=raw();alter(r);assert.throws(()=>readCapture(r,.03,.24,aspect,index));
 }
 assert.throws(()=>readCapture(raw(),.03,.24,aspect,{...index,timestamps:[0,.03,.062,.1,.2]}));
});
test('actual-index matching and original seed gate provisional measurements',()=>{
 assert.equal(validClubProofs(proofs,index,[frame],'presentation'),true);
 assert.equal(clubEligibility(frame,.061,index,proofs,manual,'presented',aspect),'assisted');
 assert.equal(clubEligibility(frame,.061,index,{},manual,'presented',aspect),'unverified-clock');
 assert.equal(clubEligibility(frame,.06,index,proofs,manual,'presented',aspect),'unverified-clock');
 assert.equal(clubEligibility(frame,.061,index,proofs,manual,'nominal',aspect),'unverified-clock');
 assert.equal(clubEligibility(frame,.061,index,proofs,manual,'presented',1),'geometry-conflict');
 assert.equal(clubEligibility(frame,.061,index,proofs,{},'presented',aspect),'stale-seed');
 assert.equal(clubEligibility(frame,.061,index,proofs,{[seedKey]:{grip:pt(.25,.3125),clubhead:head}},'presented',aspect),'stale-seed');
 assert.equal(validClubProofs(proofs,null,[frame],'presentation'),false);
 assert.equal(validClubProofs(proofs,index,[frame],'nominal'),false);
 assert.equal(validClubProofs(proofs,index,[],'presentation'),false);
});
test('hybrid gates club flags and retains manual overrides; automatic ignores seeded data',()=>{
 const get=(mode,m,clock='presented')=>resolvePose(mode,.061,30,'presentation',index,m,[],[frame],{audit:auditPoseTimeline([],index,null,aspect),clock,aspect,clubProofs:proofs});
 assert.equal(get('Hybrid',manual).pose.grip.x,.29);
 assert.equal(get('Hybrid',manual).evidence.grip.status,'assisted');
 assert.deepEqual(get('Hybrid',{}).pose,{});
 assert.equal(get('Hybrid',{}).evidence.grip.status,'stale-seed');
 assert.deepEqual(get('Automatic',manual).pose,{});
 assert.deepEqual(get('Hybrid',manual,'pending').pose,{});
 const override={...manual,[clubFrameKey(.061)]:{grip:pt(.2,.4)}};
 assert.equal(get('Hybrid',override).pose.grip.x,.2);
 assert.equal(get('Hybrid',override).evidence.grip.status,'manual');
});
test('bidirectional tracking consumes actual captured frames and stops on long frame gap',async()=>{
 const c=readCapture(raw(),.03,.24,aspect,index);
 const output=await trackCapturedFrames(c,seedKey,grip,head,new AbortController().signal,()=>{},async()=>{});
 assert.deepEqual(output.frames.map(f=>f.t),[0,.061,.1]);
 assert.equal(output.frames[1].pose.grip.x,.29);
 assert.match(output.warning,/long frame gap/);
 assert.equal(validClubProofs(output.proofs,index,output.frames,'presentation'),true);
 const ctl=new AbortController();ctl.abort();
 await assert.rejects(trackCapturedFrames(c,seedKey,grip,head,ctl.signal),/cancelled/);
});
test('merge preserves other neighborhoods, clears superseded proofs, preserves failed attempts',()=>{
 const old={t:.2,pose:frame.pose},oldProofs={...proofs,[clubFrameKey(.2)]:proof};
 const merge=mergeClubTrack([frame,old],oldProofs,[frame],{},.03,.05);
 assert.deepEqual(merge.frames,[frame,old]);assert.deepEqual(merge.proofs,{[clubFrameKey(.2)]:proof});
 assert.deepEqual(mergeClubTrack([frame],proofs,[],{},.03,.05),{frames:[frame],proofs});
});
test('session 5 preserves verified provenance, 4 migrates as unverified visual only',()=>{
 const clip={name:'a.mp4',size:100,duration:.24,aspect};
 const session={schema:5,clubProofs:proofs,poseMeta:null,video:{...clip,fps:30,annotationClock:'presentation',frameIndex:index,fingerprint:null},profile:defaultProfile(),profiles:{},marks:{},detailMarks:{},manual,drawings:{},guides:[],frames:[],clubFrames:[frame],analysisMode:'Hybrid'};
 assert.deepEqual(parseSession(session,clip).clubProofs,proofs);
 assert.deepEqual(parseSession({...session,schema:4},clip).clubProofs,{});
 assert.throws(()=>parseSession({...session,clubProofs:{foo:proof}},clip),/club capture proofs/);
});

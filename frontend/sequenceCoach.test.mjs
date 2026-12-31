import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {defaultProfile,bandDistance} from './.test/coaching.js';
import {checkpointsReviewed} from './.test/review.js';
import {sequenceCoach} from './.test/sequenceCoach.js';
import {formatReviewReport} from './.test/coachingReport.js';
import SequencePanel from './.test/SequencePanel.js';
import {drillFor} from './.test/coachCues.js';
import {metricEvidence} from './.test/poseEvidence.js';
const point=(x,y)=>({x,y,confidence:1});
const evidence=()=>({sources:['manual placement'],score:null,missing:[]});
const index={timestamps:[0,.5,.75,1]};
function swing(a=30,b=60){
 const profile={...defaultProfile(),enabled:true,positionTargets:{P6:{shaftTarget:30,shaftTolerance:5},P7:{shaftTarget:40,shaftTolerance:5}}};
 const pose=t=>{
  const r=(t===.75?a:b)*Math.PI/180;
  return {grip:point(.3,.25),clubhead:point(.3+.4*Math.sin(r),.25+.4*Math.cos(r))};
 };
 return {videoName:'test.mp4',mode:'Manual',aspect:1,profile,capture:{clock:'presentation'},snapshots:checkpointsReviewed({Address:0,Top:.5,Impact:1},pose,profile,1,{P6:.75})};
}
const first=r=>sequenceCoach(r,evidence,index).items[0];
test('transition selects later miss with distance beyond band, not distance to center',()=>{
 const x=first(swing());assert.equal(x.focus.position,'P7');assert.equal(x.from.state,'good');assert.equal(x.to.state,'bad');
 assert.match(x.to.reason,/15° above/);assert.match(x.delta,/30° higher/);
 assert.match(first(swing(30,20)).to.reason,/15° below/);
});
test('identical measurements across different bands keep separate results',()=>{
 const x=first(swing(30,30));assert.equal(x.from.state,'good');assert.equal(x.to.state,'bad');assert.match(x.delta,/change/);
});
test('recovery, paired positives and persistent misses choose the proper frame',()=>{
 assert.match(first(swing(60,40)).summary,/P7 met/);
 assert.equal(first(swing(60,40)).focus.position,'P6');
 assert.equal(first(swing(30,40)).focus,null);
 assert.equal(first(swing(60,60)).focus.position,'P6');
});
test('no invented grades with inactive targets, no switch across missing marks',()=>{
 const r=swing();r.profile.enabled=false;
 assert.equal(first(r).focus,null);assert.equal(first(r).from.state,'info');
 r.snapshots.splice(2,1);assert.equal(first(r),undefined);
});
test('weak, missing, nominal and conflicting frame evidence suppress the pair',()=>{
 for(const ev of [undefined,()=>null,()=>({...evidence(),score:.4}),()=>({...evidence(),missing:['Grip']})])assert.equal(sequenceCoach(swing(),ev,index).items.length,0);
 const r=swing();r.capture.clock='nominal';assert.equal(first(r),undefined);
 assert.equal(sequenceCoach(swing(),evidence,{timestamps:[0,.5,.78,1]}).items.length,0);
 const invalid=swing();invalid.snapshots[2].t=.4;assert.equal(first(invalid),undefined);
});
test('actual evidence maps exclude estimated clubhead and require eligible points at both frames',()=>{
 const at={status:'manual',score:null,sampleTime:1},ev=t=>metricEvidence('shaft','Right',{grip:at,clubhead:t===1?{...at,status:'estimated'}:at},{},'Impact');
 assert.equal(sequenceCoach(swing(),ev,index).items.length,0);
});
test('units and near-boundary wording remain explicit',()=>{
 assert.equal(bandDistance(.235,null,.2,true),'3.5 percentage points above the upper limit.');
 assert.equal(bandDistance(45,40,5,false),'');
 assert.match(bandDistance(45.00001,40,5,false),/Less than/);
});
test('rendered sequence and export include positions, time, evidence, retest and direction',()=>{
 const r=swing(),result=sequenceCoach(r,evidence,index);
 const html=renderToStaticMarkup(createElement(SequencePanel,{result,profile:r.profile,disabled:false,hasFocus:false,onFocus:()=>{},onJump:()=>{}}));
 const md=formatReviewReport(r,'today',evidence,index);
 for(const value of [html,md])for(const word of ['P6','P7','0.750 s','manual placement','15° above','Retest P7'])assert.ok(value.includes(word),word);
});
test('release, stance of torso and camera-aware travel rehearsals preserve shot context',()=>{
 const p={...defaultProfile(),club:'Sand wedge',shot:'Half swing'};
 assert.match(drillFor('hinge',p,'P6').title,/release/);
 assert.ok(drillFor('hinge',p,'P6').steps.some(x=>x.includes('carry')));
 assert.match(drillFor('posture',p,'P7').title,/torso/);
 assert.notDeepEqual(drillFor('hipdrift',p,'P7').steps,drillFor('hipdrift',{...p,view:'Face-on'},'P7').steps);
});
import {replay,replayWindow} from './.test/coachReplay.js';
test('replay uses indexed intervals and refuses unmatched or reversed boundaries',()=>{
 const idx={timestamps:[0,.1,.13,.17],duration:.2};
 const r=replayWindow(.1,.13,.2,idx);
 assert.ok(r.start>.1&&r.start<.13&&r.end>.13&&r.end<.17);
 assert.equal(replayWindow(.109,.13,.2,idx),null);
 assert.equal(replayWindow(.17,.13,.2,null),null);
});
test('quarter-speed playback stops at endpoint and restores controls on interruption',async()=>{
 const original=[globalThis.requestAnimationFrame,globalThis.cancelAnimationFrame];
 let tick,done=0;
 globalThis.requestAnimationFrame=cb=>{tick=cb;return 1};globalThis.cancelAnimationFrame=()=>{};
 try{
  class Clip extends EventTarget{
   playbackRate=.5;loop=true;paused=true;seeking=false;currentTime=0;
   pause(){this.paused=true;this.dispatchEvent(new Event('pause'))}
   async play(){this.paused=false}
  }
  const v=new Clip(),range={start:.2,end:.5};
  const cancel=replay(v,range,()=>done++);
  assert.equal(v.playbackRate,.25);assert.equal(v.loop,false);
  v.currentTime=.51;tick();cancel();
  assert.equal(v.currentTime,.5);assert.equal(v.playbackRate,.5);assert.equal(v.loop,true);assert.equal(done,1);
  replay(v,range,()=>done++);v.currentTime=.35;v.pause();tick();
  assert.equal(v.currentTime,.35);assert.equal(v.playbackRate,.5);assert.equal(done,2);
 }finally{[globalThis.requestAnimationFrame,globalThis.cancelAnimationFrame]=original;}
});

function completeSwing(details={P2:.1,P3:.3,P5:.6,P6:.8,P8:1.1,P9:1.3}){
 const r=swing();
 const pose=()=>({grip:point(.3,.25),clubhead:point(.5,.65)});
 r.snapshots=checkpointsReviewed({Address:0,Top:.5,Impact:1,Finish:1.5},pose,r.profile,1,details);
 return r;
}
test('all nine adjacent intervals are available for a fully marked swing',()=>{
 const items=sequenceCoach(completeSwing(),evidence).items.filter(x=>x.metric==='shaft');
 assert.equal(items.length,9);
 for(let i=1;i<=9;i++)assert.ok(items.some(x=>x.from.position==='P'+i&&x.to.position==='P'+(i+1)));
});
test('takeaway and finish work independently of downswing marks',()=>{
 const items=sequenceCoach(completeSwing({P2:.1,P9:1.3}),evidence).items;
 assert.deepEqual(items.map(x=>x.from.position).sort(),['P1','P9']);
});
test('a bad timestamp order across phases invalidates review',()=>{
 const r=completeSwing();const a=r.snapshots[1],b=r.snapshots[2];
 [a.position,b.position]=[b.position,a.position];[a.phase,b.phase]=[b.phase,a.phase];
 assert.equal(sequenceCoach(r,evidence).items.length,0);
});
test('rehearsals respect the phase and metric',()=>{
 const p=swing().profile;
 for(const [pos,word] of [['P2','takeaway'],['P3','backswing'],['P4','backswing'],['P8','finish'],['P10','finish']]){
 const drill=drillFor('hinge',p,pos);
 assert.ok(drill.title.includes(word));assert.ok(drill.steps[0].includes('wrist'));assert.ok(drill.retest.includes(pos));
 }
});
test('all phases appear in the selector and exported review',()=>{
 const r=completeSwing(),result=sequenceCoach(r,evidence);
 const html=renderToStaticMarkup(createElement(SequencePanel,{result,profile:r.profile,onReplay:()=>{}}));
 const report=formatReviewReport(r,'today',evidence);
 for(const name of ['Takeaway','Backswing','Downswing','Follow-through']){
  assert.ok(html.includes('value="'+name+'"'));assert.ok(report.includes('### '+name+' ·'));
 }
 assert.match(html,/¼ speed/);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {findings} from './.test/findings.js';
function swing(shift=0,lean=0){
 const pt=(x,y)=>({x,y,confidence:.98});
 const frames=Array.from({length:58},(_,i)=>{
  const y=.6-.45*Math.min(1,Math.max(0,(i-6)/18),Math.max(0,(35-i)/11))-.4*Math.min(1,Math.max(0,(i-35)/12));
  const dx=i>=30?lean:0;
  return {t:i/30,pose:{nose:pt(.5+(i>=20?shift:0),.22),left_shoulder:pt(.4+dx,.35),right_shoulder:pt(.6+dx,.35),
    left_hip:pt(.45,.65),right_hip:pt(.55,.65),left_wrist:pt(.48,y),right_wrist:pt(.52,y)}};
 });
 return {width:320,height:180,timebase:'container-presentation',frames};
}
test('stable head and posture give two observations without inventing a fault',()=>{
 assert.deepEqual(findings(swing()).map(x=>x.kind),['keep','keep']);
});
test('one priority for several changes, plus mixed results',()=>{
 assert.deepEqual(findings(swing(.12,.13)).map(x=>x.kind),['review','review','focus']);
 assert.deepEqual(findings(swing(.12)).map(x=>x.kind),['keep','review','focus']);
});
test('unreliable subjects, clocks and geometry get recording guidance only',()=>{
 for(const patch of [{quality:{multi_pose_frames:2}},{quality:{identity_uncertain:true}},{frames:[]},{timebase:'approximate'},{rotation_metadata:90}]){
  assert.deepEqual(findings({...swing(),...patch}).map(x=>x.kind),['note']);
 }
 assert.throws(()=>findings({...swing(),frames:[{t:-1,pose:{}}]}));
});
test('missing nose or a single bad frame cannot trigger a head correction',()=>{
 const data=swing();
 data.frames[24].pose.nose.x=.96;
 assert.ok(!findings(data).some(x=>x.kind==='review'));
 for(const frame of data.frames)frame.pose.nose.confidence=.01;
 assert.deepEqual(findings(data).map(x=>x.kind),['keep']);
});
test('a single unreliable setup frame does not become the reference',()=>{
 for(let i=0;i<=6;i++){
  const data=swing();
  const pose=data.frames[i].pose;
  pose.nose.x=.92;
  pose.left_shoulder.x=.8;
  assert.deepEqual(findings(data).map(x=>x.kind),['keep','keep']);
 }
});

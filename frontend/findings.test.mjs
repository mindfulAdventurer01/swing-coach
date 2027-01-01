import {test} from 'node:test';
import assert from 'node:assert/strict';
import {swingReview} from './.test/findings.js';
const findings=data=>swingReview(data).points;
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
 assert.deepEqual(findings(swing()).map(x=>x.kind),['keep','keep','keep']);
});
test('one priority for several changes, plus mixed results',()=>{
 assert.deepEqual(findings(swing(.12,.13)).map(x=>x.kind),['review','keep','review','focus']);
 assert.deepEqual(findings(swing(.12)).map(x=>x.kind),['keep','keep','review','focus']);
});
test('unreliable subjects, clocks and geometry get recording guidance only',()=>{
 for(const patch of [{quality:{multi_pose_frames:2}},{quality:{identity_uncertain:true}},{frames:[]},{timebase:'approximate'},{rotation_metadata:90}]){
  assert.deepEqual(swingReview({...swing(),...patch}).tiles,[]);
  assert.deepEqual(findings({...swing(),...patch}).map(x=>x.kind),['note']);
 }
 assert.throws(()=>findings({...swing(),frames:[{t:-1,pose:{}}]}));
});
test('missing nose or a single bad frame cannot trigger a head correction',()=>{
 const data=swing();
 data.frames[24].pose.nose.x=.96;
 assert.ok(!findings(data).some(x=>x.kind==='review'));
 for(const frame of data.frames)frame.pose.nose.confidence=.01;
 assert.deepEqual(findings(data).map(x=>x.kind),['keep','keep']);
});
test('a single unreliable setup frame does not become the reference',()=>{
 for(let i=0;i<=6;i++){
  const data=swing();
  const pose=data.frames[i].pose;
  pose.nose.x=.92;
  pose.left_shoulder.x=.8;
  assert.deepEqual(findings(data).map(x=>x.kind),['keep','keep','keep']);
 }
});
test('measurements use clip timestamps, setup torso length and view-corrected angles',()=>{
 const data=swing(.12,.13);
 const tiles=swingReview(data).tiles;
 assert.deepEqual(tiles.map(t=>t.value),['0.60 s','0.37 s','71%','0° → 38°','0%']);
 for(const f of data.frames)f.t*=1.2;
 const slower=swingReview(data).tiles;
 assert.equal(slower[1].value,'0.44 s');
 assert.deepEqual(slower.slice(2),tiles.slice(2));
});
test('missing head tracking omits just that tile and true zero values remain visible',()=>{
 const data=swing();
 assert.equal(swingReview(data).tiles[2].value,'0%');
 for(const f of data.frames)delete f.pose.nose;
 assert.deepEqual(swingReview(data).tiles.map(t=>t.label),['Setup to top','Top to return','Torso tilt','Hip shift']);
});

function practice(count=1){
 const data=swing();
 data.frames=Array.from({length:count},(_,i)=>[...data.frames.slice(0,36),data.frames[35]].map((frame,j)=>{
  const pose=structuredClone(frame.pose);
  delete pose.left_wrist;
  return {t:(37*i+j)/30,pose};
 })).flat();
 return data;
}
test('one visible wrist supports rehearsals without inventing impact or address',()=>{
 const result=swingReview(practice());
 assert.equal(result.reps.length,1);
 assert.deepEqual(result.tiles.map(t=>t.label),['Hands high','Hand motion','Torso tilt','Hip shift']);
 assert.equal(result.points[0].kind,'keep');
});
test('several rehearsals retain independent timings, including a pause',()=>{
 const data=practice(6);
 const k=37*3+24;
 data.frames.splice(k,0,...Array(20).fill(data.frames[k]));
 data.frames=data.frames.map((f,i)=>({...f,t:i/30}));
 const {reps}=swingReview(data);
 assert.equal(reps.length,6);
 assert.ok(parseFloat(reps[3].tiles[0].value)>parseFloat(reps[0].tiles[0].value)+.5);
 assert.match(reps[0].points.at(-1).text,/swing 4/);
 assert.ok(reps.every((r,i)=>!i||r.seek>reps[i-1].seek));
});
test('do not join a tracking gap, missing return, low confidence or multiple people',()=>{
 const data=practice();
 assert.equal(swingReview({...data,frames:data.frames.slice(0,27)}).reps,undefined);
 assert.equal(swingReview({...data,quality:{multi_pose_frames:1}}).reps,undefined);
 assert.equal(swingReview({...data,frames:data.frames.filter((_,i)=>i<19||i>27)}).reps,undefined);
 for(const frame of data.frames)frame.pose.right_wrist.confidence=.3;
 assert.equal(swingReview(data).reps,undefined);
});

test('posture stays visible for a moderate angle change with no grade',()=>{
 const [point]=findings(swing(0,.036));
 assert.equal(point.label,'Posture');
 assert.equal(point.kind,'observed');
 assert.match(point.text,/farther from vertical.*0° at setup and 12°/);
});

test('each practice swing compares the two hip-height passes without claiming impact',()=>{
 const data=practice(2);
 for(const [i,frame] of data.frames.entries()){
  const offset=(i<15||i>=66)?.10:0;
  frame.pose.left_shoulder.x+=offset;
  frame.pose.right_shoulder.x+=offset;
 }
 const {reps}=swingReview(data);
 assert.equal(reps.length,2);
 for(const rep of reps){
  assert.equal(rep.points[0].label,'Posture');
  assert.match(rep.points[0].text,/hip height/);
  assert.doesNotMatch(rep.points[0].text,/setup|impact/);
 }
 assert.match(reps[0].points[0].text,/more upright/);
 assert.match(reps[1].points[0].text,/farther from vertical/);
});

test('a single noisy frame cannot change the practice posture observation',()=>{
 const data=practice();
 data.frames[35].pose.left_shoulder.x=.95;
 assert.match(findings(data)[0].text,/similar angle/);
});

test('hip feedback measures projected travel, independently of torso tilt',()=>{
 for(const [dx,kind] of [[0,'keep'],[.03,'observed'],[.06,'review']]){
  for(const data of [practice(),swing()]){
   for(const frame of data.frames.slice(30)){
    for(const joint of ['left_hip','right_hip','left_shoulder','right_shoulder'])frame.pose[joint].x+=dx;
   }
   const {points,tiles}=swingReview(data);
   assert.equal(points[0].kind,'keep');
   assert.equal(points[1].label,'Hips');
   assert.equal(points[1].kind,kind);
   assert.equal(tiles.at(-1).value,Math.round(dx*320/180/.3*100)+'%');
  }
 }
});
test('hip comparison abstains without enough reliable bilateral samples',async()=>{
 const {hipFeedback}=await import('./.test/posture.js');
 const {frames}=swing();
 for(const f of frames.slice(33))delete f.pose.right_hip;
 const tiles=[];
 const point=hipFeedback(frames,1,0,35/30,tiles);
 assert.equal(point.kind,'observed');
 assert.match(point.text,/couldn’t compare/);
 assert.deepEqual(tiles,[]);
});

test('a correction takes priority over general practice timing',()=>{
 const data=practice(3);
 for(const f of data.frames.slice(29,37)){
  f.pose.left_shoulder.x+=.12;
  f.pose.right_shoulder.x+=.12;
 }
 const {reps}=swingReview(data);
 assert.equal(reps[0].points[0].kind,'review');
 assert.match(reps[0].points.at(-1).text,/chest angle/);
 assert.equal(reps[0].points.filter(p=>p.kind==='focus').length,1);
 assert.equal(reps[1].points[0].kind,'keep');
});

test('a hip-only change gives a specific cue without claiming rotation',()=>{
 const data=practice();
 for(const f of data.frames.slice(29)){
  for(const joint of ['left_hip','right_hip','left_shoulder','right_shoulder'])f.pose[joint].x+=.06;
 }
 const points=findings(data);
 assert.equal(points[0].kind,'keep');
 assert.equal(points[1].kind,'review');
 assert.match(points[1].text,/36%/);
 assert.match(points.at(-1).text,/belt line/);
});

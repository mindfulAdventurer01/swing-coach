import test from 'node:test';
import assert from 'node:assert/strict';
import {annotationReducer as reduce,initialAnnotations,displayLine,resolvePose,annotationShortcut,HISTORY_LIMIT,DRAWING_LIMIT} from './.test/annotations.js';
import {parseSession,validateFrames,fingerprintClip,SESSION_SCHEMA} from './.test/session.js';
import {defaultProfile} from './.test/coaching.js';
import {auditPoseTimeline} from './.test/poseEvidence.js';
const meta={timebase:'container-presentation',width:160,height:90,rotation:null};
const opts=frames=>({audit:auditPoseTimeline(frames,null,meta,16/9),clock:'presented',aspect:16/9});
const pt=(x=.1,y=.2,c=1)=>({x,y,confidence:c});
const line=(id='line-1')=>({id,kind:'line',points:[pt(),pt(.6,.8)]});
const guide=(id='guide-1')=>({id,kind:'horizontal',points:[pt(.3,.4)]});
const add=(key,drawing=line())=>({type:'add',scope:'frame',key,drawing});
const addGuide=(drawing=guide())=>({type:'add',scope:'guide',drawing});
const point=(key,joint='nose',p=pt())=>({type:'point',key,joint,point:p});
const undo=s=>reduce(s,{type:'undo'}),redo=s=>reduce(s,{type:'redo'});
test('history preserves immutable independent frames and supports undo/redo across frames',()=>{
 const initial=initialAnnotations(),a=reduce(initial,add('t:0')),b=reduce(a,point('t:90000','grip'));
 assert.deepEqual(initial.data.drawings,{});assert.equal(a.data.drawings['t:0'].length,1);assert.deepEqual(a.data.manual,{});
 const u=undo(b);assert.deepEqual(u.data,a.data);assert.equal(u.future.length,1);
 assert.deepEqual(redo(u).data,b.data);assert.deepEqual(undo(u).data,initial.data);
});
test('clear frame is single undoable operation and never removes persistent guides',()=>{
 let s=initialAnnotations();s=reduce(s,point('t:0'));s=reduce(s,add('t:0'));s=reduce(s,addGuide());s=reduce(s,add('t:100000',line('other')));
 const cleared=reduce(s,{type:'clearFrame',key:'t:0'});
 assert.equal(cleared.data.manual['t:0'],undefined);assert.equal(cleared.data.drawings['t:0'],undefined);
 assert.equal(cleared.data.guides.length,1);assert.equal(cleared.data.drawings['t:100000'].length,1);
 assert.deepEqual(undo(cleared).data,s.data);
 assert.deepEqual(redo(undo(cleared)).data,cleared.data);
});
test('guide move and delete undo without affecting frame drawing; new edit invalidates redo',()=>{
 let s=reduce(reduce(initialAnnotations(),add('t:0')),addGuide());
 const moved=reduce(s,{type:'move',scope:'guide',id:'guide-1',index:0,point:pt(.1,.7)});
 assert.equal(moved.data.guides[0].points[0].y,.7);assert.deepEqual(moved.data.drawings,s.data.drawings);
 const removed=reduce(moved,{type:'remove',scope:'guide',id:'guide-1'});
 assert.equal(removed.data.guides.length,0);assert.deepEqual(undo(removed).data,moved.data);
 const branch=reduce(undo(removed),point('t:0'));assert.equal(branch.future.length,0);assert.equal(redo(branch),branch);
});
test('axis guides span the frame in normalized coordinates',()=>{
 assert.deepEqual(displayLine(guide()).map(({x,y})=>[x,y]),[[0,.4],[1,.4]]);
 assert.deepEqual(displayLine({id:'v',kind:'vertical',points:[pt(.25,.44)]}).map(({x,y})=>[x,y]),[[.25,0],[.25,1]]);
});
test('no-op and invalid edits never add history; manual removal only affects selected joint',()=>{
 let s=reduce(initialAnnotations(),point('t:0','nose'));s=reduce(s,point('t:0','grip'));
 assert.equal(reduce(s,point('t:0','grip')),s);
 assert.equal(reduce(s,point('t:0','grip',pt(3,0))),s);
 assert.equal(reduce(s,{type:'removePoint',key:'t:999',joint:'nose'}),s);
 const removed=reduce(s,{type:'removePoint',key:'t:0',joint:'nose'});
 assert.equal(removed.data.manual['t:0'].nose,undefined);assert.ok(removed.data.manual['t:0'].grip);
 assert.deepEqual(undo(removed).data,s.data);
});
test('history bounded, replacement resets undo and redo, limits drawings',()=>{
 let s=initialAnnotations();
 for(let n=0;n<HISTORY_LIMIT+10;n++)s=reduce(s,point('0','nose',pt(n/200,.2)));
 assert.equal(s.past.length,HISTORY_LIMIT);
 s=reduce(s,{type:'replace',data:s.data});assert.equal(s.past.length,0);assert.equal(s.future.length,0);assert.ok(s.data.manual['0']);
 for(let n=0;n<DRAWING_LIMIT;n++)s=reduce(s,addGuide(guide('g'+n)));
 assert.equal(s.data.guides.length,DRAWING_LIMIT);assert.equal(reduce(s,addGuide(guide('overflow'))),s);
});
test('mode changes preserve source observations; manual correction wins only in hybrid/manual',()=>{
 const manual={'t:100000':{nose:pt(.7,.5),grip:pt(.8,.6)}},frames=[{t:.1,pose:{nose:pt(.2,.2),grip:pt(.25,.25),left_hip:pt(.4,.4),left_wrist:pt(2,.5)}}],club=[{t:.1,pose:{grip:pt(.5,.5),clubhead:pt(.6,.6),nose:pt(.9,.9)}}];
 const resolve=mode=>resolvePose(mode,.1,30,'presentation',null,manual,frames,club,opts(frames));
 assert.equal(resolve('Automatic').pose.nose.x,.2);assert.equal(resolve('Automatic').pose.grip,undefined);assert.equal(resolve('Automatic').pose.clubhead,undefined);
 assert.equal(resolve('Manual').pose.nose.x,.7);assert.equal(resolve('Manual').pose.left_hip,undefined);
 const h=resolve('Hybrid');assert.equal(h.pose.grip.x,.8);assert.equal(h.sources.grip,'manual');assert.equal(h.sources.clubhead,'assisted');assert.equal(h.pose.clubhead,undefined);assert.equal(h.displayPose.clubhead.x,.6);
 assert.equal(h.pose.nose.x,.7);assert.equal(h.pose.left_wrist,undefined);assert.equal(h.sources.left_hip,'automatic');
 assert.deepEqual(resolve('Hybrid'),h);assert.equal(manual['t:100000'].nose.x,.7);
});
test('removing manual override reveals automatic point in hybrid not a fabricated value',()=>{
 let a=reduce(initialAnnotations(),point('t:0','nose',pt(.8,.2)));
 const fs=[{t:0,pose:{nose:pt(.2,.3)}}];const resolve=()=>resolvePose('Hybrid',0,30,'presentation',null,a.data.manual,fs,[],opts(fs));
 assert.equal(resolve().sources.nose,'manual');a=reduce(a,{type:'removePoint',key:'t:0',joint:'nose'});assert.equal(resolve().sources.nose,'automatic');
 a=undo(a);assert.equal(resolve().pose.nose.x,.8);
});
test('shortcut mappings do not intercept controls, alt, or unrelated commands',()=>{
 assert.equal(annotationShortcut('z',true,false,false,false,false),'undo');
 assert.equal(annotationShortcut('Z',false,true,true,false,false),'redo');
 assert.equal(annotationShortcut('y',true,false,false,false,false),'redo');
 assert.equal(annotationShortcut('ArrowRight',false,false,false,false,false),'next');
 assert.equal(annotationShortcut('Delete',false,false,false,false,false),'delete');
 assert.equal(annotationShortcut('z',true,false,false,false,true),null);
 assert.equal(annotationShortcut('ArrowRight',false,false,false,true,false),null);
 assert.equal(annotationShortcut('c',true,false,false,false,false),null);
});
const clip={name:'swing.mp4',size:12345,duration:2,aspect:16/9,fingerprint:null};
const legacy=()=>({schema:1,video:{name:clip.name,size:clip.size,fps:30},profile:defaultProfile(),profiles:{},marks:{Address:.1,Top:.6,Impact:1.2},manual:{'3':{nose:pt()}},drawings:{'3':[line()]},frames:[{t:.1,pose:{nose:pt(.2,.3)}}]});
const latest=()=>({schema:SESSION_SCHEMA,clubProofs:{},poseMeta:null,video:{name:clip.name,size:clip.size,duration:clip.duration,aspect:clip.aspect,fps:30,annotationClock:'presentation',frameIndex:null,fingerprint:null},profile:defaultProfile(),profiles:{},marks:{Address:.1,Top:.6,Impact:1.2},detailMarks:{P3:.4},manual:{'t:100000':{nose:pt()}},drawings:{'t:100000':[line()]},guides:[guide()],frames:[{t:.1,pose:{nose:pt(.2,.3)}}],clubFrames:[],analysisMode:'Hybrid'});
test('v0.1–v0.4 schema 1 legacy sessions preserve nominal identity and defaults',()=>{
 const input=legacy();
 delete input.profile.hipMax; delete input.profile.topElbowTarget;delete input.profile.impactElbowTarget;delete input.profile.elbowTolerance;
 const output=parseSession(input,clip);
 assert.equal(output.schema,6);assert.equal(output.video.annotationClock,'nominal');assert.deepEqual(output.manual,input.manual);assert.deepEqual(output.drawings,input.drawings);assert.deepEqual(output.guides,[]);assert.equal(output.analysisMode,'Hybrid');assert.deepEqual(output.clubFrames,[]);
});
test('v0.5 schema 2 migration preserves presentation keys and VFR index',()=>{
 const input=latest();input.schema=2;delete input.guides;delete input.video.duration;delete input.video.aspect;delete input.video.fingerprint;
 input.video.frameIndex={source:'ffprobe-decoded',timestamps:[0,.1,.3,1.9],duration:2,nominal_fps:30,variable_rate:true,width:160,height:90,rotation:0,sample_aspect_ratio:'1:1',start_offset:0};
 const out=parseSession(input,clip);assert.equal(out.video.annotationClock,'presentation');assert.deepEqual(out.video.frameIndex,input.video.frameIndex);assert.deepEqual(out.manual,input.manual);
});
test('schema 6 export roundtrip preserves all-frame guides and compatible references',()=>{
 const input=latest();const out=parseSession(JSON.parse(JSON.stringify(input)),clip);
 assert.deepEqual(out,input);
});
test('reject corrupted annotations, unknown keys, duplicate IDs and noncanonical time keys',()=>{
 for(const corrupt of [
  s=>{s.manual['t:100000'].fake=pt();},
  s=>{s.manual['t:100000'].nose.x=99;},
  s=>{s.drawings['t:100000'][0].points=[];},
  s=>{s.guides=[guide(),guide()];},
  s=>{s.manual['t:0001']={nose:pt()};},
  s=>{s.manual['t:3000000']={nose:pt()};},
  s=>{s.drawings={bad:[line()]};},
  s=>{s.guides=null;}
 ]){const s=latest();corrupt(s);assert.throws(()=>parseSession(s,clip),/Invalid session/);}
});
test('reject incompatible clip, unordered checkpoint, invalid profiles, index, and mode',()=>{
 for(const corrupt of [
  s=>{s.video.name='other.mp4';},
  s=>{s.video.size=10;},
  s=>{s.video.duration=3;},
  s=>{s.video.fps=0;},
  s=>{s.video.annotationClock='bad';},
  s=>{s.video.frameIndex={timestamps:[0,5]};},
  s=>{s.marks.Impact=.2;},
  s=>{s.detailMarks.P99=.3;},
  s=>{s.profile.headMax=-1;},
  s=>{s.profiles.bad=defaultProfile();},
  s=>{s.analysisMode='unknown';},s=>{s.poseMeta={timebase:'pretend',width:160,height:90,rotation:null};}
 ]){const s=latest();corrupt(s);assert.throws(()=>parseSession(s,clip),/Invalid session/);}
});
test('frame validation rejects unordered, duplicate, nonfinite and non-club assisted points',()=>{
 assert.ok(validateFrames([{t:.2,pose:{nose:pt(-.1,.3)}}],2)); // raw off-screen point is retained, resolver suppresses it
 for(const list of [[{t:.3,pose:{}},{t:.2,pose:{}}],[{t:.2,pose:{}},{t:.2,pose:{}}],[{t:NaN,pose:{}}],[{t:2.5,pose:{}}],[{t:.3,pose:{nose:pt(.2,.3,2)}}]])assert.equal(validateFrames(list,2),false);
 assert.equal(validateFrames([{t:.3,pose:{nose:pt()}}],2,true),false);
});
test('sampled SHA-256 distinguishes changed sampled content; mismatched file is rejected',async()=>{
 const a=new Uint8Array(300000),b=a.slice();b[0]=1;
 const first=await fingerprintClip(new Blob([a])),second=await fingerprintClip(new Blob([b]));
 assert.ok(first&&second);assert.notEqual(first.digest,second.digest);assert.deepEqual(first,await fingerprintClip(new Blob([a])));
 const input=latest();input.video.fingerprint=first;
 assert.throws(()=>parseSession(input,{...clip,fingerprint:second}),/fingerprint/);
 assert.throws(()=>parseSession(input,clip),/fingerprint/);
 assert.equal(parseSession(input,{...clip,fingerprint:first}).video.fingerprint.digest,first.digest);
});

test('schema 3 migration preserves raw observations but does not invent clock provenance',()=>{
 const input=latest();input.schema=3;delete input.poseMeta;
 const out=parseSession(input,clip);assert.equal(out.schema,6);assert.equal(out.poseMeta,null);assert.deepEqual(out.frames,input.frames);
});
test('schema 6 roundtrip preserves validated pose metadata',()=>{
 const input=latest();input.poseMeta=meta;const out=parseSession(input,clip);assert.deepEqual(out,input);
});

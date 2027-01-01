import test from 'node:test';
import assert from 'node:assert/strict';
import {frameAt,seekForFrame,stepTarget,annotationKey,annotationTime,annotationLookup,isVideoIndex,indexMatchesDuration,approximateDisplayTime} from './.test/videoTime.js';
import {containRect,normalizedPoint,toDisplay} from './.test/videoGeometry.js';
const index={source:'ffprobe-decoded',duration:.23,nominal_fps:30,variable_rate:true,width:1920,height:1080,rotation:0,sample_aspect_ratio:'1:1',start_offset:0,timestamps:[0,.033333,.09,.106667,.19]};
test('timestamp index verifies chronology, bounds, metadata and origin',()=>{
 assert.equal(isVideoIndex(index),true);
 for(const timestamps of [[],[0,.04,.04],[0,.09,.08],[0,.3],[0,NaN],[-.01,0]]) assert.equal(isVideoIndex({...index,timestamps}),false);
 assert.equal(isVideoIndex({...index,start_offset:.02}),false);
 assert.equal(isVideoIndex({...index,rotation:'90'}),false);
 assert.equal(isVideoIndex({...index,duration:46}),false);
 assert.equal(indexMatchesDuration(index,.23),true);assert.equal(indexMatchesDuration(index,1),false);
});
test('variable-rate frame stepping follows actual consecutive presentations',()=>{
 assert.equal(frameAt(index.timestamps,.08),1);
 assert.equal(frameAt(index.timestamps,.09),2);
 const next=stepTarget(.033333,1,30,.23,index);
 assert.equal(frameAt(index.timestamps,next),2);
 assert.equal(frameAt(index.timestamps,stepTarget(next,1,30,.23,index)),3);
 assert.equal(frameAt(index.timestamps,stepTarget(.106667,-1,30,.23,index)),2);
 assert.equal(frameAt(index.timestamps,stepTarget(.19,1,30,.23,index)),4);
 assert.equal(frameAt(index.timestamps,seekForFrame(index,0)),0);
});
test('no index explicitly approximates steps with selected nominal FPS',()=>{
 assert.ok(Math.abs(stepTarget(.1,1,30,2)-.13333333333333333)<1e-9);
 assert.equal(stepTarget(0,-1,30,1),0);
 assert.equal(stepTarget(.99,1,30,1),1);
});
test('presentation identities keep adjacent VFR frames separate and legacy buckets unchanged',()=>{
 const a=.09,b=.106667;assert.equal(annotationKey(a,30,'nominal'),annotationKey(b,30,'nominal'));
 assert.notEqual(annotationKey(a,30,'presentation'),annotationKey(b,30,'presentation'));
 assert.equal(annotationTime(annotationKey(b,30,'presentation'),30,'presentation'),b);
 assert.equal(annotationKey(.1,30,'nominal'),'3');
 assert.equal(annotationTime('3',30,'nominal'),.1);
 assert.ok(Number.isNaN(annotationTime('bogus',30,'presentation')));
});
test('manual lookups only share within indexed display intervals, never future frame',()=>{
 const items={'t:33333':'old','t:90000':'new'};
 assert.equal(annotationLookup(items,.08,30,'presentation',index),'old');
 assert.equal(annotationLookup(items,.093,30,'presentation',index),'new');
 assert.equal(annotationLookup(items,.107,30,'presentation',index),undefined);
 assert.equal(annotationLookup(items,.08,30,'presentation',null),undefined);
 assert.equal(annotationLookup({'3':'legacy'},.1,30,'nominal',null),'legacy');
 assert.equal(approximateDisplayTime(.08,index,30,'presentation'),.033333);
});
test('landscape contain rect excludes letterboxing',()=>{
 const r=containRect({w:500,h:500},{w:1920,h:1080});
 assert.ok(Math.abs(r.w-500)<1e-8);assert.ok(Math.abs(r.h-281.25)<1e-8);assert.equal(normalizedPoint(250,1,r),null);
 const p=normalizedPoint(250,250,r);assert.ok(Math.abs(p.x-.5)<1e-9&&Math.abs(p.y-.5)<1e-9);
});
test('portrait footage and viewport resizing preserve normalized coordinates',()=>{
 const a=containRect({w:800,h:500},{w:1080,h:1920}),b=containRect({w:360,h:700},{w:1080,h:1920});
 const point={x:.2,y:.7},q=toDisplay(point,a),r=toDisplay(point,b);
 for(const [display,rect] of [[q,a],[r,b]]){const actual=normalizedPoint(display.x,display.y,rect);assert.ok(Math.abs(actual.x-point.x)<1e-9);assert.ok(Math.abs(actual.y-point.y)<1e-9);}
 assert.equal(normalizedPoint(0,100,a),null);
});
test('invalid or zero geometry rejects clicks; deliberate drag clamping stays in bounds',()=>{
 const empty=containRect({w:0,h:100},{w:100,h:100});
 assert.equal(normalizedPoint(0,0,empty),null);
 assert.deepEqual(normalizedPoint(-20,150,{x:0,y:0,w:100,h:100},true),{x:0,y:1});
 assert.equal(normalizedPoint(NaN,20,{x:0,y:0,w:100,h:100}),null);
});
test('known rotated or non-square-pixel coded geometry is unsafe for raw body overlays',async()=>{
 const {poseGeometryCompatible}=await import('./.test/videoTime.js');
 assert.ok(poseGeometryCompatible(index,1920/1080));
 assert.equal(poseGeometryCompatible({...index,rotation:90},1080/1920),false);
 assert.equal(poseGeometryCompatible({...index,sample_aspect_ratio:'2:1'},1920/1080),false);
 assert.equal(poseGeometryCompatible(index,1),false);
});

import {atTime,degrees,shift} from './.test/sketch.js';
test('drawing visibility follows the actual frame interval, with a nominal fallback',()=>{
 const mark={scope:'frame',time:.045};
 assert.ok(atTime(mark,.089,index));
 assert.ok(!atTime(mark,.09,index));
 assert.ok(atTime(mark,.055,null));
 assert.ok(!atTime(mark,.075,null));
});
test('swing guides include setup and stop at the following swing',()=>{
 const mark={scope:'swing',start:.3,end:1.6};
 assert.ok(!atTime(mark,.299,null));
 assert.ok(atTime(mark,.3,null));
 assert.ok(!atTime(mark,1.6,null));
 assert.ok(atTime({scope:'video'},2,index));
});
test('whole-shape drag clamps at video edges without distorting the mark',()=>{
 const points=[{x:.25,y:.125},{x:.75,y:.5}];
 assert.deepEqual(shift(points,{x:.5,y:.5},{x:0,y:1}),[{x:0,y:.625},{x:.5,y:1}]);
 assert.equal(points[0].x,.25);
});
test('projected angles use visible pixel distances and reject collapsed rays',()=>{
 const origin={x:0,y:0},axis={x:100,y:0};
 assert.equal(degrees([axis,origin,{x:100,y:100}]),'45.0°');
 assert.equal(degrees([axis,origin,{x:-100,y:100}]),'135.0°');
 assert.equal(degrees([axis,origin,origin]),'—');
});

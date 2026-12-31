import test from 'node:test';
import assert from 'node:assert/strict';
import {preferredVideoMime,cameraConstraints,RecordingBuffer,recordingName,canReviewOriginal,RECORD_SECONDS} from './.test/cameraRecording.js';
test('camera chooses supported video-only formats and requested bounded quality',()=>{
 assert.equal(preferredVideoMime(m=>m==='video/webm;codecs=vp8'),'video/webm;codecs=vp8');
 assert.equal(preferredVideoMime(()=>false),null);
 const c=cameraConstraints('1080p60','camera-id');
 assert.equal(c.audio,false);assert.equal(c.video.frameRate.ideal,60);assert.deepEqual(c.video.deviceId,{exact:'camera-id'});
 assert.equal(cameraConstraints('720p30','').video.facingMode.ideal,'environment');
 assert.equal(RECORD_SECONDS,40);
});
test('bounded compressed chunk buffer emits complete blob or discards overflow',()=>{
 const b=new RecordingBuffer(5);assert(b.add(new Blob(['abc'])));assert(b.add(new Blob(['de'])));
 assert.equal(b.finish('video/webm').size,5);
 const c=new RecordingBuffer(5);assert(c.add(new Blob(['abc'])));assert.equal(c.add(new Blob(['def'])),false);assert.equal(c.finish('video/webm'),null);
});
test('raw recording only eligible for import if finite seekable duration and media dimensions',()=>{
 assert.equal(canReviewOriginal(Infinity,160,90,4),false);assert.equal(canReviewOriginal(46,160,90,46),false);assert.equal(canReviewOriginal(4,0,90,4),false);assert.equal(canReviewOriginal(4,160,90,4),true);
 assert.equal(canReviewOriginal(4,160,90,0),false);
 assert.equal(recordingName('video/mp4',new Date('2026-12-30T00:00:00Z')),'swing-2026-12-30T00-00-00-000Z.mp4');
});

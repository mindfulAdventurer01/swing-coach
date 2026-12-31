import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultProfile} from './.test/coaching.js';
import {feedbackCounts,timelineRows,timelineMatches,liveFlagRows,retestTransitions} from './.test/feedbackTimeline.js';
const p=defaultProfile(),r=(id,state)=>({id,name:id,state,value:'10°',target:'10°',action:'Review',reason:'',confidence:.9});
const snap=(position,feedback)=>({position,phase:position,t:position==='P1'?0:1,feedback});
test('counts distinguish positive, warned, bad, unknown and ungraded; impossible metrics excluded',()=>{
 const rows=[r('shaft','good'),r('head','bad'),r('torso','warn'),r('posture','info'),r('elbow','unknown'),r('hip','unknown'),r('shoulder','unknown'),r('stance','unknown')];
 assert.deepEqual(feedbackCounts(rows,p,false),{good:1,warn:1,bad:1,info:1,unknown:1,graded:3});
 assert.equal(feedbackCounts(rows,{...p,view:'Face-on'},true).unknown,2);
 const row=timelineRows([snap('P4',rows)],p)[0];
 assert.equal(row.status,'bad');assert.equal(timelineMatches(row.counts,'positive'),true);assert.equal(timelineMatches(row.counts,'missing'),true);
});
test('an unknown-only frame is gray, no false positive or negative; live prioritizes both issue and affirmation',()=>{
 const a=timelineRows([snap('P4',[r('shaft','unknown')])],p)[0];
 assert.equal(a.status,'unknown');assert.equal(timelineMatches(a.counts,'attention'),false);
 assert.deepEqual(liveFlagRows([r('x','info'),r('y','good'),r('z','warn'),r('q','bad'),r('n','unknown')]).map(r=>r.id),['q','z','y']);
 assert.deepEqual(liveFlagRows([r('x','unknown')]),[]);
});
test('retests count only matching graded states, no improvement from missing/measurement-only data',()=>{
 const previous=[snap('P4',[r('shaft','bad'),r('head','good'),r('elbow','warn'),r('posture','info'),r('torso','bad')]),snap('P7',[r('shaft','bad')])];
 const current=[snap('P4',[r('shaft','good'),r('head','warn'),r('elbow','warn'),r('posture','good'),r('torso','unknown')]),snap('P8',[r('shaft','good')])];
 assert.deepEqual(retestTransitions(current,previous),{improved:1,worse:1,unchanged:1,compared:3});
});

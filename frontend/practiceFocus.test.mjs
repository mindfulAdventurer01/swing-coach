import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultProfile} from './.test/coaching.js';
import {createPracticeFocus,parsePracticeFocus,rehearseFocus,compareFocus,completeFocus} from './.test/practiceFocus.js';
const base={id:'swing1',created:'2026-12-30',videoName:'one.mp4',profile:{...defaultProfile(),enabled:true},mode:'Hybrid',aspect:1.25,evidencePolicy:'frame-matched-v1',snapshots:[{position:'P4',phase:'Top',t:.8,feedback:[{id:'shaft',name:'Shaft',state:'bad',value:'60°',target:'30° ± 10°',reason:'',action:'',confidence:.9}]}]};
const clip={name:'one.mp4',size:100},nextClip={name:'two.mp4',size:110};
const task=()=>createPracticeFocus(base,clip,'Top','P4','shaft','focus-001','2026-12-30');
const retest=(state='good')=>({...base,id:'swing2',videoName:'two.mp4',snapshots:[{...base.snapshots[0],t:.9,feedback:[{...base.snapshots[0].feedback[0],state,value:'32°'}]}]});
test('practice focus persists selected checkpoint and baseline, requires rehearsal and new clip',()=>{
 const t=task();assert.equal(t.status,'planned');assert.deepEqual(parsePracticeFocus(JSON.stringify(t)),t);
 assert.equal(compareFocus(t,retest(),nextClip).outcome,null);
 const r=rehearseFocus(t,'Slow rehearsal');assert.equal(r.status,'rehearsed');assert.equal(compareFocus(r,retest(),clip).outcome,null);
 const c=compareFocus(r,retest(),nextClip);assert.equal(c.outcome.result,'toward target');
 const done=completeFocus(r,retest(),nextClip,'solid strike','2026-12-30');assert.equal(done.status,'retested');assert.deepEqual(parsePracticeFocus(JSON.stringify(done)),done);
 assert.equal(compareFocus(done,retest(),nextClip).outcome,null);
});
test('mismatched context, missing evidence, different checkpoint or target bands do not complete retest',()=>{
 const r=rehearseFocus(task(),'');
 for(const current of [{...retest(),profile:{...base.profile,club:'8-iron'}},retest('unknown'),retest('info'),{...retest(),snapshots:[]},{...retest(),snapshots:[{...retest().snapshots[0],position:'P7'}]},{...retest(),profile:{...base.profile,shaftTolerance:20}}])assert.equal(compareFocus(r,current,nextClip).outcome,null);
});
test('invalid focus storage and non-flagged baseline are refused',()=>{
 assert.equal(parsePracticeFocus('{"schema":1}'),null);
 assert.equal(createPracticeFocus(retest(),nextClip,'Top','P4','shaft','focus-002','2026-12-30'),null);
 assert.equal(parsePracticeFocus(JSON.stringify({...task(),status:'retested'})),null);
});
test('saved practice focus preserves the selected drill pattern and rejects unknown values',()=>{
 const t=createPracticeFocus(base,clip,'Top','P4','shaft','id','today','mixed');
 assert.equal(parsePracticeFocus(JSON.stringify(rehearseFocus(t,'check'))).pattern,'mixed');
 assert.equal(parsePracticeFocus(JSON.stringify({...t,pattern:'invalid'})),null);
});

import {attempts,distanceChange,progress,progressText,maxAttempts} from './.test/practiceFocus.js';
import {evaluate} from './.test/coaching.js';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import PracticeFocusPanel from './.test/PracticeFocusPanel.js';
const begin=()=>rehearseFocus(task(),'slow swings');
const add=(t,i,state='good',shot)=>completeFocus(t,retest(state),{name:i+'.mp4',size:200},'swing '+i,'today',shot);
test('subsequent retests retain all previous attempts and notes after reload',()=>{
 let t=add(begin(),1,'bad');
 t=add(t,2);t=add(t,3);
 const restored=parsePracticeFocus(JSON.stringify(t));
 assert.deepEqual(attempts(restored).map(a=>a.note),['swing 1','swing 2','swing 3']);
 assert.equal(progress(restored).hits,2);assert.equal(progress(restored).streak,2);
 assert.equal(progress(add(restored,4,'warn')).streak,0);
 assert.equal(add(restored,1),null);
});
test('renamed baseline and prior fingerprints cannot be reused',()=>{
 const first={...begin(),clip:{...clip,digest:'a'.repeat(64)}};
 const copy={...nextClip,digest:'a'.repeat(64)};
 assert.equal(compareFocus(first,retest(),copy).outcome,null);
 const next=completeFocus(first,retest(),{...copy,digest:'b'.repeat(64)},'','now');
 assert.equal(compareFocus(next,retest(),{name:'copy.mp4',size:110,digest:'b'.repeat(64)}).outcome,null);
});
test('set limit is enforced without discarding the earliest result',()=>{
 let t=begin();for(let i=0;i<maxAttempts;i++)t=add(t,i);
 assert.equal(attempts(t).length,20);assert.equal(add(t,25),null);
 assert.equal(attempts(t)[0].note,'swing 0');
});
test('same flag can improve, worsen or cross to the opposite side',()=>{
 const t=begin();t.baseline.bandOffset=20;
 assert.match(distanceChange(t,{bandOffset:10}),/10° closer/);
 assert.match(distanceChange(t,{bandOffset:-25}),/5° farther · 25° below/);
 assert.match(distanceChange(t,{bandOffset:0}),/20° closer · within/);
 assert.match(distanceChange({...t,metric:'head'},{bandOffset:5}),/15 percentage points/);
});
test('actual projected offsets honor the edges and use raw values',()=>{
 const p=(x,y)=>({x,y,confidence:1});
 const at=angle=>evaluate({grip:p(.3,.3),clubhead:p(.3+.4*Math.sin(angle*Math.PI/180),.3+.4*Math.cos(angle*Math.PI/180))},{},'Impact',{...defaultProfile(),enabled:true,shaftTarget:40,shaftTolerance:5},1,'P7').find(f=>f.id==='shaft');
 assert.ok(Math.abs(at(30).bandOffset+5)<1e-6);
 assert.ok(Math.abs(at(55).bandOffset-10)<1e-6);assert.equal(at(41).bandOffset,0);
});
test('old one-retest focus remains readable with no invented distance',()=>{
 const t=add(begin(),1);delete t.previous;
 const r=parsePracticeFocus(JSON.stringify(t));assert.equal(attempts(r).length,1);
 assert.match(progressText(r),/Distance unavailable/);assert.equal(attempts(add(r,2)).length,2);
});
test('unreported shots stay out of strike and carry denominators, zero remains a result',()=>{
 const t=add(add(add(begin(),1,'bad',{strike:'Thin',goal:100,carry:0}),2,'good',{strike:'Solid',goal:100,carry:110}),3,'good',{goal:100});
 const s=progress(t);assert.equal(s.solid,1);assert.equal(s.logged,2);assert.deepEqual(s.paired,[100,10]);
 assert.match(s.summary,/55 yd mean absolute carry error/);
 assert.match(progressText(t),/Carry 0 yd/);
});
test('invalid shot data and corrupt imported history are rejected',()=>{
 for(const shot of [{strike:'made up'},{carry:-5},{goal:Infinity},{carry:601}])assert.equal(add(begin(),1,'good',shot),null);
 const t=add(add(begin(),1),2);t.previous[0].observation.target='other';
 assert.equal(parsePracticeFocus(JSON.stringify(t)),null);
 assert.equal(add(begin(),1,'unknown'),null);
});
test('panel shows a completed result and the next eligible recording together',()=>{
 const t=add(begin(),1);
 const html=renderToStaticMarkup(createElement(PracticeFocusPanel,{task:t,current:retest(),clip:nextClip,onChange:()=>true,onClear:()=>{}}));
 for(const word of ['1 of 20','Export progress','Target carry','Actual carry','Save retest result'])assert.ok(html.includes(word),word);
});

import {commitFocus,focusTrend,readFocusHistory} from './.test/focusHistory.js';
const wrap=(focus,id,day)=>({id,created:'2026-12-'+day+'T12:00:00Z',focus});
test('only a successful snapshot save can clear an unchanged focus',async()=>{
 const f=add(begin(),1);let active=JSON.stringify(f),saved=false;
 const clear=()=>{assert.ok(saved);active=null;return true};
 await assert.rejects(commitFocus(f,async()=>{throw Error('full')},()=>active,clear));
 assert.ok(active);
 assert.equal(await commitFocus(f,async()=>{saved=true},()=>active,clear),'finished');
 assert.equal(active,null);
});
test('a concurrent edit is retained and a failed browser clear is reported',async()=>{
 const f=begin();let cleared=false;
 assert.equal(await commitFocus(f,async()=>{},()=>JSON.stringify({...f,note:'edited'}),()=>{cleared=true;return true}),'changed');
 assert.equal(cleared,false);
 assert.equal(await commitFocus(f,async()=>{},()=>JSON.stringify(f),()=>false),'retained');
});
test('trend uses newest matching snapshot and one result per retest clip',()=>{
 const first=add(begin(),1,'good',{strike:'Solid'}),second=add(first,2,'bad',{strike:'Thin'});
 const third=add({...second,id:'second-focus'},3);
 const rows=readFocusHistory([wrap(first,'a',11),wrap(second,'b',12),wrap(third,'c',13),{focus:{}}]);
 assert.equal(rows.length,3);const trend=focusTrend(rows,first);
 assert.deepEqual(trend.totals,{hits:2,count:3,solid:1,logged:2});assert.equal(trend.points.length,1);
});
test('focus trends isolate camera, club, metric and checkpoint contexts',()=>{
 const a=add(begin(),1);
 const b={...add(begin(),2),id:'other'};
 for(const mismatch of [{profile:{...b.profile,club:'Driver'}},{position:'P7'},{metric:'head'},{profile:{...b.profile,view:'Face-on'}}]){
  const rows=readFocusHistory([wrap(a,'a',10),wrap({...b,...mismatch},'b',11)]);
  assert.equal(focusTrend(rows,a).totals.count,1);
 }
});
test('meeting the target with inconsistent contact prompts a strike review',()=>{
 const a=add(begin(),1,'good',{strike:'Thin'});
 assert.match(focusTrend([wrap(a,'a',12)],a).next,/strike quality/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultProfile} from './.test/coaching.js';
import {validReview,parseHistory} from './.test/review.js';
import {validArchiveRecord,parseBackup,reviewRecord,mergeHistory,practiceTrend,validWorkspace,filterReviewDates} from './.test/archive.js';
const profile={...defaultProfile(),enabled:true};
const review=(id,day,digest,grade='bad',extra={})=>({id,created:'2026-12-'+day+'T12:00:00.000Z',videoName:id+'.mp4',profile,aspect:1.77,mode:'Hybrid',evidencePolicy:'frame-matched-v1',clipIdentity:{size:100,fingerprint:{algorithm:'sampled-sha256-v1',digest:digest.repeat(64)}},snapshots:[{phase:'Top',position:'P4',t:1,feedback:[{id:'head',name:'Head',state:grade,value:'0.1',target:'0.2',reason:'measured',action:'review',confidence:.9}]}],...extra});
const a=review('a','01','a'),b=review('b','02','b','warn'),c=review('c','03','c','good');
test('valid older reviews remain readable and malformed nested feedback is rejected',()=>{
 const legacy={...a};delete legacy.clipIdentity;
 assert.equal(validReview(legacy),true);
 const bad=structuredClone(a);bad.snapshots[0].feedback[0].state='invented';
 assert.deepEqual(parseHistory(JSON.stringify([bad,legacy])),[legacy]);
 const duplicate=structuredClone(a);duplicate.snapshots.push(duplicate.snapshots[0]);assert.equal(validReview(duplicate),false);
});
test('portable backup validates every item before accepting merge',()=>{
 const backup={schema:1,records:[reviewRecord(a),reviewRecord(b)]};assert.deepEqual(parseBackup(backup),backup);
 assert.throws(()=>parseBackup({schema:3,records:[]}));
 assert.throws(()=>parseBackup({schema:1,records:[reviewRecord(a),{...reviewRecord(b),id:'wrong'}]}));
});
test('workspace snapshots validate focus and references without silently dropping invalid records',()=>{
 const workspace={schema:1,focus:null,references:{schema:2,profiles:{}}};
 assert.equal(validWorkspace(workspace),true);
 assert.equal(validWorkspace({...workspace,focus:{schema:1}}),false);
 assert.equal(validWorkspace({...workspace,references:{schema:2,profiles:{bad:{}}}}),false);
 assert.equal(validArchiveRecord({kind:'workspace',id:'work',created:a.created,payload:workspace}),true);
});
test('a session must validate using its claimed metadata; actual clip validation remains separate',()=>{
 const session={schema:6,poseMeta:null,clubProofs:{},video:{name:'a.mp4',size:100,duration:3,aspect:1.77,fps:30,annotationClock:'nominal',frameIndex:null,fingerprint:null},profile,profiles:{},marks:{},detailMarks:{},manual:{},drawings:{},guides:[],frames:[],clubFrames:[],analysisMode:'Manual'};
 const r={kind:'session',id:'session',created:a.created,payload:session};
 assert.equal(validArchiveRecord(r),true);
 assert.equal(validArchiveRecord({...r,payload:{...session,marks:{Top:2,Impact:1}}}),false);
});
test('recent history deduplicates IDs and retains archive version',()=>{
 assert.deepEqual(mergeHistory([a,b],[b,c]).map(r=>r.id),['c','b','a']);
 const changed={...a,videoName:'changed'};assert.equal(mergeHistory([a],[changed])[0].videoName,'changed');
});
test('trend counts earliest archived observation per sampled clip, not repeat saves',()=>{
 const repeat=review('renamed','04','a','good');
 const old={...review('old','05','d'),clipIdentity:undefined};
 const t=practiceTrend(a,[c,b,a,repeat,old]);assert.equal(t.clips,3);assert.equal(t.excluded,2);
 assert.equal(t.rows.length,1);assert.deepEqual(t.rows[0].observations.map(o=>o.state),['bad','warn','good']);assert.equal(t.rows[0].toward,2);
});
test('unknown, distinct targets, contexts, and evidence policies cannot create false trend',()=>{
 const mismatch=review('mismatch','04','d','good',{profile:{...profile,view:profile.view==='Down the line'?'Face-on':'Down the line'}});
 const ungraded=review('unknown','05','e','unknown');
 const target=structuredClone(b);target.snapshots[0].feedback[0].target='different';
 const policy={...c,evidencePolicy:'frame-matched-v2'};
 const t=practiceTrend(a,[a,target,mismatch,ungraded,policy]);assert.equal(t.rows.length,0);
});
test('unvalidated true hip and shoulder rotation flags cannot create trend rows',()=>{
 const x=structuredClone(a),y=structuredClone(b);
 for(const r of [x,y])r.snapshots[0].feedback=[{...r.snapshots[0].feedback[0],id:'hip'},{...r.snapshots[0].feedback[0],id:'shoulder'}];
 assert.equal(practiceTrend(a,[x,y]).rows.length,0);
});


test('distribution counts and date-filtered long history exclude unknown metric states',()=>{
 const unknown=review('unknown','04','d','unknown');
 const rows=practiceTrend(a,[a,b,c,unknown]).rows;
 assert.deepEqual(rows[0].counts,{good:1,warn:1,bad:1});
 assert.deepEqual(filterReviewDates([a,b,c],'2026-12-02','2026-12-03').map(r=>r.id),['b','c']);
 assert.equal(practiceTrend(a,[a,b,c,unknown]).clips,4);
});
import {consistency,consistencyCsv,spread,observation} from './.test/consistency.js';
function measured(i,v,state='info'){
 const r=review('m'+i,String(i+1).padStart(2,'0'),i.toString(16),state);
 Object.assign(r.snapshots[0].feedback[0],{id:'shaft',name:'Shaft',value:v.toFixed(1)+'°',target:'No target'});
 return r;
}
test('spread uses median absolute deviation with a three-clip minimum',()=>{
 assert.equal(spread([1,1]),null);assert.equal(spread([1,NaN,4]),null);
 assert.deepEqual(spread([4,2,3,90]),{median:3.5,mad:1,min:2,max:90});
 assert.equal(spread([8,8,8]).mad,0);
});
test('chronological groups omit odd middle, keep ungraded measurements and separate accuracy',()=>{
 const history=[10,20,30,89,19,20,21].map((v,i)=>measured(i,v));
 const row=consistency(a,history.reverse()).rows[0];
 assert.equal(row.samples.length,7);assert.equal(row.split.early.mad,10);assert.equal(row.split.late.mad,1);
 assert.equal(row.graded,0);assert.equal(row.stats.median,20);
 const wrong=consistency(a,[0,1,2].map(i=>measured(i,70,'bad'))).rows[0];
 assert.equal(wrong.stats.mad,0);assert.equal(wrong.graded,3);assert.equal(wrong.within,0);
});
test('context, identities, duplicate saves, missing measurements and date filters',()=>{
 const h=[10,11,12,13,14,15,16,17,18].map((v,i)=>measured(i,v));
 h[3].profile={...profile,club:'Driver'};h[4].profile={...profile,view:'Face-on'};
 h[5].aspect=1;h[6].clipIdentity=null;h[7].mode='Manual';h[8].snapshots[0].feedback[0].state='unknown';
 const later=measured(0,89);later.created='2026-12-30T00:00:00Z';later.id='new';
 const r=consistency(a,[later,...h]);assert.equal(r.clips,4);assert.equal(r.rows[0].stats.max,12);
 assert.equal(consistency(a,filterReviewDates(h,'2026-12-02','')).rows.length,0);
});
test('reject malformed units, unsafe evidence, anatomical turn, and target changes',()=>{
 const f=measured(1,30).snapshots[0].feedback[0];
 for(const patch of [{value:'20%'},{value:'90.1°'},{value:'-3.0°'},{confidence:null},{confidence:.64},{id:'hip'},{id:'shoulder'},{state:'unknown'}])assert.equal(observation({...f,...patch}),null);
 const h=[0,1,2].map(i=>measured(i,10));h[2].snapshots[0].feedback[0].target='other';assert.equal(consistency(a,h).rows.length,0);
});
test('CSV excludes free text, names and identity data and retains true units',()=>{
 const h=[0,1,2].map(i=>measured(i,20));
 for(const r of h){r.videoName='=DANGER';Object.assign(r.snapshots[0].feedback[0],{id:'hipdrift',value:'20%',target:'=DANGER'});}
 const data=consistencyCsv(consistency(a,h));
 assert.equal(data.trim().split('\n').length,4);assert.match(data,/percent_address_torso/);assert.doesNotMatch(data,/DANGER|0000000000000000/);
});
import {tempoRatio} from './.test/consistency.js';
test('tempo ratio is unchanged by constant slow motion and needs ordered marks',()=>{
 const h=[1,2,4].map((speed,i)=>{
  const r=measured(i,45);
  r.snapshots=[['P1','Address',0],['P4','Top',.75],['P7','Impact',1]].map(([position,phase,t])=>({position,phase,t:t*speed,feedback:[]}));
  return r;
 });
 const result=consistency(a,h);
 assert.equal(result.rows[0].stats.median,3);assert.equal(result.rows[0].stats.mad,0);
 assert.match(consistencyCsv(result),/backswing_downswing_ratio/);
 h[0].snapshots[2].t=.75;assert.equal(tempoRatio(h[0]),null);
 h[1].snapshots.shift();assert.equal(tempoRatio(h[1]),null);
 assert.equal(consistency(a,h).rows.length,0);
});
test('tighter later spread can coincide with fewer on target',()=>{
 const h=[40,45,50,62,62,62].map((x,i)=>measured(i,x,i<3?'good':'bad'));
 const result=consistency(a,h),s=result.rows[0].split;
 assert.equal(s.early.within,3);assert.equal(s.late.within,0);
 assert.equal(s.early.mad,5);assert.equal(s.late.mad,0);
 assert.match(consistencyCsv(result),/earlier/);assert.match(consistencyCsv(result),/later/);
 h[3].created=h[2].created;assert.equal(consistency(a,h).rows[0].split,null);
});
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ConsistencyPanel from './.test/ConsistencyPanel.js';
import {checkpointsReviewed} from './.test/review.js';
test('render comparison and feedback when spread narrows away from target',()=>{
 const h=[40,45,50,62,62,62].map((x,i)=>measured(i,x,i<3?'good':'bad'));
 const render=history=>renderToStaticMarkup(createElement(ConsistencyPanel,{scope:'test',result:consistency(a,history),onReview:()=>{}}));
 assert.match(render(h),/fewer met the target/);assert.match(render(h),/3 \/ 3/);assert.match(render(h),/0 \/ 3/);
 assert.match(render(h.slice(0,2)),/three comparable clips/);
});
test('app-generated checkpoint reviews populate timing and shaft measurements without grading',()=>{
 const h=[0,1,2].map(i=>{
  const r=measured(i,30);r.profile=defaultProfile();
  r.snapshots=checkpointsReviewed({Address:0,Top:.75,Impact:1},()=>({grip:{x:.5,y:.4,confidence:1},clubhead:{x:.5,y:.8,confidence:1}}),r.profile,r.aspect,{});
  return r;
 });
 const data=consistency(h[0],h);
 assert.equal(data.rows.find(r=>r.metric==='tempo').stats.median,3);
 assert.equal(data.rows.filter(r=>r.metric==='shaft').length,3);
 assert.equal(data.rows.find(r=>r.metric==='shaft').graded,0);
});
import {evaluate} from './.test/coaching.js';
import {comparable} from './.test/review.js';
import {validCapture} from './.test/measurement.js';
const camera={schema:1,device:'gopro',width:1770,height:1000,heightCm:110,distanceCm:300,captureFps:120,indexedFps:29.97,variableRate:true,clock:'presentation'};
test('numeric quantities preserve actual geometry independently of target error and display rounding',()=>{
 const p=(x,y)=>({x,y,confidence:1});
 const base={left_shoulder:p(.3,.2),right_shoulder:p(.6,.2),left_hip:p(.3,.5),right_hip:p(.6,.5),nose:p(.4,.1)};
 const pose={...base,grip:p(.33,.22),clubhead:p(.61,.68),nose:p(.4,.123456)};
 const rows=evaluate(pose,base,'Impact',{...profile,shaftTarget:30},1.77,'P7');
 const shaft=rows.find(f=>f.id==='shaft'),head=rows.find(f=>f.id==='head');
 const actual=Math.atan2((.61-.33)*1.77,.68-.22)*180/Math.PI;
 assert.ok(Math.abs(shaft.measurement.value-actual)<1e-10);
 assert.equal(shaft.measurement.unit,'degrees');assert.notEqual(shaft.measurement.value,parseFloat(shaft.value));
 assert.ok(Math.abs(head.measurement.value-(.123456-.1)/.3*100)<1e-10);
 assert.equal(head.measurement.unit,'percent_address_torso');
 assert.equal(rows.find(f=>f.id==='shoulder').measurement,undefined);
});
test('mixed legacy and numeric observations retain their provenance through backup and CSV',()=>{
 const h=[0,1,2].map(i=>measured(i,32));
 for(const [i,r] of h.entries())if(i){
  r.capture={...camera,device:'unspecified',heightCm:null,distanceCm:null,captureFps:null};
  r.snapshots[0].feedback[0].measurement={value:32+i*.0123456789,unit:'degrees'};
 }
 const restored=parseBackup(JSON.parse(JSON.stringify({schema:2,records:h.map(reviewRecord)})));
 const result=consistency(h[1],restored.records.map(r=>r.payload));
 assert.equal(result.rows[0].stats.median,32.0123456789);
 assert.deepEqual(result.rows[0].samples.map(s=>s.source),['rounded','numeric','numeric']);
 assert.match(consistencyCsv(result),/32.0123456789/);assert.match(consistencyCsv(result),/29.97,true,1770,1000,presentation/);
});
test('camera comparisons detect setup changes, not encoded frame rate changes',()=>{
 const r={...a,capture:camera};
 assert.ok(validCapture(camera,1.77));assert.ok(validReview(r));
 assert.ok(comparable(r,{...b,capture:{...camera,indexedFps:60}}));
 assert.equal(comparable(r,b),false);
 for(const change of [{device:'phone'},{heightCm:115},{distanceCm:null},{captureFps:60},{clock:'nominal'}])assert.equal(comparable(r,{...b,capture:{...camera,...change}}),false);
 for(const change of [{heightCm:0},{width:1000},{device:'bad'},{indexedFps:NaN},{clock:'guess'},{schema:2}])assert.equal(validReview({...r,capture:{...camera,...change}}),false);
});
test('corrupt numeric data cannot silently fall back to display text',()=>{
 for(const measurement of [{unit:'degrees',value:35},{unit:'degrees',value:NaN},{unit:'percent_address_torso',value:30},null]){
  const r=measured(0,30);r.snapshots[0].feedback[0].measurement=measurement;
  assert.equal(validReview(r),false);assert.equal(observation(r.snapshots[0].feedback[0]),null);
 }
});

test('legacy anchor cannot bridge nominal and presentation-clock reviews',()=>{
 const setup={...camera,device:'unspecified',heightCm:null,distanceCm:null,captureFps:null};
 assert.equal(comparable(a,{...b,capture:setup}),true);
 assert.equal(comparable(a,{...b,capture:{...setup,clock:'nominal'}}),false);
});
import {insights,targetBand} from './.test/trendInsights.js';
function trendRow(states){
 const row=consistency(a,states.map((s,i)=>measured(i,10+i,s))).rows[0];
 return {...row,target:'15.0° ± 2.0°'};
}
test('rolling mean waits for a full window and handles ungraded clips',()=>{
 const result=insights(trendRow(['good','bad','good','info','good']),3);
 assert.deepEqual(result.means,[null,null,11,12,13]);assert.deepEqual(result.hits,[null,null,2,null,null]);
});
test('milestones track first hit, current run and earliest longest run',()=>{
 const r=insights(trendRow(['bad','good','good','bad','good','good']),3);
 assert.equal(r.best,2);assert.equal(r.end,2);assert.equal(r.streak,2);assert.equal(r.first,1);assert.equal(r.peakEnd,2);
});
test('target shading accepts displayed angle and percentage formats only',()=>{
 const row=trendRow(['good','bad','warn']);
 assert.deepEqual(targetBand(row),[13,17]);
 assert.deepEqual(targetBand({...row,unit:'%',target:'≤ 20% of address torso length'}),[0,20]);
 assert.equal(targetBand({...row,unit:'%'}),null);
 assert.equal(targetBand({...row,graded:0}),null);
 assert.equal(targetBand({...row,target:'15 units'}),null);
});
test('two separate complete windows needed for a direction cue',()=>{
 const row=trendRow(['bad','bad','good','good','good','warn']);
 assert.equal(insights(row,3).change,1);assert.equal(insights(row,5).change,null);
 row.samples[3].date=row.samples[2].date;assert.equal(insights(row,3).change,null);
});
test('ungraded observations cannot earn a milestone',()=>{
 const r=insights(trendRow(['info','info','info']),3);
 assert.equal(r.first,-1);assert.equal(r.peakEnd,-1);assert.equal(r.streak,0);assert.equal(r.recent,null);
});
test('declining and all-hit windows give different follow-ups',()=>{
 const a=insights(trendRow(['good','good','good','warn','bad','warn']),3);
 const b=insights(trendRow(['good','good','good']),3);
 assert.match(a.next,/Fewer/);assert.match(b.next,/playing pace/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {formatReviewReport} from './.test/coachingReport.js';
import {defaultProfile} from './.test/coaching.js';
const make=(state,id)=>({id,name:id,state,value:'32°',target:'20° ± 10°',reason:'Observed difference',action:'Rehearse',confidence:.9});
test('report contains actual flags, timestamps, drills, evidence, scope and safely escaped names',()=>{
 const review={id:'r',created:'',videoName:'<script>|bad\nname.mp4',profile:{...defaultProfile(),enabled:true},mode:'Hybrid',aspect:1.25,evidencePolicy:'frame-matched-v1',snapshots:[{phase:'Top',position:'P4',t:.43,feedback:[make('bad','shaft'),make('good','elbow'),make('unknown','hip'),make('unknown','head')]}]};
 const report=formatReviewReport(review,'2026-12-30',()=>({sources:['manual placement'],missing:[],score:null}));
 assert.match(report,/0\.430 s/);assert.match(report,/Outside target/);assert.match(report,/manual placement/);assert.match(report,/Retest:/);assert.match(report,/1 on target; 0 near limit; 1 outside; 1 not measurable/);assert(!report.includes('<script>'));assert.match(report,/not a diagnosis/);
});

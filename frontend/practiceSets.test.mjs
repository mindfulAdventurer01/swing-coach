import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultProfile} from './.test/coaching.js';
import {newPractice,validPractice,revisionFor,revisionHeads,filterPractices,linkReview,linkedPracticeReviews,comparePracticeBaseline,practiceReport,localDay} from './.test/practiceSets.js';
import {validArchiveRecord,parseBackup} from './.test/archive.js';
const profile={...defaultProfile(),enabled:true};
const root=revisionFor({...newPractice(profile,'draft','2026-12-30','Keep head stable'),title:'Wedge practice',tags:['contact'],favorite:true},null,'root','2026-12-30T12:00:00Z');
const child=revisionFor({...root.payload,notes:'Better strike',status:'completed'},root,'child','2026-12-30T14:00:00Z');
const sibling=revisionFor({...root.payload,title:'Alternative',status:'active'},root,'sibling','2026-12-30T13:00:00Z');
test('immutable revisions retain parent and root; branch heads visible',()=>{
 assert.equal(root.payload.practiceId,'root');assert.equal(child.payload.practiceId,'root');assert.equal(child.payload.parentId,'root');
 assert.equal(root.payload.notes,'');assert.deepEqual(revisionHeads([root,child,sibling]).map(r=>r.id),['child','sibling']);
 assert.deepEqual(filterPractices([root,child,sibling],'better','completed').map(r=>r.id),['child']);
 assert.deepEqual(filterPractices([root,child,sibling],'contact','favorite').map(r=>r.id),['root','child','sibling']);
});
test('practice metadata validation and portable backup version guard',()=>{
 assert.equal(validArchiveRecord(root),true);assert.equal(validPractice({...root.payload,day:'2026-02-30'},root.id),false);
 assert.equal(validPractice({...root.payload,tags:['Tempo','tempo']},root.id),false);
 assert.equal(validPractice({...root.payload,camera:{...root.payload.camera,fps:-1}},root.id),false);
 assert.equal(validPractice({...root.payload,baselineId:'missing'},root.id),false);
 assert.equal(validPractice({...root.payload,parentId:root.id},root.id),false);
 assert.throws(()=>parseBackup({schema:1,records:[root]}));
 assert.deepEqual(parseBackup({schema:2,records:[root,child]}).records,[root,child]);
});
test('review links are unique; unlinking baseline clears it',()=>{
 let d=linkReview(root.payload,'A',true);d=linkReview(d,'A',true);assert.deepEqual(d.reviewIds,['A']);
 d={...d,baselineId:'A'};d=linkReview(d,'A',false);assert.equal(d.baselineId,null);assert.deepEqual(d.reviewIds,[]);
});
const review=(id,day,digest,state,extra={})=>({id,created:'2026-12-'+day+'T12:00:00Z',videoName:id+'.mp4',profile,aspect:1.77,mode:'Hybrid',evidencePolicy:'frame-matched-v1',clipIdentity:{size:100,fingerprint:{algorithm:'sampled-sha256-v1',digest:digest.repeat(64)}},snapshots:[{phase:'Top',position:'P4',t:1,feedback:[{id:'head',name:'Head',state,value:'0.1',target:'0.2',reason:'measured',action:'review',confidence:.9}]}],...extra});
const a=review('a','01','a','bad'),b=review('b','02','b','warn'),c=review('c','03','b','good'),d=review('d','04','d','good',{profile:{...profile,club:'Driver'}});
test('baseline excludes duplicates, older clips and mismatched contexts; counts only identical graded targets',()=>{
 const unknown=review('e','05','e','unknown'),older=review('old','01','f','good'),other=review('f','06','9','good');
 other.snapshots[0].feedback[0].target='different';
 const compared=comparePracticeBaseline(a,[a,b,c,d,unknown,older,other]);
 assert.deepEqual(compared.map(r=>[r.id,r.compared,r.toward]),[['b',1,1],['e',0,0],['f',0,0]]);
 assert.deepEqual(comparePracticeBaseline({...a,clipIdentity:undefined},[b]),[]);
 const set={...root.payload,reviewIds:['a','b','d','missing'],baselineId:'a'};
 const results=linkedPracticeReviews(set,[a,b,d]);assert.equal(results.missing,1);assert.deepEqual(results.matching.map(r=>r.id),['a','b']);
});
test('local date preserves selected calendar day',()=>assert.equal(localDay(new Date(2026,11,30,10)),'2026-12-30'));

test('comparison report retains per-checkpoint values and explicitly labels target state',()=>{
 const compared=comparePracticeBaseline(a,[b,c,d]);
 assert.equal(compared[0].metrics[0].beforeState,'bad');
 assert.equal(compared[0].metrics[0].afterState,'warn');
 const report=practiceReport(root.payload,a,compared,1);
 assert.match(report,/Baseline \| Retest/);assert.match(report,/not proof/);assert.match(report,/Unavailable linked reviews: 1/);
 assert.ok(!report.includes('c.mp4'));
});
test('a re-review of a clip already reviewed before baseline is not a later retest',()=>{
 const earlier=review('early','01','e','bad');const baseline=review('base','02','a','bad');const repeated=review('again','03','e','good');
 assert.deepEqual(comparePracticeBaseline(baseline,[earlier,baseline,repeated]),[]);
});

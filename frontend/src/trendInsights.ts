import type {Consistency} from './consistency.js';
export type Row=Consistency['rows'][number];
export function targetBand(row:Row){
 if(!row.graded||row.unit===':1')return null;
 // Show the original saved target. Its displayed values can be rounded.
 const upper=/^≤ (\d+(?:\.\d+)?)(°|%)(?: change from address| of address torso length)?$/.exec(row.target);
 if(upper&&upper[2]===row.unit)return [0,Number(upper[1])];
 const centered=/^(\d+(?:\.\d+)?)(°|%) ± (\d+(?:\.\d+)?)\2(?: of torso length)?$/.exec(row.target);
 if(!centered||centered[2]!==row.unit)return null;
 const c=Number(centered[1]),d=Number(centered[3]);
 return [Math.max(0,c-d),c+d];
}
export function insights(row:Row,n:number){
 if(![3,5,10].includes(n))throw Error('Choose a supported window.');
 const samples=row.samples;
 const means=samples.map((_,i)=>i+1<n?null:samples.slice(i+1-n,i+1).reduce((sum,s)=>sum+s.value,0)/n);
 let streak=0,best=0,end=-1,peak=-1,peakEnd=-1;
 const hits=samples.map((s,i)=>{
  streak=s.state==='good'?streak+1:0;
  if(streak>best){best=streak;end=i;}
  if(i+1<n)return null;
  const window=samples.slice(i+1-n,i+1);
  if(window.some(v=>v.state==='info'||v.state==='unknown'))return null;
  const count=window.filter(v=>v.state==='good').length;
  if(count>peak){peak=count;peakEnd=i;}
  return count;
 });
 const recent=hits.at(-1),before=hits.at(-1-n);
 const change=recent!=null&&before!=null&&samples.length>=2*n&&Date.parse(samples[samples.length-n-1].date)<Date.parse(samples[samples.length-n].date)?recent-before:null;
 const first=samples.findIndex(s=>s.state==='good');
 const next=!row.graded?'Review the timing and positions. This series has no graded practice target.':
 recent==null?'Save more comparable graded swings before interpreting this window.':
 change!==null&&change<0?'Fewer recent swings met the target. Compare a recent miss with an earlier on-target review and check the camera setup first.':
 recent===n?'Repeat the same shot at playing pace and log strike quality to check transfer.':
 change!==null&&change>0?'More swings met the target. Repeat the same rehearsal with the same club and check contact.':
 'Compare the last miss with your reference. Rehearse that checkpoint slowly and record another matched swing.';
 return {means,hits,streak,best,end,peak,peakEnd,first,change,recent,next};
}

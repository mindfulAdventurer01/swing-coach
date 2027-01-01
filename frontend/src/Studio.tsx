import {useState} from 'react';
import type {Snapshot} from './review';
import {summaryBullets} from './review';

const destinations=[
 ['coach','Swing coach','M4 4h16v16H4z M10 8l6 4-6 4z'],
 ['checkpoints','Checkpoints','M6 21V3m0 1h13l-3 4 3 4H6'],
 ['tools','Drawing tools','M4 16L16 4l4 4-12 12H4z M13 7l4 4'],
 ['targets','Practice targets','M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0'],
 ['review','Full review','M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h4'],
 ['compare','Compare','M3 5h7v14H3z M14 5h7v14h-7z'],
 ['library','Video library','M3 5h18v14H3z M9 8l6 4-6 4z M6 2h12'],
 ['archive','Practice archive','M3 3h18v5H3z M5 8v12h14V8 M10 12h4'],
 ['files','Session & export','M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5'],
 ['setup','Diagnostics','M3 12h5l3-8 3 16 3-8h4']
] as const;
export type Section=typeof destinations[number][0];
export function Navigation({active,go,recording}:{active:Section;recording:boolean;go:(key:Section)=>void}){
 const [compact,setCompact]=useState(()=>window.innerWidth<1180);
 return <nav aria-label="Workspace" className={'rail'+(compact?' compactRail':'')}>
 <button className="railToggle" aria-label={compact?'Expand navigation':'Collapse navigation'} aria-expanded={!compact} onClick={()=>setCompact(!compact)}>
 <svg viewBox="0 0 24 24"><path d="M3 5h18v14H3z M9 5v14"/></svg><span>Navigation</span></button>
 {destinations.map(([key,label,path])=><button key={key} disabled={recording&&!['coach','tools','checkpoints','targets'].includes(key)} title={label} aria-label={label} aria-current={active===key?'page':undefined} onClick={()=>go(key)}>
 <svg aria-hidden="true" viewBox="0 0 24 24"><path d={path}/></svg><span>{label}</span></button>)}
 </nav>;
}
export function SwingBrief({samples,preview,enabled,enable,go}:{samples:Snapshot[];preview:boolean;enabled:boolean;enable:()=>void;go:(key:Section)=>void}){
 const bullets=summaryBullets(samples);
 return <section className="brief" aria-label="Swing summary">
  <h3>Swing summary</h3>
  <p>{preview?'Estimated checkpoints · Confirm before relying on these results.':samples.length?'Confirmed checkpoints':'Tracking finished'}</p>
  <ul>{bullets.length?bullets.map(({kind,text})=><li key={text} className={kind}><strong>{kind==='keep'?'On target':kind==='work'?'Work on':'Measured'}</strong> {text}</li>):
  <li>{samples.length?'No reliable measurements at these positions. Check the landmarks.':'Mark Address, Top and Impact to compare positions.'}</li>}</ul>
  {!enabled&&<><p>To see strengths and misses, compare with your practice targets. Default ranges are experimental.</p>
   <button className="primary" onClick={enable}>Use practice targets</button></>}
  {enabled&&bullets.length>0&&bullets.every(b=>b.kind==='neutral')&&<p>No selected target applies to these measurements.</p>}
  <button className="textbtn" onClick={()=>go('targets')}>Edit targets</button>
 </section>;
}

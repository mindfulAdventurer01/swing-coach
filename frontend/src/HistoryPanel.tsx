import {useState} from 'react';
import {archiveApi,type RecordKind,type SearchResult} from './archive.js';
import {progressText} from './practiceFocus.js';
import {focusTrend,readFocusHistory,type SavedFocus} from './focusHistory.js';

export default function HistoryPanel({select}:{select:(kind:RecordKind,id:string)=>void}){
 const [query,setQuery]=useState(''),[scope,setScope]=useState('all'),[kind,setKind]=useState('all');
 const [phrase,setPhrase]=useState(false),[aliases,setAliases]=useState(true);
 const [found,setFound]=useState<SearchResult|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [saved,setSaved]=useState<SavedFocus[]>([]),[selected,setSelected]=useState(''),[status,setStatus]=useState('');
 const anchor=saved.find(r=>r.id===selected),trend=anchor&&focusTrend(saved,anchor.focus);
 async function search(){
  setBusy(true);setError('');setFound(null);
  try{setFound(await archiveApi.search({query,scope,kind,phrase,aliases}));}
  catch(e){setError(String(e));}finally{setBusy(false);}
 }
 async function load(id?:string){
  setBusy(true);setError('');setStatus('');
  try{
   const raw=await archiveApi.focuses(),rows=readFocusHistory(raw);
   setSaved(rows);setSelected(rows.find(r=>r.id===id)?.id??rows[0]?.id??'');
   setStatus(rows.length+' saved snapshots · '+(raw.length-rows.length)+' unreadable records skipped');
  }catch(e){setError(String(e));}finally{setBusy(false);}
 }
 return <details className="historySearch"><summary>Search notes and coaching history</summary>
 <form onSubmit={e=>{e.preventDefault();void search()}} onChange={()=>setFound(null)}>
 <fieldset disabled={busy}>
 <label>Find words in saved records<input required maxLength={160} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Try 7i thin contact"/></label>
 <div className="archiveSearch">
 <label>Search in<select value={scope} onChange={e=>setScope(e.target.value)}><option value="all">All indexed text</option><option value="notes">Notes and shot logs</option><option value="coaching">Coaching and grades</option></select></label>
 <label>Record type<select value={kind} onChange={e=>setKind(e.target.value)}><option value="all">All saved records</option><option value="workspace">Focus snapshots</option><option value="practice">Practice sets</option><option value="review">Reviews</option><option value="session">Session titles</option></select></label></div>
 <div className="syncBar"><label><input type="checkbox" checked={phrase} onChange={e=>setPhrase(e.target.checked)}/> Exact phrase</label>
 <label><input type="checkbox" disabled={phrase} checked={aliases&&!phrase} onChange={e=>setAliases(e.target.checked)}/> Golf abbreviations</label>
 <button className="primary" disabled={!query.trim()}>Search</button></div>
 </fieldset></form>
 <p className="hint">All words must match. Use DTL, FO, 3i–9i, PW, GW, SW or LW. Search checks saved records only. Select a match to use the archive controls below.</p>
 {found&&<><p role="status">{found.results.length} matches · {found.engine}</p><div className="historyHits">{found.results.map(r=><div className="drillCard" key={r.kind+r.id}>
 <button className="textbtn" onClick={()=>{select(r.kind,r.id);if(r.kind==="workspace")void load(r.id)}}>{r.name} · {r.club} {r.shot} · {r.kind}</button>
 <p>{new Date(r.created).toLocaleString()} · {r.excerpt}</p></div>)}</div></>}
 <h3>Progress across saved focuses</h3>
 <button className="secondary" disabled={busy} onClick={()=>void load()}>Load focus history</button>
 <p role="status">{busy?'Reading local archive…':error||status}</p>
 {anchor&&trend&&<>
 <label>Choose a snapshot<select value={selected} onChange={e=>setSelected(e.target.value)}>{saved.map(r=><option key={r.id} value={r.id}>{new Date(r.created).toLocaleString()} · {r.focus.profile.club} · {r.focus.position} {r.focus.name}</option>)}</select></label>
 <button className="secondary" onClick={()=>{
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([progressText(anchor.focus)],{type:'text/plain;charset=utf-8'}));
 link.download='saved-practice-progress.txt';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
 }}>Export selected progress (.txt)</button>
 <details open><summary>Read this snapshot without restoring it</summary><pre>{progressText(anchor.focus)}</pre></details>
 <p><strong>{trend.totals.hits} of {trend.totals.count} matching retests on target</strong> · {trend.totals.solid} of {trend.totals.logged} reported strikes solid</p>
 <p>{trend.next}</p>
 <p className="hint">Newest snapshot per comparable focus. Repeated retest clips count once. Dates show when snapshots were saved.</p>
 {trend.points.map(p=><button key={p.id} className="focusTrendRow" onClick={()=>setSelected(p.id)}><span>{new Date(p.created).toLocaleDateString()}</span><meter min={0} max={p.count} value={p.hits}/><span>{p.hits}/{p.count} on target</span></button>)}
 </>}
 {(saved.length>0||found||query)&&<button className="secondary" disabled={busy} onClick={()=>{setSaved([]);setFound(null);setQuery('');setStatus('');setError('')}}>Clear displayed history</button>}
 </details>;
}

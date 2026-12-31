import ConsistencyPanel from './ConsistencyPanel';
import {consistency} from './consistency';
import {useEffect,useRef,useState,useMemo} from 'react';
import type {Profile} from './coaching';
import type {Review} from './review';
import type {ArchiveList} from './archive';
import {archiveApi,downloadJson} from './archive';
import {clubs,shots,views,hands} from './scenarioCatalog';
import {comparePracticeBaseline,practiceReport,filterPractices,linkedPracticeReviews,linkReview,localDay,newPractice,revisionFor,revisionHeads} from './practiceSets';
import type {PracticeRevision,PracticeSet,CameraSetup} from './practiceSets';

type Props={archive:ArchiveList|null;profile:Profile;focus:string;onRefresh:()=>Promise<void>;onReview:(r:Review)=>void};
type Filter='all'|'favorite'|'planned'|'active'|'completed';
const date=(v:string)=>new Date(v).toLocaleString();
export default function PracticeSetsPanel({archive,profile,focus,onRefresh,onReview}:Props){
 const [records,setRecords]=useState<PracticeRevision[]>([]),[selected,setSelected]=useState<PracticeRevision|null>(null),[draft,setDraft]=useState<PracticeSet>(()=>newPractice(profile,'draft',localDay(),focus));
 const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[search,setSearch]=useState(''),[filter,setFilter]=useState<Filter>('all'),[tagText,setTagText]=useState(''),[linkSearch,setLinkSearch]=useState(''),[linkId,setLinkId]=useState(''),[history,setHistory]=useState<Review[]|null>(null),[dirty,setDirty]=useState(false);
 const generation=useRef(0);
 useEffect(()=>{const token=++generation.current;setHistory(null);if(!archive){setRecords([]);return;}archiveApi.practices().then(r=>{if(token===generation.current)setRecords(r);}).catch(e=>{if(token===generation.current)setNotice(String(e));});return()=>{generation.current++;};},[archive]);
 const heads=revisionHeads(records),filtered=filterPractices(heads,search,filter);
 const reviews=(archive?.records??[]).filter(r=>r.kind==='review'),reviewMap=new Map(reviews.map(r=>[r.id,r]));
 const update=<K extends keyof PracticeSet>(key:K,value:PracticeSet[K])=>{setDraft(d=>({...d,[key]:value}));setDirty(true);setHistory(null);};
 const camera=(key:keyof CameraSetup,value:string|number|null)=>{setDraft(d=>({...d,camera:{...d.camera,[key]:value}}));setDirty(true);setHistory(null);};
 const reset=(r:PracticeRevision|null)=>{
  if(dirty&&!confirm('Discard unsaved practice edits?'))return;
  const d=r?structuredClone(r.payload):newPractice(profile,'draft',localDay(),focus);
  setSelected(r);setDraft(d);setTagText(d.tags.join(', '));setHistory(null);setDirty(false);setNotice('');
 };
 const save=async()=>{setBusy(true);try{
  const tags=tagText.split(',').map(t=>t.trim()).filter(Boolean);
  const r=revisionFor({...draft,title:draft.title.trim(),tags},selected,crypto.randomUUID(),new Date().toISOString());
  await archiveApi.save(r);setSelected(r);setDraft(r.payload);setTagText(tags.join(', '));setDirty(false);setHistory(null);setRecords(old=>[r,...old.filter(x=>x.id!==r.id)]);setNotice('Practice revision saved. Previous revisions are preserved.');await onRefresh();
 }catch(e){setNotice(String(e));}finally{setBusy(false);}};
 const loadResults=async()=>{setBusy(true);try{
  const ids=draft.reviewIds, found:Review[]=[],missing:string[]=[];
  // Load individual linked reviews; a deleted link stays visible, while a
  // network failure is not labeled as a missing measurement.
  const all=await archiveApi.recent(true);const map=new Map(all.map(r=>[r.id,r]));
  for(const id of ids){const r=map.get(id);if(r)found.push(r);else missing.push(id);}
  setHistory(found);setNotice(missing.length?missing.length+' linked reviews unavailable in the archive.':'Linked reviews loaded.');
 }catch(e){setNotice(String(e));}finally{setBusy(false);}};
 const results=useMemo(()=>history?linkedPracticeReviews(draft,history):null,[history,draft]);
 const repeatability=useMemo(()=>results?.baseline?consistency(results.baseline,results.matching):null,[results]);
 const comparison=results?.baseline?comparePracticeBaseline(results.baseline,results.matching):[];
 const report=()=>{if(!results?.baseline)return;const blob=new Blob([practiceReport(draft,results.baseline,comparison,results.missing)],{type:'text/markdown;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='swing-coach-practice-report.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const linkOptions=reviews.filter(r=>!draft.reviewIds.includes(r.id)&&[r.name,r.club,r.shot,r.created].join(' ').toLowerCase().includes(linkSearch.trim().toLowerCase()));
 const revisions=selected?records.filter(r=>r.payload.practiceId===selected.payload.practiceId):[];
 const textField=(title:string,key:'goal'|'correction'|'expected'|'result'|'notes')=><label>{title}<textarea rows={2} maxLength={1000} value={draft[key]} onChange={e=>update(key,e.target.value)}/></label>;
 return <section className="practiceSets"><div className="panelTitle"><div><h3>Practice sets</h3><p>Organize multiple reviews around a specific practice goal.</p></div><button type="button" className="secondary" disabled={busy} onClick={()=>reset(null)}>New set</button></div>
 <div className="archiveSearch"><label>Search practice sets<input placeholder="Goal, tag, club or notes" value={search} onChange={e=>setSearch(e.target.value)}/></label><label>Show<select value={filter} onChange={e=>setFilter(e.target.value as Filter)}>{['all','favorite','planned','active','completed'].map(s=><option key={s} value={s}>{s}</option>)}</select></label></div>
 <label>Saved practice sets ({filtered.length} current revisions)<select value={selected?.id??''} onChange={e=>{const r=records.find(r=>r.id===e.target.value);if(r)reset(r);}} disabled={busy}><option value="">Select a saved practice set</option>{filtered.map(r=><option key={r.id} value={r.id}>{r.payload.favorite?'★ ':''}{r.payload.title} · {r.payload.day} · {r.payload.status}{heads.filter(h=>h.payload.practiceId===r.payload.practiceId).length>1?' · branch':''}</option>)}{selected&&!filtered.some(r=>r.id===selected.id)&&<option value={selected.id}>{selected.payload.title} · earlier or filtered revision</option>}</select></label>
 {!!revisions.length&&<label>Revision history<select value={selected?.id??''} onChange={e=>{const r=revisions.find(r=>r.id===e.target.value);if(r)reset(r);}} disabled={busy}>{revisions.map(r=><option key={r.id} value={r.id}>{date(r.created)} · {r.payload.status}{r.payload.parentId?' · revision':' · original'}</option>)}</select></label>}
 <form onSubmit={e=>{e.preventDefault();void save();}}><fieldset disabled={busy} className="practiceFields"><legend>{selected?'Edit practice revision':'New practice set'}</legend>
 <div className="practiceGrid"><label>Title<input required maxLength={120} value={draft.title} onChange={e=>update('title',e.target.value)} placeholder="e.g. 7-iron contact"/></label><label>Practice date<input type="date" required value={draft.day} onChange={e=>update('day',e.target.value)}/></label><label>Golfer (optional)<input maxLength={100} value={draft.golfer} onChange={e=>update('golfer',e.target.value)}/></label><label>Status<select value={draft.status} onChange={e=>update('status',e.target.value as PracticeSet['status'])}><option value="planned">Planned</option><option value="active">In progress</option><option value="completed">Completed</option></select></label>
 <label>Club<select value={draft.club} onChange={e=>update('club',e.target.value)}>{clubs.map(c=><option key={c}>{c}</option>)}</select></label><label>Shot<select value={draft.shot} onChange={e=>update('shot',e.target.value)}>{shots.map(s=><option key={s}>{s}</option>)}</select></label><label>View<select value={draft.view} onChange={e=>update('view',e.target.value as PracticeSet['view'])}>{views.map(v=><option key={v}>{v}</option>)}</select></label><label>Handedness<select value={draft.handed} onChange={e=>update('handed',e.target.value)}>{hands.map(h=><option key={h}>{h}</option>)}</select></label></div>
 <label className="practiceCheck"><input type="checkbox" checked={draft.favorite} onChange={e=>update('favorite',e.target.checked)}/> Favorite</label><label>Tags (comma-separated, up to 12)<input maxLength={500} value={tagText} onChange={e=>{setTagText(e.target.value);setDirty(true);}} placeholder="wedge, tempo, rehearsal"/></label>
 {textField('Practice goal','goal')}{textField('Selected correction or drill','correction')}{textField('Expected result','expected')}{textField('Actual result / ball-strike notes','result')}{textField('Additional notes','notes')}
 <details><summary>Camera setup</summary><label>Reuse camera setup<select value="" onChange={e=>{const r=records.find(r=>r.id===e.target.value);if(r)update('camera',{...r.payload.camera});}}><option value="">Choose a previous setup</option>{heads.filter(r=>r.payload.camera.label).map(r=><option key={r.id} value={r.id}>{r.payload.camera.label} · {r.payload.title}</option>)}</select></label><label>Setup name<input value={draft.camera.label} maxLength={100} onChange={e=>camera('label',e.target.value)} placeholder="Down the line tripod"/></label><div className="practiceGrid">{([['heightCm','Camera height (cm)',1000],['distanceCm','Distance (cm)',10000],['fps','Recorded FPS',1000]] as const).map(([k,label,max])=><label key={k}>{label}<input type="number" min={1} max={max} step="any" value={draft.camera[k]??''} onChange={e=>camera(k,e.target.value===''?null:Number(e.target.value))}/></label>)}</div><label>Setup notes<textarea rows={2} maxLength={500} value={draft.camera.notes} onChange={e=>camera('notes',e.target.value)}/></label></details>
 <h4>Linked archived reviews ({draft.reviewIds.length}/100)</h4><p className="hint">Save checkpoint reviews first. Links reference immutable reviews; the original videos stay on your device.</p>
 <label>Find archived review<input value={linkSearch} onChange={e=>setLinkSearch(e.target.value)} placeholder="Video, club or shot"/></label><div className="archiveActions"><select aria-label="Review to link" value={linkId} onChange={e=>setLinkId(e.target.value)}><option value="">Choose review</option>{linkOptions.map(r=><option key={r.id} value={r.id}>{r.name} · {r.club} {r.shot} · {date(r.created)}</option>)}</select><button type="button" className="secondary" disabled={!linkOptions.some(r=>r.id===linkId)||draft.reviewIds.length>=100} onClick={()=>{setDraft(d=>linkReview(d,linkId,true));setDirty(true);setHistory(null);setLinkId('');}}>Link review</button></div>
 {draft.reviewIds.map(id=><div className="practiceLink" key={id}><div>{reviewMap.get(id)?.name??'Unavailable review · '+id}{reviewMap.get(id)&&<small>{reviewMap.get(id)?.club} · {reviewMap.get(id)?.shot}</small>}</div><button type="button" className="secondary" disabled={!reviewMap.has(id)} onClick={()=>void archiveApi.get('review',id).then(r=>{if(r.kind==='review')onReview(r.payload);}).catch(e=>setNotice(String(e)))}>Open</button><button type="button" className="secondary" onClick={()=>{setDraft(d=>linkReview(d,id,false));setDirty(true);setHistory(null);}}>Unlink</button></div>)}
 <label>Baseline review<select value={draft.baselineId??''} onChange={e=>update('baselineId',e.target.value||null)}><option value="">No baseline</option>{draft.reviewIds.map(id=><option key={id} value={id}>{reviewMap.get(id)?.name??'Unavailable review'} · {id.slice(0,8)}</option>)}</select></label>
 <div className="archiveActions"><button type="submit" className="primary" disabled={!archive||!draft.title.trim()}>{selected?'Save new revision':'Save practice set'}</button>{selected&&<button type="button" className="secondary" onClick={()=>downloadJson(selected,'swing-coach-practice-revision.json')}>Export saved revision</button>}<button type="button" className="secondary" disabled={!archive||!draft.baselineId} onClick={()=>void loadResults()}>Compare linked reviews</button></div>
 </fieldset></form>
 {notice&&<p className="notice" role="status">{notice}</p>}
 {repeatability&&<ConsistencyPanel result={repeatability} onReview={onReview} scope="linked practice set"/>}
 {results&&<div className="trendList">{results.baseline&&<button className="secondary" type="button" onClick={report}>Export baseline comparison report</button>}<p className="hint">{results.linked.length} linked reviews found · {results.matching.length} match baseline context and grading policy · {results.missing} unavailable. Only later distinct sampled clips and identical graded checkpoint targets count.</p>{!comparison.length?<p className="notice">No eligible later retests. Baseline needs a sampled fingerprint and matching review evidence.</p>:comparison.map(r=><div className="trendRow" key={r.id}><strong>{r.name} · {date(r.date)}</strong><p>{r.compared} comparable graded observations · {r.toward} toward · {r.away} away · {r.same} unchanged</p>{r.metrics.length>0&&<details><summary>Matched checkpoint measurements</summary>{r.metrics.map((m,i)=><div className="practiceMetric" key={i}><strong>{m.phase} · {m.name}</strong><small>Target: {m.target}</small><span className={"flag "+m.beforeState}>{m.before}</span><span aria-hidden="true"> → </span><span className={"flag "+m.afterState}>{m.after}</span></div>)}</details>}</div>)}</div>}
 </section>;
}

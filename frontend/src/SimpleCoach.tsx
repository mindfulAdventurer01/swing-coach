import SketchPlayer from './SketchPlayer';
import {modes,promptFor,reportReview,type Mode,type ReportEntry} from './reports';
import CoachChat from './CoachChat';
import {useEffect,useRef,useState} from 'react';
import {swingReview,type Finding,type SwingReview,type Observations} from './findings';
import {videoDigest} from './videoDigest';
import {PracticePin,ThemePicker,useAppearance} from './Appearance';
import {tooLarge} from './analysisProgress';
import './simple.css';

type LocalEntry={digest:string;name:string;updated:number;current:boolean;analysisBytes:number;videoBytes:number;mime:string|null};
type Entry=LocalEntry|ReportEntry;
const entryMode=(item:Entry):Mode=>'source' in item?item.source:'offline';
const entryKey=(item:Entry)=>entryMode(item)==='offline'?item.digest:entryMode(item)+item.digest;
type Run={controller:AbortController;job?:string};
const groups=[
 ['keep','What went well'],['review','What to improve'],['observed','Worth checking'],
 ['focus','Next swing'],['note','Filming tip']
] as const;

function Feedback({points}:{points:Finding[]}){
 const allGood=points.some(p=>p.kind==='keep')&&points.every(p=>p.kind==='keep'||p.kind==='focus');
 return <div className="feedback">{groups.map(([kind,title])=>{
  const items=points.filter(p=>p.kind===kind);
  if(!items.length&&!(kind==='review'&&allGood))return null;
  return <section key={kind} className={items.length?kind:'clear'}>
   <h2>{title}</h2>
   {items.length?<ul>{items.map((p,i)=><li key={i}>
    {p.label&&<><strong>{p.label}</strong> — </>}{p.text}
   </li>)}</ul>:<p>No clear issue in the movements measured here.</p>}
  </section>;
 })}</div>;
}
const library='/api/library';
const retry='Couldn’t reach Swing Coach. Check that the local app is running and try again.';

export default function SimpleCoach(){
 const appearance=useAppearance();
 const input=useRef<HTMLInputElement>(null),active=useRef<Run|null>(null);
 const [local,setLocal]=useState<LocalEntry[]>([]);
 const [reports,setReports]=useState<ReportEntry[]>([]);
 const [issues,setIssues]=useState<string[]>([]),[online,setOnline]=useState(false);
 const [mode,setMode]=useState<Mode>('manual'),[digest,setDigest]=useState('');
 const [copyStatus,setCopyStatus]=useState('Copy prompt');
 const [prompt,setPrompt]=useState(''),[importError,setImportError]=useState('');
 const jsonInput=useRef<HTMLInputElement>(null);
 const entries:Entry[]=[...reports,...local].sort((a,b)=>b.updated-a.updated);
 const matching=reports.find(r=>r.source===mode&&r.digest===digest);
 const [loaded,setLoaded]=useState(0);
 const [clip,setClip]=useState<File|null>(null),[url,setUrl]=useState('');
 const [name,setName]=useState(''),[status,setStatus]=useState(''),[error,setError]=useState('');
 const [review,setReview]=useState<SwingReview>({points:[],tiles:[]}),[saved,setSaved]=useState(false);
 const player=useRef<HTMLVideoElement>(null);
 const [index,setIndex]=useState(0);
 const reps=review.reps;
 const {points,tiles}=reps?.[index]??review;
 const selectSwing=(i:number)=>{
  if(!reps?.[i])return;
  setIndex(i);
  if(player.current)player.current.currentTime=reps[i].seek;
 };
 const syncSwing=()=>{
  if(!player.current||!reps?.length)return;
  const time=player.current.currentTime;
  let next=0;
  while(next+1<reps.length&&reps[next+1].seek<=time+.005)next++;
  setIndex(next);
 };
 useEffect(syncSwing,[reps]);
 const [drag,setDrag]=useState(false);
 const refresh=async()=>{
  try{
   const r=await fetch(library,{cache:'no-store'});
   if(r.ok)setLocal((await r.json()).items.filter((e:LocalEntry)=>e.current&&e.analysisBytes>0));
  }catch{/* An unavailable history should never block analysis. */}
 };
 const refreshReports=async()=>{
  try{
   const r=await fetch('/api/reports',{cache:'no-store'});
   if(!r.ok)throw Error();
   const data=await r.json();
   setReports(data.items);setIssues(data.issues);setOnline(data.online);
   return data.items as ReportEntry[];
  }catch{setIssues(['Could not read the report library.']);return []}
 };
 const stop=()=>{
  const run=active.current;
  active.current=null;
  run?.controller.abort();
  if(run?.job)void fetch('/api/analysis-jobs/'+run.job+'/cancel',{method:'POST'}).catch(()=>{});
 };
 useEffect(()=>{
  void refresh();void refreshReports();
  const timer=setInterval(()=>void refreshReports(),5000);
  return ()=>{clearInterval(timer);stop()};
 },[]);
 useEffect(()=>{
  if(!clip){setUrl('');return}
  const src=URL.createObjectURL(clip);setUrl(src);
  return ()=>URL.revokeObjectURL(src);
 },[clip]);
 const open=async(source:File|Entry,method:Mode=source instanceof File?mode:entryMode(source),paid=false)=>{
  setMode(method);setCopyStatus('Copy prompt');setPrompt('');setImportError('');setDigest('');setLoaded(0);
  stop();
  const run:Run={controller:new AbortController()};
  active.current=run;
  const current=()=>active.current===run;
  const signal=run.controller.signal;
  const step=(text:string)=>{if(current())setStatus(text)};
  setIndex(0);setReview({points:[],tiles:[]});setError('');setSaved(false);setName(source.name);if(source!==clip)setClip(null);
  step('Checking your video…');
  try{
   const history=!(source instanceof File);
   let file=history?null:source;
   if(file&&(!file.size||tooLarge(file.size)))throw Error('Choose a video between 1 byte and 150 MB.');
   const digest=history?source.digest:await videoDigest(source);
   if(!current())return;
   setDigest(digest);
   if(history&&'videoBytes' in source&&source.videoBytes){
    const video=await fetch(library+'/'+digest+'/video',{signal,cache:'no-store'});
    if(video.ok){
     const stored=new File([await video.blob()],source.name,{type:source.mime||''});
     if(await videoDigest(stored)===digest)file=stored;
    }
   }
   if(!current())return;
   setClip(file);
   if(method!=='offline'){
    let response=await fetch('/api/reports/'+method+'/'+digest,{signal,cache:'no-store'});
    if(!current())return;
    if(response.status===404&&file){
     if(method==='manual'){setPrompt(promptFor(file.name,digest));return}
     if(!paid)return;
     step('Analyzing sampled frames with OpenAI…');
     const form=new FormData();form.append('file',file);
     response=await fetch('/api/online?confirm=true',{method:'POST',body:form,signal});
    }
    if(!response.ok)throw Error((await response.json()).detail||'Cannot load the report.');
    const report=await response.json();
    const latest=await refreshReports();
    if(!current())return;
    setLoaded(latest.find(r=>r.digest===digest&&r.source===method)?.id??0);
    setReview(reportReview(report));setSaved(true);
    return;
   }
   let result:Observations|undefined;
   const cached=await fetch(library+'/'+digest+'/analysis',{signal,cache:'no-store'}).catch(()=>null);
   if(!current())return;
   if(cached?.status===200)result=await cached.json();
   if(!result){
    if(!file||history)throw Error('This result is no longer available. Choose the original video again.');
    step('Finding the swing…');
    const body=new FormData();body.append('file',file);
    run.job=crypto.randomUUID();
    const response=await fetch('/api/analyze?job_id='+run.job,{method:'POST',body,signal});
    run.job=undefined;
    if(!response.ok){
     if(response.status===503)throw Error('Swing analysis isn’t installed. Start the app with the pose model and try again.');
     if(response.status===429)throw Error('The previous swing is still finishing. Try again in a moment.');
     throw Error('I couldn’t read this swing. Try an upright MP4, up to 45 seconds long.');
    }
    result=await response.json() as Observations;
   }
   if(!current())return;
   setReview(swingReview(result));
   setSaved(result.cached!==false);
   if(result.cached===false)setError('Your feedback is ready, but couldn’t be saved. Check free space on this computer.');
   void refresh();
  }catch(e){
   if(current())setError(e instanceof TypeError?retry:e instanceof Error?e.message:retry);
  }finally{
   if(current()){setStatus('');active.current=null}
  }
 };
 useEffect(()=>{
  if(matching&&matching.id!==loaded&&!status&&!error&&!active.current)void open(clip??matching,mode);
 },[matching?.id,loaded,status,error]);
 const importJson=async(file:File)=>{
  setImportError('');
  if(file.size>512*1024){setImportError('Choose a report up to 512 KiB.');return}
  const form=new FormData();form.append('file',file);
  try{
   const r=await fetch('/api/reports/import',{method:'POST',body:form});
   const data=await r.json();
   if(!r.ok)throw Error(data.detail||'Cannot import this JSON file.');
   const items=await refreshReports();
   const entry=items.find(item=>item.source==='manual'&&item.digest===data.digest);
   if(!entry)throw Error('Report saved. Reopen it from History.');
   if(clip&&digest!==data.digest){
    setImportError('This report belongs to a different video. It is available in History.');return;
   }
   await open(clip??entry,'manual');
  }catch(e){setImportError(e instanceof Error?e.message:retry)}
 };
 const choose=()=>input.current?.click();
 const chooseJson=()=>jsonInput.current?.click();
 const changeMode=(method:Mode)=>{
  setMode(method);setImportError('');setPrompt('');
  if(clip)void open(clip,method);
  else {stop();setName('');setDigest('');setError('');setStatus('')}
 };
 return <main className="coach" data-palette={appearance.palette} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setDrag(false)}} onDrop={e=>{
  e.preventDefault();setDrag(false);const file=e.dataTransfer.files[0];if(file)void (file.name.toLowerCase().endsWith('.json')?importJson(file):open(file));
 }}>
  <header><div className="logo"><svg viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="11"/><path d="M14 26V8l13 5-13 5" stroke="white" strokeWidth="2" fill="var(--light)"/><ellipse cx="14" cy="26" rx="7" ry="2" fill="none" stroke="white"/></svg><span>Swing Coach</span></div>
   <select className="mode" aria-label="Analysis mode" value={mode} disabled={!!status} onChange={e=>changeMode(e.target.value as Mode)}>
    {Object.entries(modes).map(([key,label])=><option key={key} value={key}>{label}</option>)}
   </select>
   <ThemePicker {...appearance}/>
   {entries.length>0&&<select aria-label="Swing history" value="" onChange={e=>{const item=entries.find(x=>entryKey(x)===e.target.value);if(item)void open(item)}}>
    <option value="" disabled>History</option>{entries.map(item=><option key={entryKey(item)} value={entryKey(item)}>{modes[entryMode(item)]} · {item.name} · {new Date(item.updated*1000).toLocaleString()}</option>)}
   </select>}
   {name&&<button onClick={choose}>New video</button>}
  </header>
  <input hidden ref={jsonInput} type="file" accept=".json,application/json" aria-label="Select ChatGPT file" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void importJson(f)}}/>
  {issues.length>0&&<p role="alert">Check swing_directory · {issues.join(', ')}</p>}
  {importError&&<p role="alert">{importError}</p>}
  <input hidden ref={input} type="file" accept="video/*" aria-label="Choose swing video" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void open(file)}}/>
  {!name?<section className={'welcome'+(drag?' drag':'')}>
   <PracticePin unlock={appearance.unlock}/>
   <h1>Review your swing</h1>
   {mode==='manual'?<>
    <p>Save your ChatGPT JSON in <code>swing_directory</code> or import it here.</p>
    <button className="upload" onClick={chooseJson}>Import ChatGPT JSON</button>
    <button className="textbtn" onClick={choose}>Choose video</button>
    <small className="hint">Choose a video to get its ChatGPT prompt or open matching feedback.</small>
   </>:<><p>Drop in a video of your practice swings for a few coaching tips.</p>
   <button className="upload" onClick={choose}>Choose video</button><small>{mode==='online'?'Paid analysis requires confirmation':'Analyzed on this computer'} · Up to 45 seconds</small></>}
  </section>:<section className={'results'+(!url?' textOnly':'')}>
   {(url||tiles.length>0)&&<div className="swing">
   {url&&clip&&<SketchPlayer key={url} player={player} file={clip} url={url} starts={reps?.map(r=>r.seek)??[]} sync={syncSwing} onError={()=>setUrl('')}/>}
   {tiles.length>0&&<section className="metrics" aria-label="Swing measurements">
    <h2>Swing measurements <span>Estimated from video</span></h2>
    <dl>{tiles.map(tile=><div key={tile.label}>
     <dt>{tile.label}</dt><dd>{tile.value}<small>{tile.detail}</small></dd>
    </div>)}</dl>
   </section>}
   </div>}
   <article aria-live="polite"><h1>{status||(prompt?'Get your review':mode==='online'&&!points.length?'Online analysis':'Swing feedback')}</h1><p className="filename">{name}</p>
    {reps&&reps.length>1&&<select className="reps" aria-label="Practice swing" value={index} onChange={e=>selectSwing(Number(e.target.value))}>
     {reps.map((rep,i)=><option key={i} value={i}>Swing {i+1} of {reps.length} · {rep.seek.toFixed(1)} s</option>)}
    </select>}
    {prompt&&<>
     <p>Attach this video in ChatGPT and paste the prompt below. Save the returned JSON in <code>swing_directory</code> or import it here.</p>
     <textarea aria-label="ChatGPT prompt" readOnly value={prompt} onFocus={e=>e.target.select()}/>
     <button onClick={async()=>{
      try{await navigator.clipboard.writeText(prompt);setCopyStatus('Copied')}
      catch{setCopyStatus('Select the prompt above and copy it')}
     }}>{copyStatus}</button>
     <button onClick={chooseJson}>Import ChatGPT JSON</button>
    </>}
    {mode==='manual'&&points.length>0&&<button className="textbtn" onClick={chooseJson}>Import another report</button>}
    {mode==='online'&&clip&&!points.length&&!status&&!error&&<>
     <p>{online?'This sends sampled video frames to OpenAI and incurs API charges. No audio is sent.':'Online analysis requires a server API key. See README.md.'}</p>
     {online&&<button onClick={()=>void open(clip,'online',true)}>Send frames · Paid analysis</button>}
    </>}
    {status&&<progress aria-label="Analyzing swing"/>}
    {points.length>0&&<><Feedback points={points}/>
     <small>{saved?'Saved locally · ':''}Estimates from this camera view</small></>}
    {error&&<p role="alert">{error}</p>}
    {!status&&!url&&points.length>0&&<p>Choose the original video to watch it alongside these notes.</p>}
    {points.length>0&&<CoachChat key={mode+digest+index+':'+loaded} points={points} tiles={tiles} swing={index+1} pause={()=>player.current?.pause()}/>}
   </article>
  </section>}
 </main>;
}

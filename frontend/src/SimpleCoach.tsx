import {useEffect,useRef,useState} from 'react';
import {swingReview,type SwingReview,type Observations} from './findings';
import {videoDigest} from './VideoLibrary';
import {tooLarge} from './analysisProgress';
import './simple.css';

type Entry={digest:string;name:string;updated:number;current:boolean;analysisBytes:number;videoBytes:number;mime:string|null};
type Run={controller:AbortController;job?:string};
const labels={observed:'Movement',keep:'Keep doing',review:'Watch for',focus:'Next swing',note:'Try this'};
const library='/api/library';
const retry='Couldn’t reach Swing Coach. Check that the local app is running and try again.';

export default function SimpleCoach(){
 const input=useRef<HTMLInputElement>(null),active=useRef<Run|null>(null);
 const [entries,setEntries]=useState<Entry[]>([]);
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
   if(r.ok)setEntries((await r.json()).items.filter((e:Entry)=>e.current&&e.analysisBytes>0));
  }catch{/* An unavailable history should never block analysis. */}
 };
 const stop=()=>{
  const run=active.current;
  active.current=null;
  run?.controller.abort();
  if(run?.job)void fetch('/api/analysis-jobs/'+run.job+'/cancel',{method:'POST'}).catch(()=>{});
 };
 useEffect(()=>{void refresh();return stop},[]);
 useEffect(()=>{
  if(!clip){setUrl('');return}
  const src=URL.createObjectURL(clip);setUrl(src);
  return ()=>URL.revokeObjectURL(src);
 },[clip]);
 const open=async(source:File|Entry)=>{
  stop();
  const run:Run={controller:new AbortController()};
  active.current=run;
  const current=()=>active.current===run;
  const signal=run.controller.signal;
  const step=(text:string)=>{if(current())setStatus(text)};
  setIndex(0);setReview({points:[],tiles:[]});setError('');setSaved(false);setName(source.name);setClip(null);setUrl('');
  step('Checking your video…');
  try{
   const history=!(source instanceof File);
   let file=history?null:source;
   if(file&&(!file.size||tooLarge(file.size)))throw Error('Choose a video between 1 byte and 150 MB.');
   const digest=history?source.digest:await videoDigest(source);
   if(!current())return;
   if(history&&source.videoBytes){
    const video=await fetch(library+'/'+digest+'/video',{signal,cache:'no-store'});
    if(video.ok){
     const stored=new File([await video.blob()],source.name,{type:source.mime||''});
     if(await videoDigest(stored)===digest)file=stored;
    }
   }
   if(!current())return;
   setClip(file);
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
 const choose=()=>input.current?.click();
 return <main className="coach" onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setDrag(false)}} onDrop={e=>{
  e.preventDefault();setDrag(false);const file=e.dataTransfer.files[0];if(file)void open(file);
 }}>
  <header><div className="logo"><svg viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="11"/><path d="M14 26V8l13 5-13 5" stroke="white" strokeWidth="2" fill="#a8e2b3"/><ellipse cx="14" cy="26" rx="7" ry="2" fill="none" stroke="white"/></svg>Swing Coach</div>
   {entries.length>0&&<select aria-label="Swing history" value="" onChange={e=>{const item=entries.find(x=>x.digest===e.target.value);if(item)void open(item)}}>
    <option value="" disabled>History</option>{entries.map(item=><option key={item.digest} value={item.digest}>{item.name} · {new Date(item.updated*1000).toLocaleString()}</option>)}
   </select>}
   {name&&<button onClick={choose}>New video</button>}
  </header>
  <input hidden ref={input} type="file" accept="video/*" aria-label="Choose swing video" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void open(file)}}/>
  {!name?<section className={'welcome'+(drag?' drag':'')}>
   <svg viewBox="0 0 260 108" aria-hidden="true"><ellipse cx="128" cy="84" rx="118" ry="20" fill="#d8e9da"/><path d="M12 85Q51 55 118 74T245 79Q199 103 139 91T12 85" fill="#9fceb0"/><ellipse cx="161" cy="82" rx="13" ry="3" fill="#184738"/><path d="M161 82V12" stroke="#174b38" strokeWidth="3"/><path d="M163 12q12-6 25 0t26 0v23q-12 6-26 0t-25 0" fill="#df7747"/><circle cx="84" cy="72" r="9" fill="white" stroke="#8fbaa4"/></svg>
   <h1>Review your swing</h1><p>Drop in a video of your practice swings for a few coaching tips.</p>
   <button onClick={choose}>Choose video</button><small>Analyzed on this computer · Up to 45 seconds</small>
  </section>:<section className={'results'+(!url?' textOnly':'')}>
   {(url||tiles.length>0)&&<div className="swing">
   {url&&<video ref={player} onTimeUpdate={syncSwing} onSeeked={syncSwing} key={url} controls playsInline preload="metadata" src={url} onError={()=>{setUrl('')}}/>}
   {tiles.length>0&&<section className="metrics" aria-label="Swing measurements">
    <h2>Swing measurements <span>Estimated from video</span></h2>
    <dl>{tiles.map(tile=><div key={tile.label}>
     <dt>{tile.label}</dt><dd>{tile.value}<small>{tile.detail}</small></dd>
    </div>)}</dl>
   </section>}
   </div>}
   <article aria-live="polite"><h1>{status||'Swing feedback'}</h1><p className="filename">{name}</p>
    {reps&&reps.length>1&&<select className="reps" aria-label="Practice swing" value={index} onChange={e=>selectSwing(Number(e.target.value))}>
     {reps.map((rep,i)=><option key={i} value={i}>Swing {i+1} of {reps.length} · {rep.seek.toFixed(1)} s</option>)}
    </select>}
    {status&&<progress aria-label="Analyzing swing"/>}
    {points.length>0&&<><ul>{points.map(p=><li key={p.text} className={p.kind}><strong>{labels[p.kind]}</strong>{p.text}</li>)}</ul>
     <small>{saved?'Saved locally · ':''}Estimates from this camera view</small></>}
    {error&&<p role="alert">{error}</p>}
    {!status&&!url&&points.length>0&&<p>Choose the original video to watch it alongside these notes.</p>}
   </article>
  </section>}
 </main>;
}

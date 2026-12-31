import React,{useEffect,useRef,useState} from 'react';
import {moviePlan,type MovieLayers} from './movie';
import type {VideoIndex} from './videoTime';

type Props=Omit<MovieLayers,'index'|'speed'>&{file:File;index:VideoIndex|null;ready:boolean;pause:()=>void};
export default function MovieExport(props:Props){
 const [speed,setSpeed]=useState(1),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const job=useRef<AbortController|null>(null);
 useEffect(()=>{setMessage('');setBusy(false);return()=>{job.current?.abort();job.current=null}},[props.file]);
 const reason=!props.ready?'Requires local FFmpeg and ffprobe.':!props.index?'Select Read frame timestamps first.':props.clock!=='presentation'?'Requires presentation-clock annotations.':'';
 async function start(){
  if(!props.index||job.current)return;
  props.pause();
  const controller=new AbortController();job.current=controller;setBusy(true);setMessage('Preparing the selected layers…');
  try{
   const plan=moviePlan({...props,index:props.index,speed});
   const overlay=new Blob([JSON.stringify(plan)],{type:'application/json'});
   if(overlay.size>950000)throw Error('Overlay data exceeds 950 KB. Hide a layer or shorten the recording.');
   const body=new FormData();body.append('file',props.file);body.append('overlay',overlay,'overlay.json');
   setMessage('Encoding locally and checking frame timestamps…');
   const response=await fetch('/api/annotated-movie',{method:'POST',body,signal:controller.signal});
   if(!response.ok)throw Error((await response.json().catch(()=>null))?.detail||'Movie export failed.');
   const blob=await response.blob();controller.signal.throwIfAborted();
   if(blob.type!=='video/mp4'||!blob.size)throw Error('Invalid MP4 response.');
   const url=URL.createObjectURL(blob),link=document.createElement('a');
   link.href=url;link.download='swing-review-'+speed+'x.mp4';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
   setMessage('MP4 prepared. '+plan.frames.length+' frames have individual overlays, with '+plan.guides.length+' persistent guides.');
  }catch(e){if(job.current===controller)setMessage(controller.signal.aborted?'Download cancelled. Local encoding may finish in the background.':String(e));}
  finally{if(job.current===controller){job.current=null;setBusy(false)}}
 }
 return <section className="panel movieExport"><h2>Annotated swing video</h2>
  <p className="hint">Export a silent MP4 using enabled joints, drawings and guides. Confirmed checkpoints appear on their matched frames. Live flags add the highest priority practice result at each checkpoint.</p>
  <div className="syncBar"><label className="compact">Export speed <select value={speed} disabled={busy} onChange={e=>setSpeed(+e.target.value)}>{[1,.5,.25].map(s=><option key={s} value={s}>{s}×</option>)}</select></label>
  <button className="primary" disabled={!!reason||busy} onClick={start}>Export annotated MP4</button>
  {busy&&<button className="secondary" onClick={()=>job.current?.abort()}>Cancel movie export</button>}
  <span className="hint">Up to 45 seconds, 3,600 frames and 1,280 pixels on the long side.</span></div>
  {(reason||message)&&<p className="notice" role="status">{reason||message}</p>}
 </section>;
}

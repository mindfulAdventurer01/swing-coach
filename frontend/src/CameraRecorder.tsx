import React,{useEffect,useRef,useState} from 'react';
import {cameraConstraints,preferredVideoMime,RecordingBuffer,RECORD_SECONDS,recordingName,canReviewOriginal,finalizeCameraFile} from './cameraRecording';
import type {CaptureQuality} from './cameraRecording';
type Stage='idle'|'requesting'|'preview'|'recording'|'stopping'|'recorded'|'finalizing';
export default function CameraRecorder({onClose,onUse,finalizeReady}:{onClose:()=>void;onUse:(file:File)=>void;finalizeReady:boolean}){
 const [stage,setStage]=useState<Stage>('idle'),[quality,setQuality]=useState<CaptureQuality>('1080p30'),[devices,setDevices]=useState<MediaDeviceInfo[]>([]),[device,setDevice]=useState(''),[stream,setStream]=useState<MediaStream|null>(null),[clip,setClip]=useState<File|null>(null),[clipUrl,setClipUrl]=useState(''),[elapsed,setElapsed]=useState(0),[notice,setNotice]=useState(''),[originalReady,setOriginalReady]=useState(false);
 const camera=useRef<MediaStream|null>(null),preview=useRef<HTMLVideoElement>(null),recorder=useRef<MediaRecorder|null>(null),timer=useRef<number|undefined>(undefined),generation=useRef(0),started=useRef(0),failure=useRef(''),abort=useRef<AbortController|null>(null),buffer=useRef<RecordingBuffer|null>(null),stageRef=useRef<Stage>('idle');
 const set=(s:Stage)=>{stageRef.current=s;setStage(s)};
 const stopTracks=()=>{camera.current?.getTracks().forEach(t=>{t.onended=null;t.stop()});camera.current=null;setStream(null)};
 const stopTimer=()=>{window.clearInterval(timer.current);timer.current=undefined};
 const stopRecording=()=>{
  const rec=recorder.current;stopTimer();
  if(rec&&rec.state!=='inactive'){set('stopping');try{rec.stop()}catch{stopTracks();set('idle');setNotice('Recording stopped unexpectedly. No usable clip retained.');}}
 };
 useEffect(()=>()=>{generation.current++;abort.current?.abort();stopTimer();const r=recorder.current;if(r&&r.state!=='inactive'){r.ondataavailable=null;r.onstop=null;r.onerror=null;try{r.stop()}catch{}}camera.current?.getTracks().forEach(t=>{t.onended=null;t.stop()});camera.current=null;buffer.current?.discard();},[]);
 useEffect(()=>{if(preview.current&&stream){preview.current.srcObject=stream;void preview.current.play().catch(()=>setNotice('Camera preview could not play. Reopen the camera or import a recording.'));}},[stream]);
 useEffect(()=>{if(!clip){setClipUrl('');return;}const url=URL.createObjectURL(clip);setClipUrl(url);return()=>URL.revokeObjectURL(url)},[clip]);
 const enabled=typeof navigator!=='undefined'&&!!navigator.mediaDevices?.getUserMedia&&typeof MediaRecorder!=='undefined';
 const open=async()=>{
  if(!enabled||!['idle','preview','recorded'].includes(stageRef.current))return;
  const gen=++generation.current;stopTracks();setClip(null);setOriginalReady(false);set('requesting');setNotice('Requesting video-only camera access…');
  try{
   const s=await navigator.mediaDevices.getUserMedia(cameraConstraints(quality,device));
   if(gen!==generation.current){s.getTracks().forEach(t=>t.stop());return;}
   camera.current=s;setStream(s);set('preview');setNotice('Camera ready. Frame your full body and club, then start recording.');
   for(const track of s.getVideoTracks())track.onended=()=>{if(gen!==generation.current)return;failure.current='Camera disconnected. Record another clip.';buffer.current?.discard();if(recorder.current?.state==='recording')stopRecording();else{stopTracks();set('idle');setNotice(failure.current)}};
   try{const list=await navigator.mediaDevices.enumerateDevices();if(gen===generation.current)setDevices(list.filter(d=>d.kind==='videoinput'));}catch{}
  }catch(e){if(gen===generation.current){set('idle');setNotice(e instanceof DOMException&&e.name==='NotAllowedError'?'Camera permission denied. Allow access in browser settings or import an existing video.':e instanceof Error?e.message:'Camera unavailable. Import an existing video.');}}
 };
 const start=()=>{
  if(stageRef.current!=='preview'||!camera.current)return;
  const mime=preferredVideoMime(m=>MediaRecorder.isTypeSupported(m));
  if(!mime){setNotice('This browser has no supported MP4/WebM recording format. Import a video instead.');return;}
  const gen=generation.current,b=new RecordingBuffer();buffer.current=b;failure.current='';setElapsed(0);
  try{
   const r=new MediaRecorder(camera.current,{mimeType:mime,videoBitsPerSecond:quality==='1080p60'?12_000_000:6_000_000});recorder.current=r;
   r.ondataavailable=e=>{if(gen!==generation.current)return;if(!b.add(e.data)){failure.current='Recording exceeded the memory limit. Record a shorter clip.';stopRecording();}else if((performance.now()-started.current)/1000>=RECORD_SECONDS&&r.state==='recording')stopRecording();};
   r.onerror=()=>{if(gen!==generation.current)return;failure.current='The browser recorder failed. Try another camera or import a video.';b.discard();if(r.state!=='inactive')stopRecording();else{stopTracks();set('idle');setNotice(failure.current)}};
   r.onstop=()=>{if(gen!==generation.current)return;stopTimer();stopTracks();recorder.current=null;
    if(failure.current){b.discard();set('idle');setNotice(failure.current);return;}
    const type=r.mimeType||mime,out=b.finish(type);
    if(!out){set('idle');setNotice('No recording data captured. Try again.');return;}
    const file=new File([out],recordingName(type),{type});setClip(file);setOriginalReady(false);set('recorded');setNotice('Recording captured locally. Save the original, or finalize a seekable video for review.');
   };
   r.start(250);started.current=performance.now();set('recording');setNotice('Recording video only. Stops automatically at about 40 seconds.');
   timer.current=window.setInterval(()=>{const seconds=(performance.now()-started.current)/1000;setElapsed(Math.min(RECORD_SECONDS,seconds));if(seconds>=RECORD_SECONDS)stopRecording()},250);
  }catch(e){b.discard();recorder.current=null;setNotice(e instanceof Error?e.message:'Could not start camera recording.');}
 };
 const checkOriginal=(v:HTMLVideoElement)=>setOriginalReady(canReviewOriginal(v.duration,v.videoWidth,v.videoHeight,v.seekable.length?v.seekable.end(v.seekable.length-1):0));
 const save=()=>{if(!clip)return;const u=URL.createObjectURL(clip),a=document.createElement('a');a.href=u;a.download=clip.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 const use=async()=>{
  if(!clip||stageRef.current!=='recorded')return;
  if(!finalizeReady){if(originalReady)onUse(clip);else setNotice('The original is not seekable. Save it and finalize with local FFmpeg or use a supported video import.');return;}
  const gen=generation.current,ctl=new AbortController();abort.current=ctl;set('finalizing');setNotice('Finalizing the selected recording locally without re-encoding…');
  try{const file=await finalizeCameraFile(clip,ctl.signal);if(gen===generation.current&&!ctl.signal.aborted)onUse(file);}
  catch(e){if(gen===generation.current&&!ctl.signal.aborted){set('recorded');setNotice(e instanceof Error?e.message:'Finalization failed; original retained.');}}
  finally{if(gen===generation.current){abort.current=null;if(ctl.signal.aborted){set('recorded');setNotice('Finalization cancelled; original retained.');}}}
 };
 const active=['requesting','recording','stopping','finalizing'].includes(stage);
 return <section className="panel cameraPanel"><div className="panelTitle"><div><h2>Record your swing</h2><p>Video-only capture on this device. No microphone or cloud upload. Finish or close the recorder to open other workspaces.</p></div><button className="secondary" onClick={onClose}>{clip||active?'Discard & close':'Close'}</button></div>
 {!enabled?<p className="notice">Camera recording is unavailable in this browser/context. Use Import video. Camera permission requires a supported secure context (local loopback or HTTPS).</p>:<>
 <div className="configGrid"><label>Camera<select value={device} disabled={active} onChange={e=>setDevice(e.target.value)}><option value="">Default camera</option>{devices.map((d,i)=><option key={d.deviceId} value={d.deviceId}>{d.label||'Camera '+(i+1)}</option>)}</select></label><label>Requested capture quality<select value={quality} disabled={active} onChange={e=>setQuality(e.target.value as CaptureQuality)}><option value="720p30">720p / 30 fps</option><option value="1080p30">1080p / 30 fps</option><option value="1080p60">1080p / 60 fps</option></select></label></div>
 {stream&&<div className="cameraPreview"><video ref={preview} autoPlay muted playsInline/><span className="videoBadge">{stage==='recording'?'● Recording '+elapsed.toFixed(1)+' s':'Live preview'}</span></div>}
 {stream&&<p className="hint">Actual camera setting: {stream.getVideoTracks()[0]?.getSettings().width||'—'} × {stream.getVideoTracks()[0]?.getSettings().height||'—'} · {stream.getVideoTracks()[0]?.getSettings().frameRate?.toFixed(1)||'—'} fps (reported setting, not verified capture time).</p>}
 {clipUrl&&<div className="cameraPreview"><video key={clipUrl} src={clipUrl} controls playsInline muted preload="metadata" onLoadedMetadata={e=>checkOriginal(e.currentTarget)} onDurationChange={e=>checkOriginal(e.currentTarget)} onLoadedData={e=>checkOriginal(e.currentTarget)} onProgress={e=>checkOriginal(e.currentTarget)}/></div>}
 <div className="cameraActions">{['idle','preview','recorded'].includes(stage)&&<button className="secondary" onClick={open}>{stage==='idle'?'Enable camera':stage==='preview'?'Apply camera settings':'Record another (discard current)'}</button>}{stage==='preview'&&<button className="primary" onClick={start}>Start recording</button>}{stage==='recording'&&<button className="primary" onClick={stopRecording}>Stop recording</button>}{stage==='recorded'&&<><button className="secondary" onClick={save}>Save original</button><button className="primary" onClick={use} disabled={!finalizeReady&&!originalReady}>{finalizeReady?'Finalize & review recording':'Review original recording'}</button></>}{stage==='finalizing'&&<button className="secondary" onClick={()=>abort.current?.abort()}>Cancel finalization</button>}</div>
 {notice&&<p className="notice" role="status">{notice}</p>}<p className="hint">Camera settings are requests. The 40-second / 120-MiB compressed recording limit keeps analysis bounded; no audio. Finalization, if available, uses only the local Swing Coach server. Save the finalized video from the main workspace before replacing it.</p></>}
 </section>;
}

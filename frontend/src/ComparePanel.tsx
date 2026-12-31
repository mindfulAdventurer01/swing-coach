import React,{useEffect,useMemo,useRef,useState} from 'react';
import type {Frame,Marks,Pose,Profile} from './coaching';
import {evaluate,nearest,phaseAt} from './coaching';
import {canMark,checkpointNames} from './checkpoints';
import {positionAt,positionPhase,validPositionMarks,canSetPosition,corePosition} from './positions';
import type {DetailMarks} from './positions';
import {compareTiming,makeAlignment,makeElapsedAlignment,mapTime} from './alignment';
import {stepTarget,annotationLookup,seekForFrame} from './videoTime';
import {buildPersonalProfile} from './personalReference';
import {contextKey} from './scenarioCatalog';
import type {ClubProofs} from './clubEvidence';
import {resolvePose} from './annotations';
import {auditPoseTimeline,MAX_PTS_ERROR,matchIndexedTime} from './poseEvidence';
import type {PoseMeta} from './poseEvidence';
import {checkpointPlan,ghostEligible} from './comparison';
import {buildCheckpointSheet} from './contactSheet';
import type {Drawing,AnalysisMode} from './annotations';
import {readSessionFile} from './session';
import type {AnnotationClock,VideoIndex} from './videoTime';
type Props={primaryFile:File|null;captureReady:boolean;primaryAnnotationClock:AnnotationClock;primaryDrawingsAt:(t:number)=>Drawing[];primaryUrl:string;primaryName:string;primaryMarks:Marks;primaryDetails:DetailMarks;primaryProfile:Profile;primaryDuration:number;primaryFps:number;primaryIndex:VideoIndex|null;primaryAspect:number;primaryPoseAt:(t:number)=>Pose;onOpen?:()=>void;onApplyPersonalReference?:(profile:Profile)=>boolean};
const sec=(t:number)=>Number.isFinite(t)?t.toFixed(2)+' s':'—';
const checkpointsValid=(m:Marks,d:number)=>checkpointNames.every(n=>m[n]===undefined||(Number.isFinite(m[n])&&m[n]!>=0&&m[n]!<=d&&canMark(m,n,m[n]!)));
export default function ComparePanel({primaryFile,captureReady,primaryAnnotationClock,primaryDrawingsAt,primaryUrl,primaryName,primaryMarks,primaryDetails,primaryProfile,primaryDuration,primaryFps,primaryIndex,primaryAspect,primaryPoseAt,onOpen,onApplyPersonalReference}:Props){
 const [refFile,setRefFile]=useState<File|null>(null),[refUrl,setRefUrl]=useState(''),[refDuration,setRefDuration]=useState(0),[refTime,setRefTime]=useState(0),[primaryTime,setPrimaryTime]=useState(0),[refMarks,setRefMarks]=useState<Marks>({}),[refDetails,setRefDetails]=useState<DetailMarks>({}),[refProfile,setRefProfile]=useState<Profile|null>(null),[refSession,setRefSession]=useState<{fps:number;mode:AnalysisMode;manual:Record<string,Pose>;drawings:Record<string,Drawing[]>;guides:Drawing[];frames:Frame[];clubFrames:Frame[];clubProofs:ClubProofs;annotationClock:AnnotationClock;frameIndex:VideoIndex|null;poseMeta:PoseMeta|null}|null>(null),[refAspect,setRefAspect]=useState(0),[speed,setSpeed]=useState(.5),[playMode,setPlayMode]=useState<'phase'|'elapsed'|'independent'>('phase'),[playing,setPlaying]=useState(false),[notice,setNotice]=useState(''),[primaryReady,setPrimaryReady]=useState(false),[refReady,setRefReady]=useState(false);
 const [ghost,setGhost]=useState(false),[opacity,setOpacity]=useState(.35),[exportProgress,setExportProgress]=useState(''),[refSpeed,setRefSpeed]=useState(1);
 const ghostCanvas=useRef<HTMLCanvasElement>(null),exportAbort=useRef<AbortController|null>(null),playTicket=useRef(0);
 const [draft,setDraft]=useState<Profile|null>(null);
 const primary=useRef<HTMLVideoElement>(null),reference=useRef<HTMLVideoElement>(null),pick=useRef<HTMLInputElement>(null),syncLoop=useRef(0),generation=useRef(0),sessionTicket=useRef(0);
 const [primaryPresented,setPrimaryPresented]=useState<number|null>(null),[refPresented,setRefPresented]=useState<number|null>(null);
 const phaseAlignment=useMemo(()=>makeAlignment(primaryMarks,refMarks,primaryDuration,refDuration,primaryDetails,refDetails),[primaryMarks,refMarks,primaryDuration,refDuration,primaryDetails,refDetails]);
 const elapsedAlignment=useMemo(()=>makeElapsedAlignment(primaryMarks,refMarks,primaryDuration,refDuration),[primaryMarks,refMarks,primaryDuration,refDuration]);
 const alignment=playMode==='phase'?phaseAlignment:playMode==='elapsed'?elapsedAlignment:null;
 const active=alignment!==null&&primaryReady&&refReady;
 const timing=phaseAlignment?compareTiming(phaseAlignment):[];
 const mapped=alignment?mapTime(primaryTime,alignment):null;
 const contextMatches=refProfile?primaryProfile.club===refProfile.club&&primaryProfile.shot===refProfile.shot&&primaryProfile.view===refProfile.view&&primaryProfile.handed===refProfile.handed:null;
 useEffect(()=>()=>{exportAbort.current?.abort();playTicket.current++;},[primaryUrl,refUrl]);
 useEffect(()=>{if(!refUrl)return;return()=>URL.revokeObjectURL(refUrl)},[refUrl]);
 useEffect(()=>{generation.current++;setPrimaryTime(0);setPrimaryReady(false);setPlaying(false);primary.current?.pause();reference.current?.pause();},[primaryUrl]);
 // Actual presented PTS, not a seek request or expected phase-map time.
 useEffect(()=>{
  setPrimaryPresented(null);setRefPresented(null);
  const observe=(el:HTMLVideoElement|null,update:(t:number|null)=>void)=>{
   if(!el||typeof el.requestVideoFrameCallback!=='function')return ()=>{};
   let stop=false,id=0;const seeking=()=>update(null);
   const tick=(_n:number,m:VideoFrameCallbackMetadata)=>{if(stop)return;if(!el.seeking&&Number.isFinite(m.mediaTime))update(m.mediaTime);id=el.requestVideoFrameCallback(tick);};
   el.addEventListener('seeking',seeking);id=el.requestVideoFrameCallback(tick);
   return ()=>{stop=true;el.cancelVideoFrameCallback(id);el.removeEventListener('seeking',seeking);};
  };
  const a=observe(primary.current,setPrimaryPresented),b=observe(reference.current,setRefPresented);
  return ()=>{a();b();};
 },[primaryUrl,refUrl]);
 const refAudit=useMemo(()=>refSession?auditPoseTimeline(refSession.frames,refSession.frameIndex,refSession.poseMeta,refAspect):null,[refSession,refAspect]);
 const referencePoseAt=(t:number):Pose=>{
  if(!refSession||!refAudit)return {};
  const {fps,mode,manual,frames,clubFrames,clubProofs,annotationClock,frameIndex}=refSession;
  return resolvePose(mode,t,fps,annotationClock,frameIndex,manual,frames,clubFrames,{audit:refAudit,clock:'checkpoint',aspect:refAspect,clubProofs}).pose;
 };
 useEffect(()=>setDraft(null),[refSession,refMarks,refDetails,refAspect,primaryUrl,primaryAspect,primaryProfile.club,primaryProfile.shot,primaryProfile.view,primaryProfile.handed]);
 const actualMapped=alignment&&primaryPresented!==null?mapTime(primaryPresented,alignment):null;
 const drift=actualMapped&&refPresented!==null?Math.abs(actualMapped.time-refPresented):null;
 const comparableMeasurements=!!(playMode==='phase'&&primaryAnnotationClock==='presentation'&&refSession?.annotationClock==='presentation'&&active&&mapped&&refSession&&contextMatches&&Math.abs(primaryAspect-refAspect)<.02&&primaryMarks.Address!==undefined&&refMarks.Address!==undefined&&primaryPresented!==null&&refPresented!==null&&drift!==null&&drift<=.05);
 const pp=primaryPresented===null?undefined:positionAt(primaryPresented,primaryMarks,primaryDetails,MAX_PTS_ERROR),rp=refPresented===null?undefined:positionAt(refPresented,refMarks,refDetails,MAX_PTS_ERROR);
 const primaryMetrics=comparableMeasurements?evaluate(primaryPoseAt(primaryPresented!),primaryPoseAt(primaryMarks.Address!),pp?positionPhase(pp):phaseAt(primaryPresented!,primaryMarks,MAX_PTS_ERROR),{...primaryProfile,enabled:false},primaryAspect,pp):[];
 const referenceMetrics=comparableMeasurements?evaluate(referencePoseAt(refPresented!),referencePoseAt(refMarks.Address!),rp?positionPhase(rp):phaseAt(refPresented!,refMarks,MAX_PTS_ERROR),{...primaryProfile,enabled:false},refAspect,rp):[];
 const liveComparison=primaryMetrics.filter(x=>!['hip','shoulder'].includes(x.id)).map(x=>({metric:x.name,current:x.value,reference:referenceMetrics.find(r=>r.id===x.id)?.value||'—'}));
 const pause=()=>{playTicket.current++;primary.current?.pause();reference.current?.pause();setPlaying(false)};
 const createDraft=()=>{if(!refSession||!refProfile||!refFile)return;pause();const result=buildPersonalProfile({primary:primaryProfile,reference:refProfile,primaryAspect,referenceAspect:refAspect,marks:refMarks,details:refDetails,poseAt:referencePoseAt,sourceLabel:refFile.name,id:crypto.randomUUID(),presentationClock:refSession.annotationClock==='presentation'});setDraft(result.profile);setNotice(result.reason);};
 const setRefAt=(t:number)=>{const v=reference.current;if(v&&Number.isFinite(v.duration)){const at=Math.max(0,Math.min(v.duration,t));const index=refSession?.frameIndex;const i=index?matchIndexedTime(index,at):null;v.currentTime=index&&i!==null?seekForFrame(index,i):at;setRefTime(v.currentTime)}};
 const setPrimaryAt=(t:number)=>{const v=primary.current;if(v&&Number.isFinite(v.duration)){const at=Math.max(active&&alignment?alignment.start:0,Math.min(active&&alignment?alignment.end:v.duration,t));const i=primaryIndex?matchIndexedTime(primaryIndex,at):null;v.currentTime=primaryIndex&&i!==null?seekForFrame(primaryIndex,i):at;setPrimaryTime(v.currentTime);if(active&&alignment)setRefAt(mapTime(at,alignment).time)}};
 const loadRef=(f?:File)=>{if(!f)return;pause();generation.current++;setRefFile(f);setRefUrl(URL.createObjectURL(f));setRefDuration(0);setRefTime(0);setRefReady(false);setRefMarks({});setRefDetails({});setRefProfile(null);setRefSession(null);setRefAspect(0);setNotice('');};
 const markRef=(name:keyof Marks)=>{if(reference.current?.seeking)return;pause();const t=refPresented??refTime;if(!canMark(refMarks,name,t)||!canSetPosition(refMarks,refDetails,corePosition[name],t)){setNotice('Reference checkpoints must be in chronological order. Clear a conflicting mark first.');return;}setRefMarks(o=>({...o,[name]:t}));setNotice(refPresented===null?'Marked approximate playback time; decoded export may differ.':'Reference checkpoint marked at presented frame.');};
 const loadSession=async(f?:File)=>{if(!f||!refFile||!refReady)return;const token=generation.current,ticket=++sessionTicket.current;try{
  const data=await readSessionFile(f,refFile,refDuration,refAspect);
  if(token!==generation.current||ticket!==sessionTicket.current)return;
  pause();setRefMarks(data.marks);setRefProfile(data.profile);setRefDetails(data.detailMarks);
  setRefSession({fps:data.video.fps,mode:data.analysisMode,manual:data.manual,drawings:data.drawings,guides:data.guides,frames:data.frames,clubFrames:data.clubFrames,clubProofs:data.clubProofs,annotationClock:data.video.annotationClock,frameIndex:data.video.frameIndex,poseMeta:data.poseMeta});
  setNotice('Validated reference session loaded, including shared intermediate marks.');
 }catch(e){if(token===generation.current&&ticket===sessionTicket.current)setNotice(String(e))}};
 // While synchronized, the reference player follows a piecewise time map. It is
 // muted and actively drift-corrected, not an independent clock.
 useEffect(()=>{
  if(!active||!alignment||!playing)return;
  let stopped=false;
  const tick=()=>{
   if(stopped)return;
   const p=primary.current,r=reference.current;
   if(!p||!r)return;
   if(p.currentTime>=alignment.end-.012){p.pause();r.pause();p.currentTime=alignment.end;r.currentTime=mapTime(alignment.end,alignment).time;setPrimaryTime(p.currentTime);setRefTime(r.currentTime);setPlaying(false);return;}
   const expected=mapTime(p.currentTime,alignment),rate=speed*expected.rate;
   // Browsers may not support extreme rate ratios. Seek-only following remains explicit.
   if(rate<.25||rate>4){r.pause();if(Math.abs(r.currentTime-expected.time)>.035)r.currentTime=expected.time;}
   else {
    if(Math.abs(r.playbackRate-rate)>.015)r.playbackRate=rate;
    if(Math.abs(r.currentTime-expected.time)>.09&&!r.seeking)r.currentTime=expected.time;
    if(r.paused&&!r.seeking&&r.readyState>=2)void r.play().catch(()=>{});
   }
   setPrimaryTime(p.currentTime);setRefTime(r.currentTime);syncLoop.current=requestAnimationFrame(tick);
  };
  syncLoop.current=requestAnimationFrame(tick);return()=>{stopped=true;cancelAnimationFrame(syncLoop.current)};
 },[active,alignment,playing,speed]);
 useEffect(()=>{playTicket.current++;if(!active){primary.current?.pause();reference.current?.pause();if(primary.current)primary.current.playbackRate=speed;if(reference.current)reference.current.playbackRate=refSpeed;setPlaying(false);return;}primary.current?.pause();reference.current?.pause();setPlaying(false);const p=primary.current,r=reference.current;if(p&&r&&alignment){p.currentTime=alignment.start;r.currentTime=mapTime(alignment.start,alignment).time;setPrimaryTime(p.currentTime);setRefTime(r.currentTime)}},[active,alignment]);
 const playAligned=async()=>{const p=primary.current,r=reference.current;if(!active||!alignment||!p||!r)return;if(playing){pause();return;}
  if(p.currentTime<alignment.start||p.currentTime>=alignment.end-.012)p.currentTime=alignment.start;
  r.currentTime=mapTime(p.currentTime,alignment).time;p.playbackRate=speed;
  const ticket=++playTicket.current;onOpen?.();try{await p.play();if(ticket!==playTicket.current){p.pause();return;}setPlaying(true)}catch{setNotice('Could not begin synchronized playback. Use the scrubber to compare frames.')}
 };
 const showGhost=ghost&&ghostEligible(playMode==='phase'&&active,drift,primaryAspect,refAspect,contextMatches,!!(primary.current?.seeking||reference.current?.seeking));
 useEffect(()=>{
  const canvas=ghostCanvas.current,r=reference.current,p=primary.current;if(!canvas||!p)return;
  if(!showGhost||!r||r.readyState<2){canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height);return;}
  const scale=Math.min(1,640/Math.max(r.videoWidth,r.videoHeight));canvas.width=Math.round(r.videoWidth*scale);canvas.height=Math.round(r.videoHeight*scale);
  const c=canvas.getContext('2d');if(!c)return;c.globalAlpha=opacity;
  try{c.drawImage(r,0,0,canvas.width,canvas.height)}catch{/* Unavailable frame: leave clear. */}
 },[showGhost,opacity,refPresented,primaryPresented,refUrl,primaryUrl]);
 const soloPlan=checkpointPlan(primaryMarks,primaryDetails,primaryDuration),pairPlan=checkpointPlan(primaryMarks,primaryDetails,primaryDuration,{marks:refMarks,details:refDetails,duration:refDuration});
 const exportSheet=async(paired:boolean)=>{
  if(!primaryFile||exportAbort.current||!captureReady)return;
  const controller=new AbortController();exportAbort.current=controller;pause();onOpen?.();setNotice('');
  try{
   const blob=await buildCheckpointSheet(paired?pairPlan:soloPlan,{file:primaryFile,duration:primaryDuration,aspect:primaryAspect,index:primaryIndex,clock:primaryAnnotationClock,poseAt:primaryPoseAt,drawingsAt:primaryDrawingsAt},paired&&refFile?{file:refFile,duration:refDuration,aspect:refAspect,index:refSession?.frameIndex??null,clock:refSession?.annotationClock??'nominal',poseAt:referencePoseAt,drawingsAt:t=>refSession?[...(annotationLookup(refSession.drawings,t,refSession.fps,refSession.annotationClock,refSession.frameIndex)||[]),...refSession.guides]:[]}:null,controller.signal,setExportProgress);
   if(controller.signal.aborted)return;
   const link=document.createElement('a'),u=URL.createObjectURL(blob);link.href=u;link.download=paired?'swing-comparison-checkpoints.png':'swing-checkpoints.png';link.click();setTimeout(()=>URL.revokeObjectURL(u),30000);setNotice('Checkpoint PNG prepared.');
  }catch(e){setNotice(controller.signal.aborted?'Export cancelled. The current local decode may finish in the background.':String(e));}
  finally{if(exportAbort.current===controller){exportAbort.current=null;setExportProgress('');}}
 };
 const go=(name:keyof Marks)=>{
  pause();const p=primaryMarks[name],r=refMarks[name];if(p!==undefined&&r!==undefined){if(playMode==='elapsed'){setPlayMode('independent');if(primary.current){const i=primaryIndex?matchIndexedTime(primaryIndex,p):null;primary.current.currentTime=primaryIndex&&i!==null?seekForFrame(primaryIndex,i):p;setPrimaryTime(primary.current.currentTime)}}else setPrimaryAt(p);setRefAt(r)}
 };
 return <section className="panel comparePanel">
  <div className="panelTitle"><div><h2>Side-by-side swing comparison</h2><p>Align two recordings by their confirmed golf swing checkpoints.</p></div><button className="secondary" onClick={()=>pick.current?.click()}>Choose reference video</button><input ref={pick} type="file" accept="video/*" hidden onChange={e=>{loadRef(e.target.files?.[0]);e.target.value=''}}/></div>
  {primaryUrl&&<div className="syncBar"><button className="secondary" disabled={!captureReady||!soloPlan.length||!!exportProgress} onClick={()=>void exportSheet(false)}>Export my checkpoints ({soloPlan.length})</button>{refUrl&&<button className="secondary" disabled={!captureReady||!pairPlan.length||!!exportProgress} onClick={()=>void exportSheet(true)}>Export paired checkpoints ({pairPlan.length})</button>}{exportProgress&&<><span role="status">{exportProgress}</span><button className="secondary" onClick={()=>exportAbort.current?.abort()}>Cancel export</button></>}<span className="hint">{captureReady?'PNG uses independently decoded images; approximate matches have no saved annotations.':'Install local FFmpeg/ffprobe for PNG export.'}</span></div>}
  {!primaryUrl?<p className="notice">Import your swing in the video review first.</p>:!refUrl?<p className="notice">Choose a local reference or previous swing video. No reference footage is bundled.</p>:<>
   <div className="compareGrid">
    <div className="comparePane"><div className="compareHeading"><strong>Your swing</strong><span>{sec(primaryTime)}</span></div><p className="clipName">{primaryName}</p><div className="compareMedia"><video ref={primary} key={primaryUrl} src={primaryUrl} muted playsInline preload="metadata" controls={!active} onLoadedMetadata={()=>{if(primary.current)primary.current.playbackRate=speed;setPrimaryReady(true)}} onTimeUpdate={()=>setPrimaryTime(primary.current?.currentTime||0)} onSeeked={()=>setPrimaryTime(primary.current?.currentTime||0)} onPlay={()=>onOpen?.()} onPause={()=>{if(active){reference.current?.pause();setPlaying(false)}}} onEnded={()=>{if(active)pause()}} onError={()=>{setPrimaryReady(false);setNotice('This swing video could not be decoded.')}}/><canvas ref={ghostCanvas} className="comparisonGhost" hidden={!showGhost}/></div>{!active&&<div className="syncBar"><button onClick={()=>{primary.current?.pause();setPrimaryAt(stepTarget(primaryTime,-1,primaryFps,primaryDuration,primaryIndex))}}>Previous</button><button onClick={()=>{primary.current?.pause();setPrimaryAt(stepTarget(primaryTime,1,primaryFps,primaryDuration,primaryIndex))}}>Next</button><span className="hint">{primaryIndex?'Indexed':'Approximate'} stepping</span></div>}</div>
    <div className="comparePane"><div className="compareHeading"><strong>Reference swing</strong><span>{sec(refTime)}</span></div><p className="clipName">{refFile?.name}</p><video ref={reference} key={refUrl} src={refUrl} muted playsInline preload="metadata" controls={!active} onLoadedMetadata={()=>{setRefDuration(reference.current!.duration);setRefAspect(reference.current!.videoWidth/reference.current!.videoHeight);setRefReady(true);reference.current!.playbackRate=refSpeed}} onTimeUpdate={()=>setRefTime(reference.current?.currentTime||0)} onSeeked={()=>setRefTime(reference.current?.currentTime||0)} onPlay={()=>onOpen?.()} onError={()=>{setRefReady(false);setNotice('Reference clip could not be decoded.')}}/>{!active&&<div className="syncBar"><label>Speed <select value={refSpeed} onChange={e=>{setRefSpeed(+e.target.value);if(reference.current)reference.current.playbackRate=+e.target.value}}>{[.25,.5,.75,1,1.5,2].map(s=><option key={s} value={s}>{s}×</option>)}</select></label><button onClick={()=>{reference.current?.pause();setRefAt(stepTarget(refTime,-1,refSession?.fps??30,refDuration,refSession?.frameIndex))}}>Previous</button><button onClick={()=>{reference.current?.pause();setRefAt(stepTarget(refTime,1,refSession?.fps??30,refDuration,refSession?.frameIndex))}}>Next</button><span className="hint">{refSession?.frameIndex?'Indexed':'Approximate'} stepping</span></div>}</div>
   </div>
   <div className="syncBar"><label className="compact">Playback <select value={playMode} onChange={e=>{pause();setPlayMode(e.target.value as typeof playMode);}}><option value="phase">Phase aligned</option><option value="elapsed">Real elapsed from address</option><option value="independent">Independent</option></select></label><label className="compact">Speed <select value={speed} onChange={e=>{const s=+e.target.value;setSpeed(s);if(primary.current)primary.current.playbackRate=s}}>{[.25,.5,.75,1,1.5,2].map(s=><option key={s} value={s}>{s}×</option>)}</select></label><button className="primary" disabled={!active} onClick={playAligned}>{playing?'Pause':'Play together'}</button><button className="secondary" disabled={!active} onClick={()=>{pause();setPrimaryAt(stepTarget(primaryTime,-1,primaryFps,primaryDuration,primaryIndex))}}>Previous frame</button><button className="secondary" disabled={!active} onClick={()=>{pause();setPrimaryAt(stepTarget(primaryTime,1,primaryFps,primaryDuration,primaryIndex))}}>Next frame</button></div>
   {active&&alignment&&<div className="alignedTimeline"><input type="range" aria-label="Aligned timeline" min={alignment.start} max={alignment.end} step={.001} value={Math.max(alignment.start,Math.min(alignment.end,primaryTime))} onChange={e=>{pause();setPrimaryAt(+e.target.value)}}/><p className="hint">{mapped?.segment} · Reference time {sec(mapped?.time||0)} · {playMode==='elapsed'?'Equal elapsed time; no phase warping':alignment.anchors.at(-1)?.name==='Finish'?'Address through finish':'Address through impact'}</p></div>}
   {playMode==='phase'&&!phaseAlignment&&<p className="notice">Mark Address, Top and Impact in both recordings to synchronize playback. Finish is optional.</p>}{playMode==='elapsed'&&!elapsedAlignment&&<p className="notice">Mark Address in both clips for elapsed-time playback.</p>}
   {playMode==='independent'&&<p className="hint">Independent review: each recording has its own playback controls.</p>}
   <div className="syncBar"><label className="check"><input type="checkbox" checked={ghost} onChange={e=>setGhost(e.target.checked)}/>Reference video ghost</label>{ghost&&<><label>Opacity <input type="range" min=".1" max=".8" step=".05" value={opacity} onChange={e=>setOpacity(+e.target.value)}/></label><span className="hint">{showGhost?'Visual overlay only; manually match framing. '+(contextMatches===null?'Reference context unknown.':''):'Ghost withheld until phase aligned, similar aspect, actual frames within 50 ms and no known context mismatch.'}</span></>}</div>
   <div className="refMarks"><div className="panelTitle"><h3>Reference checkpoints</h3><label className="refImport">Import matching session <input type="file" accept=".json,application/json" disabled={!refReady} onChange={e=>{loadSession(e.target.files?.[0]);e.target.value=''}}/></label></div><div className="checkpointsGrid">{checkpointNames.map(n=><div className="checkpoint" key={n}><strong>{n}</strong><span>Your: {primaryMarks[n]===undefined?'—':sec(primaryMarks[n]!)}</span><span>Ref: {refMarks[n]===undefined?'—':sec(refMarks[n]!)}</span><div><button disabled={!refReady||active} onClick={()=>markRef(n)}>{refMarks[n]===undefined?'Mark':'Replace'}</button>{refMarks[n]!==undefined&&<button onClick={()=>{pause();setRefMarks(o=>{const next={...o};delete next[n];return next})}} title={'Clear reference '+n}>×</button>}<button disabled={refMarks[n]===undefined||primaryMarks[n]===undefined} onClick={()=>go(n)}>Go both</button></div></div>)}</div><p className="hint">To adjust an existing reference checkpoint, select Independent playback, use the reference controls and select Replace. Your swing's checkpoints are edited in the main workspace.</p></div>
   {contextMatches!==null&&<p className="notice">{contextMatches?'Imported reference profile matches club, shot, view and handedness.':'Reference profile differs. Visual comparison is possible; direct measurement grading is not justified.'}</p>}
   {refSession&&<div className="timingReview"><h3>Aligned reference measurements</h3>{!comparableMeasurements?<p className="hint">For live reference measurements, confirm the checkpoints, select Phase aligned playback with presentation-clock annotations, and use matching club, shot, view, handedness and aspect ratio. Both players must deliver actual presentation timestamps within 50 ms of the phase mapping; reference session must contain landmark data.</p>:<><table><thead><tr><th>Projected measurement</th><th>Yours</th><th>Reference</th></tr></thead><tbody>{liveComparison.map(r=><tr key={r.metric}><td>{r.metric}</td><td>{r.current}</td><td>{r.reference}</td></tr>)}</tbody></table><p className="hint">Values use actual presented frames; phase-map drift {drift!==null?(drift*1000).toFixed(0):'—'} ms. Missing, unaligned or low-score landmarks are shown as dashes. This selected reference is not a validated ideal or a score.</p></>}</div>}
   {refSession&&onApplyPersonalReference&&<div className="timingReview"><h3>Personal reference bands</h3><p className="hint">Use only a chosen reference whose club, shot, camera setup, aspect and handedness match this swing. One example does not establish an ideal. Draft bands use eligible measured angles/stance at marked positions, not motion maxima or 3D turns.</p><button className="secondary" disabled={!contextMatches||Math.abs(primaryAspect-refAspect)>=.02||refSession.annotationClock!=='presentation'} onClick={createDraft}>Preview bands from this reference</button>{draft?.referencePin&&contextKey(draft)===contextKey(primaryProfile)&&<div className="notice"><strong>{draft.referencePin.positionCount} positions · {draft.referencePin.metricCount} measured bands</strong><p>Illustrative angle tolerances: 10–12°; stance width: ±15% of address torso length. Unobserved fields omitted. Applying replaces this context’s current target settings and leaves flags off.</p><button className="primary" onClick={()=>{if(onApplyPersonalReference(draft)){setDraft(null);setNotice('Personal reference draft applied. Review and enable its bands in Practice reference.');}else setNotice('Context changed; generate a new matching draft.');}}>Apply draft reference</button><button className="textbtn" onClick={()=>setDraft(null)}>Discard draft</button></div>}</div>}
   {timing.length>0&&<div className="timingReview"><h3>Original segment timing</h3><table><thead><tr><th>Segment</th><th>Yours</th><th>Reference</th></tr></thead><tbody>{timing.map(t=><tr key={t.segment}><td>{t.segment}</td><td>{sec(t.primary)}</td><td>{sec(t.reference)}</td></tr>)}</tbody></table><p className="hint">Synchronized playback changes the reference playback rate; this table preserves each recording's original timing. Slow-motion recordings need known capture and playback rates for meaningful tempo comparison.</p></div>}
  </>}
  {notice&&<p className="notice" role="status">{notice}</p>}
 </section>
}

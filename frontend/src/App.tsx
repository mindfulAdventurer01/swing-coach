import VideoLibrary,{videoDigest} from './VideoLibrary';
import {useAppearance,ThemePicker,PracticePin} from './Appearance';
import {Navigation,SwingBrief,type Section} from './Studio';
import {commitFocus} from './focusHistory';
import BenchmarkSet from "./BenchmarkSet";
import CheckpointBenchmark from './CheckpointBenchmark';
import {clubEligibility as benchmarkEligibility} from './clubEvidence';
import {replay,replayWindow} from './coachReplay';
import SequencePanel from './SequencePanel';
import {sequenceCoach} from './sequenceCoach';
import {positionName as checkpointLabel} from './positions';
import CaptureFields from './CaptureFields';
import {emptySetup,validCapture,type Capture} from './measurement';
import MovieExport from './MovieExport';
import React,{useEffect,useMemo,useRef,useState,useReducer} from 'react';
import {Stage,Layer,Line,Circle,Text} from 'react-konva';
import type {KonvaEventObject} from 'konva/lib/Node';
import {defaultProfile,evaluate,jointNames,midpoint,phaseAt,jointAngle,distance} from './coaching';
import type {Frame,Joint,Marks,Point,Pose,Profile,View} from './coaching';
import {proposeCheckpoints,canMark,checkpointNames} from './checkpoints';
import {practiceRanking} from './practiceRanking';
import {checkpointsReviewed,positiveHighlights,comparable,compareSnapshots,parseHistory} from './review';
import type {Review} from './review';
import ComparePanel from './ComparePanel';
import DiagnosticsPanel from './DiagnosticsPanel';
import PoseQualityPanel from './PoseQualityPanel';
import FeedbackTimeline from './FeedbackTimeline';
import PracticeFocusPanel from './PracticeFocusPanel';
import CameraRecorder from './CameraRecorder';
import ArchivePanel from './ArchivePanel';
import {archiveApi,mergeHistory,reviewRecord} from './archive';
import type {WorkspaceSnapshot} from './archive';
import {createPracticeFocus,parsePracticeFocus} from './practiceFocus';
import type {PracticeFocus} from './practiceFocus';
import {formatReviewReport} from './coachingReport';
import {feedbackCounts,liveFlagRows,timelineRows,retestTransitions} from './feedbackTimeline';
import {matchIndexedTime,auditPoseTimeline,metaFromResponse,phaseInput,summarizeQuality,metricEvidence,MAX_PTS_ERROR} from './poseEvidence';
import type {PoseMeta,FrameClock} from './poseEvidence';
import {trackingPreference,measurementHint,setupHint,tooLarge,validAnalysisProgress,describeProgress} from './analysisProgress';
import type {AnalysisProgress} from './analysisProgress';
import {trackAroundSeed} from './clubVideo';
import {captureClubFrames,trackCapturedFrames,mergeClubTrack} from './clubEvidence';
import type {ClubProofs} from './clubEvidence';
import {detectShaftCandidate} from './clubDetect';
import type {ShaftCandidate} from './clubDetect';
import {scenarioFor,coverageMatrix} from './scenarioCatalog';
import {clubs,shots,profileKey,readLibrary,encodeLibrary,isProfile} from './referenceProfiles';
import type {ReferenceLibrary} from './referenceProfiles';
import {positions,detailPositions,positionName,corePosition,positionAt,positionPhase,canSetPosition,allMarks,validPositionMarks,inspectIntermediate} from './positions';
import type {Position,DetailPosition,DetailMarks,PositionTarget} from './positions';
import {contextCue,drillFor,recordedTempo,sources} from './coachCues';
import {annotationKey,annotationTime,annotationLookup,isVideoIndex,indexMatchesDuration,stepTarget,frameAt,seekForFrame,approximateDisplayTime} from './videoTime';
import type {AnnotationClock,VideoIndex} from './videoTime';
import {containRect,normalizedPoint} from './videoGeometry';
import {annotationReducer,initialAnnotations,pointsNeeded,displayLine,resolvePose,annotationShortcut,DRAWING_LIMIT} from './annotations';
import type {AnalysisMode,Drawing,DrawingKind} from './annotations';
import {SESSION_SCHEMA,fingerprintClip,readSessionFile,validateFrames} from './session';
import type {SessionData} from './session';
const supportsFrameClock=()=>typeof HTMLVideoElement!=='undefined'&&'requestVideoFrameCallback' in HTMLVideoElement.prototype;
type Mode=AnalysisMode;
type Tool=DrawingKind|'landmark';
type Selection={scope:'guide'|'frame';id:string}|{scope:'landmark';joint:Joint};
const colors={good:'#2e844f',warn:'#b07515',bad:'#be3f38',unknown:'#66746e',info:'#42729b'};
const links: [Joint,Joint][]=[['left_shoulder','right_shoulder'],['left_hip','right_hip'],['left_shoulder','left_elbow'],['left_elbow','left_wrist'],['right_shoulder','right_elbow'],['right_elbow','right_wrist'],['left_hip','left_knee'],['left_knee','left_ankle'],['right_hip','right_knee'],['right_knee','right_ankle'],['grip','clubhead']];
const label=(s:string)=>s.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
const clock=(t:number)=>Number.isFinite(t)?t.toFixed(2)+' s':'0.00 s';
const keyProfile=profileKey;
const catalogSize=coverageMatrix().length;
const localReferences=()=>{try{return readLibrary(localStorage.getItem('swing-coach-reference-library-v1'))}catch{return {}}};
const stateLabel={good:'On target',warn:'Near limit',bad:'Outside target',unknown:'Not measurable',info:'Measurement only'};
export default function App(){
 const appearance=useAppearance();
 const [section,setSection]=useState<Section>('coach');
 const studio=['coach','checkpoints','tools','targets'].includes(section);
 const go=(next:Section)=>{
  if(!['coach','checkpoints','tools','targets'].includes(next))video.current?.pause();
  if(next!=='compare')document.querySelectorAll<HTMLVideoElement>('.comparePanel video').forEach(v=>v.pause());
  setSection(next);
  requestAnimationFrame(()=>{
   const panel=document.getElementById('pane-'+next);
   panel?.scrollTo(0,0);
   panel?.focus({preventScroll:true});
   if(window.innerWidth<=900){
    if(next==='coach')window.scrollTo(0,0);
    else panel?.scrollIntoView({block:'start'});
   }
  });
 };
 const [recordingOpen,setRecordingOpen]=useState(false),[recordingFinalizeReady,setRecordingFinalizeReady]=useState(false);
 const [file,setFile]=useState<File|null>(null),[url,setUrl]=useState(''),[time,setTime]=useState(0),[duration,setDuration]=useState(0),[fps,setFps]=useState(30),[aspect,setAspect]=useState(16/9);
 const [frameIndex,setFrameIndex]=useState<VideoIndex|null>(null),[indexReady,setIndexReady]=useState(false),[indexBusy,setIndexBusy]=useState(false),[indexNotice,setIndexNotice]=useState(''),[annotationClock,setAnnotationClock]=useState<AnnotationClock>(()=>supportsFrameClock()?'presentation':'nominal'),[frameSource,setFrameSource]=useState<'pending'|'presented'|'indexed'|'nominal'>('pending');
 const [seeking,setSeeking]=useState(false),[mediaReady,setMediaReady]=useState(false),[mediaDimensions,setMediaDimensions]=useState({w:16,h:9});
 const indexAbort=useRef<AbortController|null>(null),analysisAbort=useRef<AbortController|null>(null),seekTimeout=useRef<number|undefined>(undefined),lastPresented=useRef<number|null>(null),seekEpoch=useRef(0);
 const replayStop=useRef<(()=>void)|null>(null);
 const [replayLabel,setReplayLabel]=useState('');
 const [speed,setSpeed]=useState(.5),[playing,setPlaying]=useState(false),[loop,setLoop]=useState(false);
 const [mode,setMode]=useState<Mode>('Hybrid'),[tool,setTool]=useState<Tool>('landmark'),[joint,setJoint]=useState<Joint>('nose');
 const [savedReferences,setSavedReferences]=useState<ReferenceLibrary>(localReferences),[referenceNote,setReferenceNote]=useState(''),[referenceStatus,setReferenceStatus]=useState('');
 const [profile,setProfile]=useState<Profile>(()=>localReferences()[keyProfile(defaultProfile())]?.profile||defaultProfile()),[profiles,setProfiles]=useState<Record<string,Profile>>({}),[marks,setMarks]=useState<Marks>({});
 const [detailMarks,setDetailMarks]=useState<DetailMarks>({}),[targetPosition,setTargetPosition]=useState<Position>('P4');
 const [clubFrames,setClubFrames]=useState<Frame[]>([]),[clubProofs,setClubProofs]=useState<ClubProofs>({}),[clubCaptureReady,setClubCaptureReady]=useState(false),[captureMode,setCaptureMode]=useState<'verified'|'visual'>('verified'),[clubBusy,setClubBusy]=useState(false),[clubNotice,setClubNotice]=useState(''),[clubProgress,setClubProgress]=useState(0),[trackRange,setTrackRange]=useState(.25);
 const [shaftPreview,setShaftPreview]=useState<{key:string;candidate:ShaftCandidate}|null>(null);
 const clubAbort=useRef<AbortController|null>(null);
 const [frames,setFrames]=useState<Frame[]>([]),[annotations,dispatchAnnotation]=useReducer(annotationReducer,undefined,()=>initialAnnotations());
 const {manual,drawings,guides}=annotations.data;
 const fpsUserSet=useRef(false),fpsLocked=useRef(false);
 fpsLocked.current=Object.keys(manual).length>0||Object.keys(drawings).length>0||annotations.past.length>0||annotations.future.length>0||clubFrames.length>0;
 const [poseMeta,setPoseMeta]=useState<PoseMeta|null>(null),[showUncertain,setShowUncertain]=useState(false),[estimates,setEstimates]=useState(false);
 const audit=useMemo(()=>auditPoseTimeline(frames,frameIndex,poseMeta,aspect),[frames,frameIndex,poseMeta,aspect]);
 const bodyFrames=useMemo(()=>phaseInput(frames,audit),[frames,audit]);
 const clipQuality=useMemo(()=>summarizeQuality(frames),[frames]);
 const [drawingScope,setDrawingScope]=useState<'frame'|'guide'>('frame'),[selection,setSelection]=useState<Selection|null>(null),[showGuides,setShowGuides]=useState(true);
 const [sessionBusy,setSessionBusy]=useState(false),[sessionNotice,setSessionNotice]=useState(''),restoreTicket=useRef(0),reviewRegion=useRef<HTMLElement>(null);
 const [pending,setPending]=useState<Point[]>([]),[showLiveFlags,setShowLiveFlags]=useState(true),[showSkeleton,setShowSkeleton]=useState(true),[showDrawing,setShowDrawing]=useState(true),[showSpine,setShowSpine]=useState(true);
 const [trackImport,setTrackImport]=useState(()=>{try{return localStorage.getItem(trackingPreference)!=='off'}catch{return true}});
 const [setupProblem,setSetupProblem]=useState('');
 const pendingImport=useRef(false);
 const [keepOriginal,setKeepOriginal]=useState(()=>{try{return localStorage.getItem('swing-coach-keep-original')==='yes'}catch{return false}});
 const [checking,setChecking]=useState(false);
 const [cacheIssue,setCacheIssue]=useState(false);
 const [ready,setReady]=useState(false),[statusChecked,setStatusChecked]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[warning,setWarning]=useState('');
 const analysisJob=useRef<{id:string;cancel:boolean}|null>(null);
 const [analysisProgress,setAnalysisProgress]=useState<AnalysisProgress|null>(null),[cancelPending,setCancelPending]=useState(false);
 const [canvasSize,setCanvasSize]=useState({w:0,h:0});
 const contentRect=containRect(canvasSize,mediaDimensions),size={w:contentRect.w,h:contentRect.h};
 const editable=!!file&&!sessionBusy&&mediaReady&&!playing&&!seeking&&frameSource!=='pending'&&(annotationClock==='nominal'||frameSource!=='nominal');
 const [focus,setFocus]=useState<PracticeFocus|null>(()=>{try{return parsePracticeFocus(localStorage.getItem('swing-coach-practice-focus-v1'))}catch{return null}});
 const [localHistory,setHistory]=useState<Review[]>(()=>{try{return parseHistory(localStorage.getItem('swing-coach-reviews-v1'))}catch{return []}}),[selectedReview,setSelectedReview]=useState('');
 const [archivedReviews,setArchivedReviews]=useState<Review[]>([]),[extraReview,setExtraReview]=useState<Review|null>(null),[archiveRevision,setArchiveRevision]=useState(0),[reviewSaving,setReviewSaving]=useState(false);
 const localHistoryRef=useRef(localHistory);localHistoryRef.current=localHistory;
 const history=useMemo(()=>{
  const list=mergeHistory(localHistory,archivedReviews);
  if(extraReview&&!list.some(r=>r.id===extraReview.id))list.push(extraReview);
  return list;
 },[localHistory,archivedReviews,extraReview]);
 const refreshArchiveHistory=async()=>{setArchivedReviews(await archiveApi.recent());};
 useEffect(()=>{void refreshArchiveHistory().catch(()=>{});},[]);
 const video=useRef<HTMLVideoElement>(null),canvas=useRef<HTMLDivElement>(null),fileInput=useRef<HTMLInputElement>(null),generation=useRef(0);
 const key=(t:number)=>annotationKey(t,fps,annotationClock);
 const resolvedAt=(t:number,source:FrameClock='checkpoint')=>resolvePose(mode,t,fps,annotationClock,frameIndex,manual,frames,clubFrames,{audit,clock:source,aspect,estimates,clubProofs,impact:marks.Impact});
 const poseAt=(t:number):Pose=>resolvedAt(t,annotationClock==='nominal'&&!frameIndex?'nominal':'checkpoint').pose;
 const currentResolved=resolvedAt(time,seeking?'pending':frameSource);
 const checkpointTolerance=annotationClock==='nominal'?.5/fps:MAX_PTS_ERROR;
 const currentPosition=positionAt(time,marks,detailMarks,checkpointTolerance),confirmed=allMarks(marks,detailMarks);
 const baseResolved=marks.Address===undefined?null:resolvedAt(marks.Address,annotationClock==='nominal'&&!frameIndex?'nominal':'checkpoint');
 const pose=seeking?{}:currentResolved.pose,baseline=baseResolved?.pose??{},phase=currentPosition?positionPhase(currentPosition):phaseAt(time,marks,checkpointTolerance);
 const visual=seeking?{}:currentResolved.displayPose;
 const candidateAnchor=(mode==='Hybrid'?manual[key(time)]?.grip:undefined)??midpoint(pose.left_wrist,pose.right_wrist);
 const visibleCandidate=mode!=='Manual'&&frameSource==='presented'&&!seeking&&shaftPreview?.key===key(time)&&candidateAnchor?.x===shaftPreview.candidate.anchor.x&&candidateAnchor?.y===shaftPreview.candidate.anchor.y?shaftPreview.candidate:null;
 const previousTracked=frames.filter(f=>f.t<time-MAX_PTS_ERROR&&Object.keys(f.pose).length>0).at(-1),nextTracked=frames.find(f=>f.t>time+MAX_PTS_ERROR&&Object.keys(f.pose).length>0);
 const rows=evaluate(pose,baseline,phase,profile,aspect,currentPosition),priority=rows.filter(r=>r.state==='bad'||r.state==='warn').sort((a,b)=>Number(b.state==='bad')-Number(a.state==='bad')).slice(0,2);
 const liveCounts=feedbackCounts(rows,profile,phase==='Address'),liveFlags=liveFlagRows(rows);
 const activeDraw=drawings[key(time)]||[];
 const selectedExists=selection?.scope==='guide'?guides.some(d=>d.id===selection.id):selection?.scope==='frame'?activeDraw.some(d=>d.id===selection.id):selection?.scope==='landmark'?!!manual[key(time)]?.[selection.joint]:false;
 const overlayDrawings=[...(showDrawing?activeDraw.map(d=>({drawing:d,scope:'frame' as const})):[]),...(showGuides?guides.map(d=>({drawing:d,scope:'guide' as const})):[])];
 const benchmarkInputs=useMemo(()=>{
  if(!frameIndex||audit.state!=='indexed')return null;
  const indexed=(f:Frame)=>({...f,t:frameIndex.timestamps[matchIndexedTime(frameIndex,f.t)!]});
  const club=mode==='Hybrid'?clubFrames.filter(f=>benchmarkEligibility(f,f.t,frameIndex,clubProofs,manual,'checkpoint',aspect)==='assisted').map(indexed):[];
  return {body:bodyFrames.map(indexed),club};
 },[frameIndex,audit,bodyFrames,mode,clubFrames,clubProofs,manual,aspect]);
 const proposals=useMemo(()=>proposeCheckpoints(mode==='Manual'?[]:bodyFrames,marks,aspect,profile.shot),[bodyFrames,marks,aspect,profile.shot,mode]);
 const {items:intermediateProposals,skipped:skippedPositions}=useMemo(()=>{const ts=[...(mode==='Manual'?[]:bodyFrames.map(f=>f.t)),...(mode==='Hybrid'?clubFrames.map(f=>f.t):[]),...(mode==='Automatic'?[]:Object.keys(manual).map(k=>annotationTime(k,fps,annotationClock)).filter(Number.isFinite))];const sampleTimes=[...new Set(ts.map(t=>Math.round(t*1e6)/1e6))].sort((a,b)=>a-b);const times=frameIndex?[...new Set(sampleTimes.map(t=>{const i=matchIndexedTime(frameIndex,t);return i===null?t:frameIndex.timestamps[i]}))]:sampleTimes;return inspectIntermediate(times.map(t=>({t,pose:poseAt(t)})),marks,detailMarks,aspect,profile.handed,profile.shot)},[frames,bodyFrames,audit,clubFrames,clubProofs,manual,mode,fps,marks,detailMarks,aspect,profile.handed,profile.shot,annotationClock,frameIndex]);
 const snapshots=checkpointsReviewed(marks,poseAt,profile,aspect,detailMarks),positives=positiveHighlights(snapshots);
 // Tentative feedback never enters confirmed marks, saved reviews or history.
 const previewMarks:Marks={...marks};
 for(const c of proposals.candidates)if(previewMarks[c.phase]===undefined)previewMarks[c.phase]=c.t;
 const briefSamples=snapshots.length?snapshots:checkpointsReviewed(previewMarks,poseAt,profile,aspect,detailMarks);
 const timelineSummary=timelineRows(snapshots,profile);
 const [cameraSetup,setCameraSetup]=useState(emptySetup);
 const capture=useMemo<Capture>(()=>({...cameraSetup,schema:1,width:mediaDimensions.w,height:mediaDimensions.h,clock:annotationClock,indexedFps:frameIndex?.nominal_fps||null,variableRate:frameIndex?.variable_rate??null}),[cameraSetup,mediaDimensions,annotationClock,frameIndex]);
 const captureOK=validCapture(capture,aspect);
 const [identity,setIdentity]=useState<{clip:File;value:Review['clipIdentity']}|null>(null);
 useEffect(()=>{
  let active=true;
  if(file)void fingerprintClip(file).catch(()=>null).then(fingerprint=>{if(active)setIdentity({clip:file,value:{size:file.size,fingerprint}})});
  return ()=>{active=false};
 },[file]);
 const currentReview:Review={clipIdentity:identity?.clip===file?identity?.value:undefined,capture:mediaReady?capture:undefined,evidencePolicy:profile.referencePin?'frame-matched-v2':'frame-matched-v1',id:'current',created:'',videoName:file?.name||'',profile,snapshots,mode,aspect};
 const matchedHistory=identity?.clip===file?history:[];
 const {ranked:priorities,patterns:recurring}=practiceRanking(currentReview,matchedHistory);
 const patternAt=(position:Position|undefined,metric:string)=>recurring.find(x=>x.position===position&&x.feedback.id===metric)?.pattern;
 const tempo=recordedTempo(marks),cue=contextCue(profile,currentPosition),scenario=scenarioFor(profile);
 const previousReview=history.find(r=>r.id===selectedReview),matching=previousReview?comparable(currentReview,previousReview):false;
 const comparison=previousReview&&matching?compareSnapshots(snapshots,previousReview.snapshots):[],retest=previousReview&&matching?retestTransitions(snapshots,previousReview.snapshots):null;
 const writeHistory=(next:Review[])=>{try{localStorage.setItem('swing-coach-reviews-v1',JSON.stringify(next.slice(0,50)));localHistoryRef.current=next.slice(0,50);setHistory(next.slice(0,50));return true;}catch{setMessage('Unable to update local browser history. Archive data is separate.');return false;}};
 const removeLocalReview=(id:string)=>{writeHistory(localHistoryRef.current.filter(r=>r.id!==id));setArchivedReviews(old=>old.filter(r=>r.id!==id));setExtraReview(old=>old?.id===id?null:old);setSelectedReview(old=>old===id?'':old);};
 const removeReview=async()=>{if(!previousReview||reviewSaving||!confirm('Remove this review from browser history and the local archive, if archived?'))return;
  setReviewSaving(true);try{
   if(archivedReviews.some(r=>r.id===previousReview.id)||extraReview?.id===previousReview.id)await archiveApi.remove('review',previousReview.id);
   else {const list=await archiveApi.list();if(list.records.some(r=>r.kind==='review'&&r.id===previousReview.id))await archiveApi.remove('review',previousReview.id);}
   removeLocalReview(previousReview.id);setArchiveRevision(x=>x+1);
  }catch(e){setMessage('Review not removed: '+String(e));}finally{setReviewSaving(false);}
 };
 const writeFocus=(next:PracticeFocus|null)=>{try{if(next)localStorage.setItem('swing-coach-practice-focus-v1',JSON.stringify(next));else localStorage.removeItem('swing-coach-practice-focus-v1');setFocus(next);return true;}catch{setMessage('Could not save practice focus locally. Existing focus retained.');return false;}};
 const finishFocus=async()=>{
  if(!focus)return false;
  try{
   const result=await commitFocus(focus,
    ()=>archiveApi.save({kind:'workspace',id:crypto.randomUUID(),created:new Date().toISOString(),payload:{schema:1,focus,references:{schema:2,profiles:savedReferences}}}),
    ()=>localStorage.getItem('swing-coach-practice-focus-v1'),()=>writeFocus(null));
   setArchiveRevision(n=>n+1);
   if(result!=='finished'){setMessage('Snapshot archived. Active focus was kept.');return false;}
   setMessage('Practice focus archived. Find it in Search notes and coaching history.');return true;
  }catch(e){setMessage('Active focus retained. '+String(e));return false;}
 };
 const focusClip=file&&identity?.clip===file?{name:file.name,size:file.size,digest:identity.value?.fingerprint?.digest}:null;
 const startFocus=(phase:string,position:Position|undefined,metric:string)=>{if(!file||focus)return;if(!focusClip){setMessage('Checking recording identity. Try again in a moment.');return;}const next=createPracticeFocus(currentReview,focusClip,phase,position,metric,crypto.randomUUID(),new Date().toISOString(),patternAt(position,metric));if(next&&writeFocus(next))setMessage('Practice focus saved. Complete the rehearsal and record a matching retest.');};
 const evidenceCache=new Map<number,ReturnType<typeof resolvedAt>['evidence']>();
 const evidence=(t:number,id:string,position?:Position)=>{
  if(!evidenceCache.has(t))evidenceCache.set(t,resolvedAt(t,annotationClock==='nominal'&&!frameIndex?'nominal':'checkpoint').evidence);
  return metricEvidence(id,profile.handed,evidenceCache.get(t)!,baseResolved?.evidence??{},position?positionPhase(position):phaseAt(t,marks,MAX_PTS_ERROR));
 };
 const sequence=sequenceCoach(currentReview,evidence,frameIndex);
  const exportReview=()=>{if(!file||!snapshots.length)return;const content=formatReviewReport(currentReview,new Date().toISOString(),evidence,frameIndex,matchedHistory);const u=URL.createObjectURL(new Blob([content],{type:'text/markdown;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='swing-coach-practice-review.md';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 const saveReview=async()=>{if(!file||!mediaReady||!captureOK||!snapshots.length||reviewSaving)return;const g=generation.current;setReviewSaving(true);
  try{
   const fingerprint=await fingerprintClip(file).catch(()=>null);if(g!==generation.current)return;
   const record:Review={...currentReview,id:crypto.randomUUID(),created:new Date().toISOString(),clipIdentity:{size:file.size,fingerprint}};
   const cached=writeHistory([record,...localHistoryRef.current]);setSelectedReview(record.id);
   try{await archiveApi.save(reviewRecord(record));setArchivedReviews(old=>mergeHistory(old,[record]));setArchiveRevision(x=>x+1);setMessage('Review saved to local database'+(cached?' and browser cache.':'. Browser cache unavailable.')+' Import a new swing to compare.');}
   catch(e){setMessage(cached?'Saved to browser only. Archive unavailable: '+String(e):'Review could not be saved: '+String(e));}
  }finally{setReviewSaving(false);}
 };
 const checkSetup=()=>{
  setStatusChecked(false);
  fetch('/api/status',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(s=>{
   setSetupProblem(setupHint(s));setReady(!!s.pose_ready);setIndexReady(!!s.frame_index_ready);setClubCaptureReady(!!s.club_capture_ready);setRecordingFinalizeReady(!!s.recording_finalize_ready);}).catch(()=>{setSetupProblem(setupHint(null));setReady(false)}).finally(()=>setStatusChecked(true));
 };
 useEffect(checkSetup,[]);
 useEffect(()=>{if(!url)return;return()=>URL.revokeObjectURL(url);},[url]);
 useEffect(()=>{const el=canvas.current;if(!el)return;const obs=new ResizeObserver(()=>setCanvasSize({w:el.clientWidth,h:el.clientHeight}));obs.observe(el);return()=>obs.disconnect();},[url,aspect]);
 useEffect(()=>()=>{replayStop.current?.();replayStop.current=null;},[url,speed,loop,marks,detailMarks,frameIndex]);
 useEffect(()=>{const v=video.current;if(!v)return;v.playbackRate=speed;v.loop=loop;},[speed,loop,url]);
 useEffect(()=>{const v=video.current;if(!v||!url||!supportsFrameClock())return;let id=0,stopped=false;
  const update=(_now:number,metadata:VideoFrameCallbackMetadata)=>{if(stopped)return;if(!v.seeking&&Number.isFinite(metadata.mediaTime)){lastPresented.current=metadata.mediaTime;setTime(metadata.mediaTime);setFrameSource('presented');setSeeking(false);window.clearTimeout(seekTimeout.current);}id=v.requestVideoFrameCallback(update);};
  id=v.requestVideoFrameCallback(update);return()=>{stopped=true;v.cancelVideoFrameCallback(id);window.clearTimeout(seekTimeout.current);};
 },[url]);
 useEffect(()=>setPending([]),[tool,key(time),mode,drawingScope]);
 useEffect(()=>setSelection(o=>o?.scope==='guide'?o:null),[key(time)]);
 useEffect(()=>{setSelection(null);},[mode]);
 // Never let coarse timeupdate events overwrite a decoded presentation timestamp.
 const fallbackClock=(v:HTMLVideoElement)=>{
  setTime(approximateDisplayTime(v.currentTime,frameIndex,fps,annotationClock));setFrameSource(frameIndex?'indexed':'nominal');setSeeking(false);
 };
 const onSeeking=()=>{seekEpoch.current++;lastPresented.current=null;setSeeking(true);setFrameSource('pending');setPending([]);window.clearTimeout(seekTimeout.current);};
 const onSeeked=()=>{const v=video.current;if(!v)return;
  if(!supportsFrameClock()){fallbackClock(v);return;}
  if(lastPresented.current!==null){setTime(lastPresented.current);setFrameSource('presented');setSeeking(false);return;}
  const epoch=seekEpoch.current;window.clearTimeout(seekTimeout.current);
  seekTimeout.current=window.setTimeout(()=>{if(epoch===seekEpoch.current&&!v.seeking&&lastPresented.current===null)fallbackClock(v);},600);
 };
 const getIndex=async()=>{
  if(!file||indexBusy||clubBusy||!mediaReady||sessionBusy)return;
  const g=generation.current,controller=new AbortController();indexAbort.current=controller;setIndexBusy(true);setIndexNotice('Reading decoded frame timestamps locally…');
  try{const body=new FormData();body.append('file',file);const r=await fetch('/api/video-index',{method:'POST',body,signal:controller.signal});const data=await r.json();
   if(g!==generation.current||controller.signal.aborted)return;
   if(!r.ok)throw Error(data.detail||'Index unavailable.');
   if(!isVideoIndex(data)||!indexMatchesDuration(data,duration))throw Error('Decoded index does not match the browser clip duration. Approximate stepping remains available.');
   // Confirm sample geometry and clock origin against the current displayed frame if known.
   if(lastPresented.current!==null&&Math.abs(data.timestamps[frameAt(data.timestamps,lastPresented.current)]-lastPresented.current)>.002)throw Error('Browser and decoded frame timestamps disagree. Approximate stepping remains available.');
   setFrameIndex(data);
   if(!fpsLocked.current&&!fpsUserSet.current&&data.nominal_fps>=1&&data.nominal_fps<=1000)setFps(data.nominal_fps);
   setIndexNotice(data.timestamps.length+' decoded frames · '+(data.variable_rate?'variable':'approximately constant')+' frame intervals. Verify displayed frames; exact seeking depends on the browser.');
  }catch(e){if(g===generation.current&&!controller.signal.aborted)setIndexNotice(e instanceof Error?e.message:String(e));}
  finally{if(g===generation.current){setIndexBusy(false);indexAbort.current=null;}}
 };
 const step=(dir:-1|1)=>{video.current?.pause();seek(stepTarget(time,dir,fps,duration,frameIndex));};
 const cancelServer=(id:string)=>fetch('/api/analysis-jobs/'+id+'/cancel',{method:'POST'}).catch(()=>null);
 const discardAnalysis=()=>{const job=analysisJob.current;if(job){job.cancel=true;void cancelServer(job.id);}analysisAbort.current?.abort();analysisJob.current=null;setAnalysisProgress(null);setCancelPending(false);};
 const cancelAnalysis=()=>{const job=analysisJob.current;if(!job)return;
  if(checking){job.cancel=true;setMessage('Library lookup cancelled.');analysisAbort.current?.abort();analysisJob.current=null;setChecking(false);setBusy(false);return;}job.cancel=true;setCancelPending(true);void cancelServer(job.id);};
 const load=(f?:File)=>{
  if(!f)return;setSection("coach");requestAnimationFrame(()=>{document.querySelector(".playerColumn")?.scrollTo(0,0);window.scrollTo(0,0)});
  pendingImport.current=mode!=='Manual'&&!tooLarge(f.size);setChecking(false);setCacheIssue(false);
  setCameraSetup(emptySetup);setRecordingOpen(false);fpsUserSet.current=false;restoreTicket.current++;setSessionBusy(false);setSessionNotice('');setSelection(null);setDrawingScope('frame');video.current?.pause();indexAbort.current?.abort();discardAnalysis();window.clearTimeout(seekTimeout.current);seekEpoch.current++;lastPresented.current=null;setFrameIndex(null);setIndexBusy(false);setIndexNotice('');setSeeking(false);setMediaReady(false);setFrameSource('pending');setAnnotationClock(supportsFrameClock()?'presentation':'nominal');setMediaDimensions({w:16,h:9});setAspect(16/9);clubAbort.current?.abort();clubAbort.current=null;setClubBusy(false);setClubFrames([]);setClubProofs({});setShaftPreview(null);setClubNotice('');generation.current++;setBusy(false);setFile(f);setUrl(URL.createObjectURL(f));setTime(0);setDuration(0);setFps(30);setFrames([]);setPoseMeta(null);dispatchAnnotation({type:'replace'});setMarks({});setDetailMarks({});setPending([]);setMessage('');setWarning('');setPlaying(false);
 };
 const saveVideo=()=>{if(!file)return;const u=URL.createObjectURL(file),a=document.createElement('a');a.href=u;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 const seek=(t:number)=>{replayStop.current?.();const v=video.current;if(!v||!mediaReady||!Number.isFinite(t))return;const target=Math.max(0,Math.min(duration,t));if(Math.abs(v.currentTime-target)<.000001&&!v.seeking)return;onSeeking();v.currentTime=target;setPending([]);};
 const chooseMode=(next:Mode)=>{if(sessionBusy||next===mode)return;if(checking&&next==='Manual')cancelAnalysis();video.current?.pause();setPending([]);setSelection(null);clubAbort.current?.abort();setShaftPreview(null);setMode(next);};
 const toggle=()=>{const v=video.current;if(!v)return;if(v.paused)v.play().catch(e=>setMessage(String(e)));else v.pause();};
 const setConfig=(patch:Partial<Profile>)=>{if(sessionBusy)return;const next={...profile,...patch};const newKey=keyProfile(next);if(newKey!==keyProfile(profile)){setProfiles(p=>({...p,[keyProfile(profile)]:profile}));setProfile(profiles[newKey]||savedReferences[newKey]?.profile||defaultProfile(next.club,next.shot,next.view,next.handed));setReferenceNote(savedReferences[newKey]?.note||'');setReferenceStatus('');}else setProfile(next.referencePin&&Object.keys(patch).some(k=>k!=='enabled')?{...next,referencePin:{...next.referencePin,modified:true}}:next);};
 useEffect(()=>{setReferenceNote(savedReferences[keyProfile(profile)]?.note||'');},[profile.club,profile.shot,profile.view,profile.handed]);
 const applyPersonalReference=(draft:Profile)=>{if(sessionBusy||!isProfile(draft)||!draft.referencePin||keyProfile(draft)!==keyProfile(profile)||Math.abs(draft.referencePin.aspect-aspect)>=.02)return false;setProfile(draft);setReferenceNote('Local exemplar: '+draft.referencePin.sourceLabel);setReferenceStatus('Draft personal reference applied. Inspect checkpoint-specific bands and enable flags only when ready.');return true;};
 const persistReferences=(next:ReferenceLibrary)=>{
  try{localStorage.setItem('swing-coach-reference-library-v1',encodeLibrary(next));setSavedReferences(next);return true}catch{setReferenceStatus('Could not write to browser storage. Exporting only is recommended.');return false}
 };
 const saveReference=()=>{
  if(!isProfile(profile)){setReferenceStatus('Reference values must be within the allowed ranges.');return}
  const id=keyProfile(profile);
  const next={...savedReferences,[id]:{profile:{...profile},note:referenceNote.slice(0,500),updated:new Date().toISOString()}};
  if(persistReferences(next))setReferenceStatus('Reference saved for this club, shot, camera and handedness.');
 };
 const exportReferences=()=>{const url=URL.createObjectURL(new Blob([encodeLibrary(savedReferences)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='swing-reference-library.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
 const importReferences=async(f?:File)=>{if(!f)return;const imported=readLibrary(await f.text());const keys=Object.keys(imported);if(!keys.length){setReferenceStatus('No valid profiles found.');return}const next={...savedReferences,...imported};if(persistReferences(next)){const match=next[keyProfile(profile)];if(match){setProfile(match.profile);setReferenceNote(match.note)}setReferenceStatus('Imported '+keys.length+' profiles. Matching saved entries replaced; all targets remain user-selected.')}};
 const analyze=async(force=false)=>{
  if(!file||busy||sessionBusy||!mediaReady||analysisJob.current)return;
  pendingImport.current=false;
  const g=generation.current,controller=new AbortController(),job={id:crypto.randomUUID(),cancel:false};
  analysisAbort.current=controller;analysisJob.current=job;setBusy(true);setCancelPending(false);setAnalysisProgress(null);setMessage('Analyzing video on this computer…');setWarning('');
  const current=()=>g===generation.current&&analysisJob.current===job&&!controller.signal.aborted;
  let polling=false;
  const poll=async()=>{if(polling||!current())return;polling=true;try{
   if(job.cancel){const cancelled=await cancelServer(job.id);if(cancelled?.ok){const data:unknown=await cancelled.json();if(current()&&validAnalysisProgress(data,job.id))setAnalysisProgress(data);}}
   const response=await fetch('/api/analysis-jobs/'+job.id,{signal:controller.signal});if(!response.ok)return;
   const data:unknown=await response.json();if(current()&&validAnalysisProgress(data,job.id))setAnalysisProgress(data);
  }catch{/* A polling failure does not imply analysis failed. */}finally{polling=false;}};
  let timer:number|undefined;
  let hit=false;
  try{
   let response:Response|undefined;
   if(!force){
    setChecking(true);
    try{
     const digest=await videoDigest(file);
     if(!current()||job.cancel)return;
     const saved=await fetch('/api/library/'+digest+'/analysis',{cache:'no-store',signal:controller.signal});
     if(!current()||job.cancel)return;
     if(saved.status===200){response=saved;hit=true}
     else if(saved.status===409){
      setCacheIssue(true);setMessage('Saved analysis uses a different engine or model. Choose Reanalyze to replace it.');return;
     }
    }catch{/* A cache outage must not prevent new analysis. */}
    finally{if(current())setChecking(false)}
   }
   if(!current()||job.cancel)return;
   if(!response){
    if(!ready||(!force&&!trackImport)){setMessage('');return;}
    timer=window.setInterval(()=>void poll(),500);
    const body=new FormData();body.append('file',file);
    response=await fetch('/api/analyze?job_id='+job.id+(keepOriginal?'&keep_original=true':''),{method:'POST',body,signal:controller.signal});
   }
   const r=response,data=await r.json();if(!current())return;
   if(job.cancel){setMessage('Analysis cancelled or discarded. Existing analysis retained.');return;}
   if(!r.ok)throw Error(data.detail||'Analysis failed');
   if(!Number.isFinite(data.width)||!Number.isFinite(data.height)||Math.abs(data.width/data.height-aspect)>.02||(data.rotation_metadata&&Number(data.rotation_metadata)!==0)||(frameIndex&&frameIndex.rotation!==0)){throw Error('Pose decoding and displayed orientation/aspect may not match. Export an upright square-pixel MP4; manual review remains available.');}
   if(!validateFrames(data.frames,duration))throw Error('Pose analysis returned invalid or unordered frame data. Existing analysis retained.');
   const meta=metaFromResponse(data);if(!meta)throw Error('Pose analysis returned invalid timebase or geometry metadata. Existing analysis retained.');
   setFrames(data.frames);setPoseMeta(meta);if(!fpsLocked.current&&!fpsUserSet.current&&Number.isFinite(data.fps)&&data.fps>=1&&data.fps<=1000)setFps(data.fps);setCacheIssue(false);
   const original=data.original_saved?' Original saved.':data.original_error?' Original not saved. '+data.original_error:'';
   setMessage(hit?'Reused saved analysis. No video upload or new tracking needed.':
    (data.cached?'Pose tracking complete. Analysis saved to Video library.':data.cache_error?'Tracking complete. Analysis was not saved. '+data.cache_error:'Pose tracking complete.')+original);setWarning((data.warning||'')+(data.timebase==='approximate'?' Analysis timebase is approximate.':''));
   }catch(e){if(current()&&hit)setCacheIssue(true);if(current())setMessage(job.cancel?'Cancellation requested; result discarded. Local worker may still be stopping.':e instanceof Error?e.message:String(e));}
  finally{window.clearInterval(timer);if(current()){setBusy(false);analysisAbort.current=null;analysisJob.current=null;setCancelPending(false);setAnalysisProgress(null);}}
 };
 // Consume each import once. Never retry automatically after a failure or cancellation.
 useEffect(()=>{
  if(!pendingImport.current)return;
  if(mode==='Manual'){pendingImport.current=false;return;}
  if(!mediaReady||!duration||!statusChecked||sessionBusy||!file)return;
  pendingImport.current=false;
  if(!busy)void analyze();
 },[file,mediaReady,duration,statusChecked,ready,sessionBusy,busy,mode,trackImport]);
 const trackClub=async()=>{
  if(!file||!url||clubBusy||indexBusy||mode!=='Hybrid'||!editable)return;
  const seed=manual[key(time)]||{};if(!seed.grip||!seed.clubhead){setClubNotice('Pause and manually mark both Grip and Clubhead on this frame first.');return;}
  if(captureMode==='verified'&&(!clubCaptureReady||annotationClock!=='presentation'||frameSource!=='presented')){setClubNotice('Verified tracking requires the local FFmpeg service and an actually presented seed frame. Choose visual-only mode if unavailable.');return;}
  video.current?.pause();const gen=generation.current,controller=new AbortController();clubAbort.current=controller;setClubBusy(true);setClubProgress(0);setClubNotice(captureMode==='verified'?'Decoding and checking neighboring frame timestamps…':'Following browser-seek patches (visual only)…');
  const seedTime=time,progress=(n:number)=>{if(gen===generation.current&&!controller.signal.aborted)setClubProgress(n);};
  try{
   let result:{frames:Frame[];warning:string},proofs:ClubProofs={},verifiedIndex:VideoIndex|null=null,delta=0;
   if(captureMode==='verified'){
    const capture=await captureClubFrames(file,seedTime,trackRange,duration,aspect,frameIndex,controller.signal);
    if(gen!==generation.current||controller.signal.aborted)return;
    setClubNotice('Tracking decoded image patches; inspect the results.');
    const tracked=await trackCapturedFrames(capture,key(seedTime),seed.grip,seed.clubhead,controller.signal,progress);
    result=tracked;proofs=tracked.proofs;verifiedIndex=capture.index;delta=capture.maxDeltaMs;
   }else result=await trackAroundSeed(url,seedTime,fps,seed.grip,seed.clubhead,trackRange,controller.signal,progress);
   if(gen!==generation.current||controller.signal.aborted)return;
   if(!validateFrames(result.frames,duration,true))throw Error('Club tracker returned invalid frame data. Existing assisted observations retained.');
   const merged=mergeClubTrack(clubFrames,clubProofs,result.frames,proofs,seedTime,trackRange);
   if(verifiedIndex){setFrameIndex(verifiedIndex);setIndexNotice('Frame index verified by decoded capture.');}
   setClubFrames(merged.frames);setClubProofs(merged.proofs);setShowUncertain(true);
   setClubNotice(result.frames.length+(captureMode==='verified'?' timestamp-matched neighboring samples (max '+delta.toFixed(3)+' ms difference); provisional patches, not a validated club detector. ':' neighboring visual-only samples. ')+result.warning+(result.frames.length?'':' Previous observations retained.'));
  }catch(e){if(gen===generation.current&&!controller.signal.aborted)setClubNotice(e instanceof Error?e.message:String(e));else if(gen===generation.current)setClubNotice('Assisted tracking cancelled.');}
  finally{if(gen===generation.current){setClubBusy(false);clubAbort.current=null;}}
 };
 const findShaft=async()=>{
  if(!file||!editable||indexBusy||clubBusy||mode==='Manual'||!clubCaptureReady||frameSource!=='presented'||annotationClock!=='presentation')return;
  if(!candidateAnchor||candidateAnchor.confidence<.65){setClubNotice('Place Grip manually in Hybrid mode, or run body tracking for a reliable wrist anchor.');return;}
  const gen=generation.current,controller=new AbortController(),anchor={...candidateAnchor},frameKey=key(time);
  clubAbort.current=controller;setClubBusy(true);setClubProgress(0);setShaftPreview(null);setClubNotice('Searching the decoded frame near the grip for a visible shaft-like line…');
  try{
   const capture=await captureClubFrames(file,time,0,duration,aspect,frameIndex,controller.signal);
   if(gen!==generation.current||controller.signal.aborted)return;
   const f=capture.frames.find(f=>f.index===capture.seedIndex);
   if(!f)throw Error('Seed frame unavailable.');
   const outcome=detectShaftCandidate(f.image,anchor);
   if(outcome.candidate)setShaftPreview({key:frameKey,candidate:outcome.candidate});
   setFrameIndex(capture.index);setClubNotice(outcome.reason);
  }catch(e){if(gen===generation.current&&!controller.signal.aborted)setClubNotice(e instanceof Error?e.message:String(e));else if(gen===generation.current)setClubNotice('Shaft search cancelled.');}
  finally{if(gen===generation.current){setClubBusy(false);clubAbort.current=null;}}
 };
 const mark=(m:keyof Marks,t=time)=>{if(sessionBusy)return;video.current?.pause();if(!canMark(marks,m,t)||!canSetPosition(marks,detailMarks,corePosition[m],t)){setMessage('Checkpoints must be in chronological order. Clear a conflicting mark or choose another frame.');return;}setMarks(x=>({...x,[m]:t}));setMessage('');};
 const reviewCandidate=(t:number)=>{video.current?.pause();const i=frameIndex?matchIndexedTime(frameIndex,t):null;seek(frameIndex&&i!==null?seekForFrame(frameIndex,i):t);video.current?.scrollIntoView({block:"center"})};
 const markDetail=(p:DetailPosition,t=time)=>{if(sessionBusy)return;video.current?.pause();if(!canSetPosition(marks,detailMarks,p,t)){setMessage('Detailed checkpoints must follow P1–P10 order. Clear a conflicting mark.');return;}setDetailMarks(o=>({...o,[p]:t}));setMessage('');};
 const removeDetail=(p:DetailPosition)=>{if(sessionBusy)return;setDetailMarks(o=>{const next={...o};delete next[p];return next;});};
 const setPositionTarget=(field:keyof PositionTarget,value:number|null)=>setConfig({positionTargets:{...profile.positionTargets,[targetPosition]:{...profile.positionTargets?.[targetPosition],[field]:value}}});
 const removeMark=(m:keyof Marks)=>{if(sessionBusy)return;setMarks(x=>{const next={...x};delete next[m];return next;});};
 const frameKey=key(time);
 const targetFor=(scope:'frame'|'guide')=>scope==='guide'?{scope:'guide' as const}:{scope:'frame' as const,key:frameKey};
 const canEdit=editable&&section==='tools'&&mode!=='Automatic';
 const setPoint=(j:Joint,p:Point)=>{if(canEdit){dispatchAnnotation({type:'point',key:frameKey,joint:j,point:p});setSelection({scope:'landmark',joint:j});}};
 const clickStage=(e:KonvaEventObject<MouseEvent|TouchEvent>)=>{
  if(!canEdit||!size.w||!size.h)return;
  reviewRegion.current?.focus({preventScroll:true});
  const st=e.target.getStage(),p=st?.getPointerPosition();if(!p)return;
  const normalized=normalizedPoint(p.x,p.y,{x:0,y:0,w:size.w,h:size.h});if(!normalized)return;const pt={...normalized,confidence:1};
  if(tool==='landmark'){setPoint(joint,pt);return;}
  const points=[...pending,pt],needed=pointsNeeded(tool);
  if(points.length===needed){
   if((drawingScope==='guide'?guides:activeDraw).length>=DRAWING_LIMIT){setSessionNotice('Drawing limit reached; delete an existing drawing or guide first.');setPending([]);return;}
   const d:Drawing={id:crypto.randomUUID(),kind:tool,points};
   dispatchAnnotation({type:'add',drawing:d,...targetFor(drawingScope)});setSelection({scope:drawingScope,id:d.id});setPending([]);
  }else setPending(points);
 };
 const xy=(p:Point)=>[p.x*size.w,p.y*size.h];
 const updateDrawing=(scope:'frame'|'guide',id:string,i:number,x:number,y:number)=>{
  if(!canEdit)return;const pt=normalizedPoint(x,y,{x:0,y:0,w:size.w,h:size.h},true);if(!pt)return;
  dispatchAnnotation({type:'move',id,index:i,point:{...pt,confidence:1},...targetFor(scope)});setSelection({scope,id});
 };
 const deleteSelected=()=>{if(!canEdit||!selection)return;
  if(selection.scope==='landmark')dispatchAnnotation({type:'removePoint',key:frameKey,joint:selection.joint});
  else dispatchAnnotation({type:'remove',id:selection.id,...targetFor(selection.scope)});
  setSelection(null);setPending([]);
 };
 const clearFrame=()=>{if(!canEdit)return;dispatchAnnotation({type:'clearFrame',key:frameKey});setSelection(null);setPending([]);};
 const clearGuides=()=>{if(!canEdit)return;dispatchAnnotation({type:'clearGuides'});setSelection(null);setPending([]);};
 const historyAction=(action:'undo'|'redo')=>{
  if(!canEdit)return;const item=(action==='undo'?annotations.past:annotations.future).at(-1);if(!item)return;
  dispatchAnnotation({type:action});setPending([]);setSelection(null);
  if(item.scope==='frame'&&item.key!==frameKey){
   const t=annotationTime(item.key,fps,annotationClock);
   if(Number.isFinite(t)){const i=frameIndex?frameAt(frameIndex.timestamps,t):-1;seek(frameIndex&&i>=0?seekForFrame(frameIndex,i):t);}
  }
  setSessionNotice((action==='undo'?'Undid: ':'Redid: ')+item.label);
 };
 // Shortcuts are scoped to the review panel, not other form controls or media players.
 const handleReviewKey=(e:React.KeyboardEvent<HTMLElement>)=>{
  const target=e.target as HTMLElement;
  const excluded=!!target.closest('input,textarea,select,button,video,a,[contenteditable="true"]');
  const action=annotationShortcut(e.key,e.ctrlKey,e.metaKey,e.shiftKey,e.altKey,excluded);
  if(!action||!mediaReady||sessionBusy)return;
  if(action==='cancel'){e.preventDefault();setPending([]);setSelection(null);return;}
  if(action==='toggle'&&!seeking){e.preventDefault();toggle();return;}
  if((action==='previous'||action==='next')&&!seeking){e.preventDefault();step(action==='previous'?-1:1);return;}
  if(!canEdit)return;
  if(action==='undo'||action==='redo'){e.preventDefault();historyAction(action);}
  else if(action==='delete'&&selectedExists){e.preventDefault();deleteSelected();}
 };
 const buildSession=async():Promise<SessionData>=>{
  if(!file||!mediaReady)throw Error('Load a video first.');
  const g=generation.current;const fingerprint=await fingerprintClip(file);
  if(g!==generation.current)throw Error('Video changed during session preparation.');
  return {schema:SESSION_SCHEMA,poseMeta,video:{name:file.name,size:file.size,duration,aspect,fps,annotationClock,frameIndex,fingerprint},profile,profiles,marks,detailMarks,manual,drawings,guides,frames,clubFrames,clubProofs,analysisMode:mode};
 };
 const saveArchiveSession=async()=>{
  if(!file||!mediaReady||sessionBusy)throw Error('Load a video first.');
  setSessionBusy(true);video.current?.pause();
  try{const payload=await buildSession();await archiveApi.save({kind:'session',id:crypto.randomUUID(),created:new Date().toISOString(),payload});setSessionNotice('Session archived. Keep the original video for restoring it.');}
  finally{setSessionBusy(false);}
 };
 const restoreWorkspace=(workspace:WorkspaceSnapshot)=>{
  const keys=['swing-coach-practice-focus-v1','swing-coach-reference-library-v1'];let old:(string|null)[]=[];
  try{
   old=keys.map(k=>localStorage.getItem(k));
   if(workspace.focus)localStorage.setItem(keys[0],JSON.stringify(workspace.focus));else localStorage.removeItem(keys[0]);
   localStorage.setItem(keys[1],encodeLibrary(workspace.references.profiles));
   setFocus(workspace.focus);setSavedReferences(workspace.references.profiles);return true;
  }catch(e){
   try{if(old.length===2)keys.forEach((k,i)=>{if(old[i]===null)localStorage.removeItem(k);else localStorage.setItem(k,old[i]!);});}catch{setMessage('Browser storage rollback failed. Archive snapshot remains intact; export backups.');return false;}
   setMessage('Workspace restore could not write browser storage.');return false;
  }
 };
 const exportSession=async()=>{
  if(!file||!mediaReady||sessionBusy)return;const g=generation.current;
  setSessionBusy(true);setSessionNotice('Preparing local session export…');video.current?.pause();
  try{
   const obj=await buildSession();if(g!==generation.current)return;
   const fingerprint=obj.video.fingerprint;
   const loc=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=loc;a.download='swing-session.json';a.click();setTimeout(()=>URL.revokeObjectURL(loc),1000);
   setSessionNotice(fingerprint?'Session exported with sampled video fingerprint.':'Session exported without fingerprint (browser support unavailable).');
  }catch(e){if(g===generation.current)setSessionNotice('Export failed: '+String(e));}finally{if(g===generation.current)setSessionBusy(false);}
 };
 const restore=async(f?:File)=>{
  if(!f||!file||!mediaReady||sessionBusy)return;const token=generation.current,ticket=++restoreTicket.current;
  setSessionBusy(true);setSessionNotice('Validating session without replacing your current data…');video.current?.pause();
  try{
   const data=await readSessionFile(f,file,duration,aspect);if(token!==generation.current||ticket!==restoreTicket.current)return;
   // Commit only after full validation. Invalidate outstanding work from the earlier session.
   pendingImport.current=false;
   generation.current++;indexAbort.current?.abort();discardAnalysis();clubAbort.current?.abort();
   indexAbort.current=null;analysisAbort.current=null;clubAbort.current=null;setIndexBusy(false);setBusy(false);setChecking(false);setCacheIssue(false);setClubBusy(false);setClubProgress(0);setShaftPreview(null);setClubNotice('');setWarning('');setIndexNotice('');
   fpsUserSet.current=true;setAnnotationClock(data.video.annotationClock);setFrameIndex(data.video.frameIndex);setFps(data.video.fps);setProfile(data.profile);setProfiles(data.profiles);setMarks(data.marks);setDetailMarks(data.detailMarks);dispatchAnnotation({type:'replace',data:{manual:data.manual,drawings:data.drawings,guides:data.guides}});setFrames(data.frames);setPoseMeta(data.poseMeta);setClubFrames(data.clubFrames);setClubProofs(data.clubProofs);setMode(data.analysisMode);setPending([]);setSelection(null);setMessage('Session restored.');setSessionNotice('Session restored; editing history begins at the imported state.');
  }catch(e){if(token===generation.current&&ticket===restoreTicket.current)setSessionNotice(String(e));}
  finally{if(ticket===restoreTicket.current)setSessionBusy(false);}
 };
 const editorGeneration=generation.current;
 const unavailable=rows.filter(row=>row.state==='unknown');
 const oversized=!!file&&tooLarge(file.size);
 const hasSuggestions=mode!=='Manual'&&proposals.candidates.length>0;
 const guidance=!file?'Open a swing video to begin.':
  !mediaReady?'Waiting for the first video frame.':
  checking?'Checking the local library for this video.':busy?'Tracking body landmarks. Keep this clip open.':
  mode==='Manual'?'Pause and place landmarks with the Landmark tool. Mark Address at setup.':
  !frames.length?(oversized?'Trim this clip to 150 MiB or less for tracking.':ready?'Analyze this clip to measure body positions.':'Place landmarks manually or finish pose setup.'):
  !clipQuality.some(q=>q.usable)?'No reliable body landmarks detected. Try a clear, full-body view of one golfer or add landmarks in Hybrid mode.':
  !bodyFrames.length?audit.reason:
  marks.Address===undefined?'Confirm Address (P1) or pause at setup and mark it to measure changes from your starting position.':
  unavailable.length===rows.length?'Pause on a tracked frame and check landmark quality.':
  !profile.enabled?'Choose Practice targets to compare with your own ranges.':'Review measured positions against your selected targets.';
 const s=midpoint(pose.left_shoulder,pose.right_shoulder),h=midpoint(pose.left_hip,pose.right_hip);
 return <div className="app" data-palette={appearance.palette}>
  <header><div className="brand"><div className="brandmark">SC</div><div><h1>Swing Coach</h1><p>Video studio</p></div></div><div className="head-actions"><ThemePicker {...appearance}/><span className="local"><span/>Local workspace</span><button className="secondary" disabled={!file||!mediaReady||sessionBusy} onClick={exportSession}>Export session</button><button className="secondary" disabled={!file} onClick={saveVideo}>Save video</button><button className="secondary" disabled={sessionBusy||recordingOpen} onClick={()=>{video.current?.pause();setSection("coach");setRecordingOpen(true);requestAnimationFrame(()=>document.querySelector(".cameraPanel")?.scrollIntoView({block:"start"}));}}>Record swing</button><button className="primary" onClick={()=>fileInput.current?.click()}>+ Import video</button><input type="file" ref={fileInput} accept="video/*" hidden onChange={e=>{load(e.target.files?.[0]);e.target.value='';}}/></div></header>
  <div className="studioShell">
   <Navigation active={section} go={go} recording={recordingOpen}/>
   <main className={studio?'studioGrid':'singleScreen'}>
   <div className="playerColumn" hidden={!studio}>
   <section className="panel configuration"><div className="configGrid">
    <label>Club<select value={profile.club} onChange={e=>setConfig({club:e.target.value})}>{clubs.map(x=><option key={x}>{x}</option>)}</select></label>
    <label>Shot<select value={profile.shot} onChange={e=>setConfig({shot:e.target.value})}>{shots.map(x=><option key={x}>{x}</option>)}</select></label>
    <label>Camera<select value={profile.view} onChange={e=>setConfig({view:e.target.value as View})}><option>Down the line</option><option>Face-on</option></select></label>
    <label>Handedness<select value={profile.handed} onChange={e=>setConfig({handed:e.target.value})}><option>Right</option><option>Left</option></select></label>
   </div></section>
   {recordingOpen&&<CameraRecorder finalizeReady={recordingFinalizeReady} onClose={()=>setRecordingOpen(false)} onUse={load}/>}
   <section className="panel review" tabIndex={0} ref={reviewRegion} onKeyDown={handleReviewKey} aria-label="Video review workspace"><div className="panelTitle"><div><h2>Video review</h2><p>{file?file.name:'Face-on or down the line'}</p></div><div className="seg">{(['Manual','Automatic','Hybrid'] as Mode[]).map(m=><button key={m} className={mode===m?'selected':''} onClick={()=>chooseMode(m)} aria-pressed={mode===m}>{m}</button>)}</div></div>
    <div className="trackingStrip">
     <label><input type="checkbox" checked={trackImport} disabled={busy} onChange={e=>{
      const enabled=e.target.checked;setTrackImport(enabled);
      try{localStorage.setItem(trackingPreference,enabled?'on':'off')}catch{setMessage('Preference applies to this tab only.')}
     }}/> Track new videos automatically</label>
     <label><input type="checkbox" checked={keepOriginal} disabled={busy} onChange={e=>{
      setKeepOriginal(e.target.checked);
      try{localStorage.setItem('swing-coach-keep-original',e.target.checked?'yes':'no')}catch{setMessage('Original storage preference applies to this tab only.')}
     }}/> Keep originals on new analyses</label>
     {file&&<button className="textbtn libraryAction" onClick={()=>go('library')}>Video library</button>}
     {busy&&checking&&<div role="status">Checking saved analysis… <button className="secondary" onClick={cancelAnalysis}>Cancel lookup</button></div>}
     {busy&&!checking&&<div className="trackingRun" role="status"><progress aria-label="Tracking video"/><span>{describeProgress(analysisProgress,cancelPending)}</span>
      <button className="secondary" disabled={cancelPending} onClick={cancelAnalysis}>Cancel analysis</button></div>}
     {!busy&&message&&<p role="status">{message}</p>}
     {warning&&<p className="hint">{warning}</p>}
    </div>
    {!url?<div className="empty" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();load(e.dataTransfer.files[0]);}}><PracticePin unlock={appearance.unlock}/><h3>Start with one swing</h3><p>Drop a video here, or record a swing with your camera.</p><button className="primary" onClick={()=>fileInput.current?.click()}>Choose video</button><small>MP4 or another browser-supported format • stays local</small></div>:<div className="videoWrap"><div className="videoCanvas" ref={canvas} style={{aspectRatio:aspect,maxWidth:'min(100%, '+(aspect*550)+'px, '+(aspect*49)+'dvh, '+'max(180px, '+(aspect*100)+'dvh - '+(aspect*430)+'px))'}}>
      <video ref={video} key={url} src={url} playsInline preload="auto" onLoadedMetadata={()=>{const v=video.current!;if(!Number.isFinite(v.duration)||v.duration<=0||!v.videoWidth||!v.videoHeight){setMessage('This file has no usable video duration or dimensions.');return;}setDuration(v.duration);setMediaDimensions({w:v.videoWidth,h:v.videoHeight});setAspect(v.videoWidth/v.videoHeight);v.playbackRate=speed;}} onLoadedData={()=>{const v=video.current!;setMediaReady(true);if(!supportsFrameClock())fallbackClock(v);else if(lastPresented.current===null)onSeeked();}} onTimeUpdate={()=>{const v=video.current!;if(!supportsFrameClock()&&!v.seeking)fallbackClock(v);}} onSeeking={onSeeking} onSeeked={onSeeked} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)} onError={()=>{setMediaReady(false);setMessage('This video could not be played. Try an H.264 MP4 export.');}}/>
      {!!size.w&&<div className="stage" style={{pointerEvents:canEdit?'auto':'none',inset:'auto',left:contentRect.x,top:contentRect.y,width:size.w,height:size.h,visibility:seeking?'hidden':'visible'}}><Stage width={size.w} height={size.h} onClick={clickStage} onTap={clickStage}><Layer>
       {showSkeleton&&links.map(([a,b])=>pose[a]&&pose[b]&&Math.min(pose[a]!.confidence,pose[b]!.confidence)>=.65?<Line key={a+b} points={[...xy(pose[a]!),...xy(pose[b]!)]} stroke={a==='grip'?'#ffd24b':'#7ce9ba'} strokeWidth={2.5} listening={false}/>:null)}
       {visibleCandidate&&<Line points={[...xy(visibleCandidate.anchor),...xy(visibleCandidate.distal)]} stroke="#60d5fa" strokeWidth={3} dash={[8,5]} listening={false}/>}
       {showSpine&&s&&h&&Math.min(s.confidence,h.confidence)>=.65&&<Line points={[...xy(s),...xy(h)]} stroke="#facc65" strokeWidth={3} dash={[7,4]} listening={false}/>}
       {showSkeleton&&(showUncertain||estimates)&&Object.entries(visual).map(([j,p])=>!pose[j as Joint]&&(showUncertain||currentResolved.evidence[j as Joint]?.status==='estimated')&&<Circle key={'uncertain-'+j} x={p.x*size.w} y={p.y*size.h} radius={6} stroke="#ffb75a" strokeWidth={2} dash={[3,2]} listening={false}/>)}
       {showSkeleton&&Object.entries(pose).map(([j,p])=>p.confidence>=.65&&<Circle key={j} x={p.x*size.w} y={p.y*size.h} radius={5} fill={currentResolved.sources[j as Joint]==='manual'?'#ffd24b':currentResolved.sources[j as Joint]==='assisted'?'#ff9c4d':'#7ce9ba'} stroke="#102820" strokeWidth={1} draggable={canEdit&&tool==='landmark'} onClick={e=>{if(tool==='landmark'){e.cancelBubble=true;setJoint(j as Joint);setSelection({scope:'landmark',joint:j as Joint});}}} onTap={e=>{if(tool==='landmark'){e.cancelBubble=true;setJoint(j as Joint);setSelection({scope:'landmark',joint:j as Joint});}}} onDragEnd={e=>setPoint(j as Joint,{x:Math.max(0,Math.min(1,e.target.x()/size.w)),y:Math.max(0,Math.min(1,e.target.y()/size.h)),confidence:1})}/>)}
       {mode!=='Automatic'&&overlayDrawings.map(({drawing:d,scope})=>{
        const p=d.points,a=p[0],b=p[1],ang=d.kind==='angle'?jointAngle(a,b,p[2],aspect):null,selected=selection?.scope===scope&&selection.id===d.id;
        const stroke=selected?'#fff2b0':scope==='guide'?'#85cfff':'#ffd24b',select=(e:KonvaEventObject<MouseEvent|TouchEvent>)=>{e.cancelBubble=true;setSelection({scope,id:d.id});setPending([]);};
        return <React.Fragment key={scope+':'+d.id}>{d.kind==='circle'?<Circle x={a.x*size.w} y={a.y*size.h} radius={distance(a,b,aspect)*size.h} stroke={stroke} strokeWidth={selected?3:2} hitStrokeWidth={16} onClick={select} onTap={select}/>:<Line points={displayLine(d).flatMap(xy)} stroke={stroke} strokeWidth={selected?3:2} dash={scope==='guide'?[7,4]:undefined} hitStrokeWidth={16} onClick={select} onTap={select}/>}
        {ang!==null&&<Text x={b.x*size.w+9} y={b.y*size.h+9} text={ang.toFixed(1)+'°'} fontSize={16} fontStyle="bold" fill={stroke} listening={false}/>}
        {p.map((pt,i)=><Circle key={i} x={pt.x*size.w} y={pt.y*size.h} radius={selected?6:5} fill={stroke} draggable={canEdit} onClick={select} onTap={select} onDragEnd={e=>updateDrawing(scope,d.id,i,e.target.x(),e.target.y())}/>)}</React.Fragment>;
       })}
       {pending.map((p,i)=><Circle key={i} x={p.x*size.w} y={p.y*size.h} radius={5} fill="#ffd24b" listening={false}/>)}
      </Layer></Stage></div>}
      {showLiveFlags&&profile.enabled&&phase!=='Unmarked'&&!seeking&&liveCounts.graded>0&&<div className="liveFrameFlags" aria-label="Live practice flags">{liveCounts.bad>0&&<span className="flag bad">{liveCounts.bad} outside</span>}{liveCounts.warn>0&&<span className="flag warn">{liveCounts.warn} near</span>}{liveCounts.good>0&&<span className="flag good">{liveCounts.good} on target</span>}</div>}
      <div className="videoBadge">{currentPosition?currentPosition+' · '+positionName[currentPosition]:phase} · {clock(time)}</div>
     </div></div>}
{file&&<>
    {showLiveFlags&&<div className="liveFeedbackBar"><strong>Live feedback</strong>{seeking||frameSource==='pending'?<span className="hint">Waiting for presented frame</span>:!profile.enabled?<span className="hint">Measurements only · enable practice targets to see flags.</span>:!liveFlags.length?<span className="hint">No eligible graded metrics on this frame.</span>:<div className="liveMetrics">{liveFlags.map(f=><span key={f.id} className={'flag '+f.state}>{stateLabel[f.state]}: {f.name.replace('Projected ','')} {f.value}</span>)}</div>}</div>}
    {replayLabel&&<div className="syncBar" role="status"><strong>{replayLabel}</strong><button className="secondary" onClick={()=>replayStop.current?.()}>Stop replay</button></div>}
    <div className="transport"><div className="timeline"><input aria-label="Video timeline" type="range" min={0} max={duration||1} step={.001} value={time} disabled={!mediaReady} onChange={e=>{video.current?.pause();seek(+e.target.value);}}/><div className="timelineMarks">{Object.entries(confirmed).map(([m,t])=>duration>0&&t!==undefined&&<button key={m} title={m+' '+clock(t)+' · '+stateLabel[(timelineSummary.find(s=>s.position===m)?.status??'unknown') as keyof typeof stateLabel]} style={{left:100*t/duration+'%',background:colors[(timelineSummary.find(s=>s.position===m)?.status??'unknown') as keyof typeof colors]}} onClick={()=>{video.current?.pause();seek(t);}}/>)}</div></div><div className="transportRow"><button className="iconbtn" disabled={!mediaReady||seeking} title={frameIndex?'Previous indexed frame':'Previous approximate frame'} onClick={()=>step(-1)}>⏮</button><button className="play" disabled={!mediaReady||seeking} onClick={toggle}>{playing?'Ⅱ':'▶'}</button><button className="iconbtn" disabled={!mediaReady||seeking} title={frameIndex?'Next indexed frame':'Next approximate frame'} onClick={()=>step(1)}>⏭</button><span className="timer">{clock(time)} / {clock(duration)}</span><div className="spacer"/><label className="compact">FPS <select value={fps} onChange={e=>{fpsUserSet.current=true;setFps(+e.target.value);}} disabled={sessionBusy||Object.keys(manual).length>0||Object.keys(drawings).length>0||annotations.past.length>0||annotations.future.length>0||clubFrames.length>0}>{[...new Set([24,25,30,50,60,120,240,fps])].sort((a,b)=>a-b).map(n=><option key={n} value={n}>{Number(n.toFixed(2))}</option>)}</select></label><label className="compact">Speed <select value={speed} onChange={e=>setSpeed(+e.target.value)}>{[.1,.25,.5,.75,1].map(n=><option key={n} value={n}>{n}×</option>)}</select></label><label className="check"><input type="checkbox" checked={loop} onChange={e=>setLoop(e.target.checked)}/>Loop</label></div></div>
</>}
</section></div>
   <div className="screen" id="pane-coach" tabIndex={-1} hidden={section!=='coach'}>
   <section className="panel feedback"><div className="panelTitle"><div><div className="eyebrow">COACHING REVIEW</div><h2>{currentPosition?currentPosition+' · '+positionName[currentPosition]:phase==='Unmarked'?'Swing feedback':phase}</h2><p>{profile.club} · {profile.shot}</p></div><div className="phaseDot"/></div>
    {!file&&<ol className="firstSteps">
     <li><strong>Choose your setup</strong><p>Check the club, shot, camera angle and handedness.</p></li>
     <li><strong>Import or record</strong><p>Keep your full body in view for one swing.</p></li>
     <li><strong>Review the swing</strong><p>Check suggested positions and compare them with your targets.</p></li>
    </ol>}
    {file&&!busy&&(frames.length>0||snapshots.length>0)&&<SwingBrief samples={briefSamples} preview={!snapshots.length&&briefSamples.length>0} enabled={profile.enabled} enable={()=>setConfig({enabled:true})} go={go}/>}
    {(file||setupProblem)&&<>
    <div className="coachNext">
     <strong>{busy?'Tracking in progress':hasSuggestions?'Review suggested checkpoints':'Next step'}</strong>
     <p>{guidance}</p>
     {!statusChecked?<p>Checking local pose setup…</p>:setupProblem&&<div><p>{setupProblem}</p><button className="secondary" onClick={checkSetup}>Recheck pose setup</button></div>}
     {ready&&file&&mediaReady&&!busy&&!sessionBusy&&!oversized&&mode!=='Manual'&&!frames.length&&<button className="primary" onClick={()=>void analyze(true)}>{cacheIssue?'Reanalyze':'Analyze this clip'}</button>}
     {frames.length>0&&mode!=='Manual'&&ready&&!busy&&<button className="secondary" disabled={sessionBusy||oversized} onClick={()=>void analyze(true)}>Reanalyze</button>}
     {file&&mediaReady&&!busy&&<button className="textbtn" onClick={()=>go('checkpoints')}>{hasSuggestions?'Review suggestions · '+proposals.candidates.map(c=>c.phase).join(', '):'Go to swing checkpoints'}</button>}
    </div>
    </>}
    {file&&<>
    <div className="coach-intro"><strong>{profile.enabled?'Practice targets enabled':'Measurement mode'}</strong><p>{profile.referencePin?Math.abs(profile.referencePin.aspect-aspect)>=.02?'Reference aspect differs: all target flags withheld.':'Personal exemplar bands apply only at explicitly configured checkpoints. They are not validated ideals.':profile.enabled?'Flags compare against exploratory targets you selected—not a validated ideal swing.':'Choose Practice targets to set your ranges. No validated ideal-swing ranges are bundled.'}</p></div>
    <div className="contextCue"><h3>{cue.title}</h3><p>{cue.description}</p><details><summary>Supporting resources</summary>{cue.references.map(ref=><a key={ref} href={sources[ref].url} target="_blank" rel="noreferrer">{sources[ref].title}</a>)}</details></div>
    {priority.length>0&&<div className="priority"><div className="eyebrow">PRACTICE PRIORITY</div>{priority.map(r=><div key={r.id}><strong>{r.name}</strong><p>{r.action}</p></div>)}</div>}
    <div className="metricList">{rows.filter(r=>r.state!=='unknown').map(r=><div className="metric" key={r.id}><div className="metricTop"><div><h3>{r.name}</h3><span className="state" style={{color:colors[r.state]}}>● {stateLabel[r.state]}</span></div><strong>{r.value}</strong></div><p>{r.reason}</p><div className="target">Target: {r.target}</div>{(()=>{const ev=metricEvidence(r.id==='stance'&&profile.view!=='Face-on'?'not-applicable':r.id,profile.handed,currentResolved.evidence,baseResolved?.evidence??{},phase);if(!ev)return null;return <div className="target">{ev.missing.length?<>Needs: {ev.missing.join(', ')}</>:<>Evidence: {ev.sources.join(' + ')}{ev.score!==null?' · lowest observation score '+Math.round(ev.score*100)+'% (not calibrated)':''}</>}</div>})()}{(r.state==='bad'||r.state==='warn'||r.state==='good')&&<p className="action">{r.action}</p>}</div>)}</div>
    {unavailable.length>0&&<details className="measurementHelp">
     <summary>Unavailable measurements ({unavailable.length}) · See why</summary>
     {unavailable.map(row=>{
      const ev=metricEvidence(row.id,profile.handed,currentResolved.evidence,baseResolved?.evidence??{},phase);
      return <div key={row.id}><strong>{row.name}</strong>
       <p>{measurementHint(row.id,ev?.missing??[],marks.Address!==undefined,profile.view==='Face-on',phase==='Address')}</p></div>
     })}
    </details>}
    </>}
   </section>
   </div>
   <div className="screen" id="pane-checkpoints" tabIndex={-1} hidden={section!=='checkpoints'}>
   <section id="swing-checkpoints" className="panel checkpoints"><div className="panelTitle"><div><h2>Swing checkpoints</h2><p>Pause and mark the key frames in sequence.</p></div><button disabled={!mediaReady||sessionBusy||busy||!ready||oversized||mode==='Manual'} className="secondary" onClick={()=>void analyze(true)}>{busy?'Tracking…':frames.length||cacheIssue?'Reanalyze':'Run auto tracking'}</button></div>
   <div className="checkpointsGrid">{checkpointNames.map(m=><div key={m} className={'checkpoint '+(phase===m?'current':'')}><strong>{corePosition[m]} · {m}</strong><span>{marks[m]===undefined?'Not marked':clock(marks[m]!)}</span><div><button disabled={!editable} onClick={()=>mark(m)}>{marks[m]===undefined?'Mark':'Replace'}</button>{marks[m]!==undefined&&<><button onClick={()=>{video.current?.pause();seek(marks[m]!)}}>Go</button><button title={'Clear '+m} onClick={()=>removeMark(m)}>×</button></>}</div></div>)}</div>
   {mode!=='Manual'&&frames.length>0&&<div className="candidateBox"><h3>Suggested checkpoints from auto tracking</h3><p>{bodyFrames.length?proposals.message:'Automatic candidates withheld until the body timeline is usable.'}</p><p className="hint">{Math.round(proposals.coverage*100)}% usable tracked samples. Candidate timing is heuristic, not a measurement of ball contact.</p>{proposals.candidates.map(c=><div key={c.phase} className="candidateRow"><div><strong>{c.phase} · {clock(c.t)}</strong><p>{c.evidence}</p></div><button className="secondary" onClick={()=>{reviewCandidate(c.t);}}>Review</button><button className="primary" disabled={!canMark(marks,c.phase,c.t)||!canSetPosition(marks,detailMarks,corePosition[c.phase],c.t)} onClick={()=>{reviewCandidate(c.t);mark(c.phase,c.t);}}>Confirm</button></div>)}</div>}
   <details className="detailedPositions"><summary>Intermediate swing positions (optional)</summary><p className="hint">Mark only positions actually reached by this swing. Short pitches, chips and half-swings may not include every position. A visible line crossing is a projection, not confirmation of true shaft or arm parallel.</p><div className="detailedGrid">{detailPositions.map(p=><div key={p} className={'checkpoint '+(currentPosition===p?'current':'')}><strong>{p} · {positionName[p]}</strong><span>{detailMarks[p]===undefined?'Not marked':clock(detailMarks[p]!)}</span><div><button disabled={!editable} onClick={()=>markDetail(p)}>{detailMarks[p]===undefined?'Mark':'Replace'}</button>{detailMarks[p]!==undefined&&<><button onClick={()=>{video.current?.pause();seek(detailMarks[p]!)}}>Go</button><button title={'Clear '+p} onClick={()=>removeDetail(p)}>×</button></>}</div></div>)}</div>
   {intermediateProposals.length>0&&<div className="candidateBox"><h3>Suggested intermediate positions</h3><p>Review each frame before confirming. Point scores describe the input landmarks, not the chance of a correct checkpoint. Manual points can score 1.00.</p>{intermediateProposals.map(c=><div key={c.position} className="candidateRow"><div><strong>{c.position} · {clock(c.t)}</strong><p>{c.evidence}</p></div><button className="secondary" onClick={()=>{reviewCandidate(c.t)}}>Review</button><button className="primary" disabled={!canSetPosition(marks,detailMarks,c.position,c.t)} onClick={()=>{reviewCandidate(c.t);markDetail(c.position,c.t)}}>Confirm</button></div>)}</div>}
   {skippedPositions.length>0&&<details><summary>Why some positions were skipped ({skippedPositions.length})</summary>{skippedPositions.map(c=><p key={c.position}><strong>{c.position} · {positionName[c.position]}</strong> — {c.reason}</p>)}</details>}</details>
   <div className="notice">{!statusChecked?'Checking pose runtime…':ready?'Pose setup files detected; inference not verified.':'Automatic pose runtime not installed. Manual analysis is available now; see setup guide.'} {frames.length>0&&' '+frames.length+' tracked samples.'}</div>{frames.length>0&&audit.state==='geometry-conflict'&&<p className="notice">Automatic body samples hidden because decoded and displayed video geometry may differ. Manual annotations remain available; export an upright square-pixel clip to reanalyze.</p>}
<details><summary>Checkpoint benchmarking</summary>
   {file&&mediaReady&&(benchmarkInputs&&frameIndex&&mode!=='Manual'&&annotationClock==='presentation'?<CheckpointBenchmark key={url} clip={file} index={frameIndex} aspect={aspect} duration={duration} {...benchmarkInputs} profile={profile} jump={reviewCandidate}/>:<p className="hint">For checkpoint benchmarking, export a separate Manual session before tracking. Use decoded frame indexing and run body tracking in Automatic or Hybrid mode.</p>)}
</details></section>
   </div>
   <div className="screen" id="pane-tools" tabIndex={-1} hidden={section!=='tools'}>
<section className="panel toolsPanel"><h2>Drawing tools</h2>
    <div className="toolbar"><div className="tool-group">{(['landmark','line','circle','angle','horizontal','vertical'] as Tool[]).map(t=><button key={t} disabled={mode==='Automatic'||sessionBusy} aria-pressed={tool===t} className={tool===t?'active':''} onClick={()=>{setTool(t);setPending([]);setSelection(null);}}>{t==='horizontal'?'Horizontal':t==='vertical'?'Vertical':label(t)}</button>)}</div>{tool==='landmark'?<select aria-label="Landmark to place" value={joint} disabled={mode==='Automatic'} onChange={e=>{setJoint(e.target.value as Joint);setSelection({scope:'landmark',joint:e.target.value as Joint});}}>{jointNames.map(j=><option key={j} value={j}>{label(j)}</option>)}</select>:<label className="compact">Draw on <select aria-label="Drawing scope" value={drawingScope} disabled={mode==='Automatic'} onChange={e=>{setDrawingScope(e.target.value as 'frame'|'guide');setPending([]);setSelection(null);}}><option value="frame">This frame</option><option value="guide">All frames (guide)</option></select></label>}</div>
    <div className="annotationActions">
     <button className="secondary" disabled={!canEdit||!annotations.past.length} title={annotations.past.at(-1)?.label||'Nothing to undo'} onClick={()=>historyAction('undo')}>Undo</button>
     <button className="secondary" disabled={!canEdit||!annotations.future.length} title={annotations.future.at(-1)?.label||'Nothing to redo'} onClick={()=>historyAction('redo')}>Redo</button>
     <button className="secondary" disabled={!canEdit||!selectedExists} onClick={deleteSelected}>Delete selected</button>
     <button className="textbtn" disabled={!canEdit||(!activeDraw.length&&!Object.keys(manual[frameKey]||{}).length)} onClick={clearFrame}>Clear frame</button>
     <button className="textbtn" disabled={!canEdit||!guides.length} onClick={clearGuides}>Clear guides</button>
    </div>
    <p className="hint">{mode==='Automatic'?'Automatic pose is read-only. Switch to Hybrid to restore and correct your manual work.':tool==='landmark'?'Pause, choose a landmark, click or drag it. Yellow dots are manual corrections. Hollow orange points are visual-only estimates or observations needing review.':tool==='angle'?'Click three points; the second is the angle vertex.':tool==='horizontal'||tool==='vertical'?'Click once to position a full-width or full-height line.':'Click two points; drag handles to refine the drawing.'} Persistent guides stay fixed in screen coordinates and do not track your body.</p>
    <div className="overlayToggles"><label className="check"><input type="checkbox" checked={showSkeleton} onChange={e=>setShowSkeleton(e.target.checked)}/>Joints & limb lines</label><label className="check"><input type="checkbox" checked={showSpine} onChange={e=>setShowSpine(e.target.checked)}/>Torso axis</label><label className="check"><input type="checkbox" checked={showDrawing} onChange={e=>setShowDrawing(e.target.checked)}/>Frame drawings</label><label className="check"><input type="checkbox" checked={showGuides} onChange={e=>setShowGuides(e.target.checked)}/>All-frame guides</label><label className="check"><input type="checkbox" checked={showLiveFlags} onChange={e=>setShowLiveFlags(e.target.checked)}/>Live feedback flags</label></div>
    {file&&mode!=='Manual'&&(frames.length>0||clubFrames.length>0)&&<PoseQualityPanel audit={audit} quality={clipQuality} evidence={currentResolved.evidence} selected={joint} canCorrect={canEdit} onSelect={j=>{setJoint(j);setTool('landmark');setSelection({scope:'landmark',joint:j});}} showUncertain={showUncertain} onShowUncertain={setShowUncertain} estimates={estimates} onEstimates={setEstimates} hasPrevious={!!previousTracked&&mediaReady&&!sessionBusy} hasNext={!!nextTracked&&mediaReady&&!sessionBusy} onPrevious={()=>{video.current?.pause();if(previousTracked)seek(previousTracked.t);}} onNext={()=>{video.current?.pause();if(nextTracked)seek(nextTracked.t);}}/>}
    {mode!=='Automatic'&&(activeDraw.length>0||guides.length>0||Object.keys(manual[frameKey]||{}).length>0)&&<div className="annotationList"><strong>Annotations</strong><div>{overlayDrawings.map(({drawing:d,scope},i)=><button className={'annotationChip '+(selection?.scope===scope&&selection.id===d.id?'active':'')} key={scope+':'+d.id} aria-pressed={selection?.scope===scope&&selection.id===d.id} onClick={()=>setSelection({scope,id:d.id})}>{scope==='guide'?'Guide':'Frame'} · {label(d.kind)} {i+1}</button>)}{Object.keys(manual[frameKey]||{}).map(j=><button className={'annotationChip '+(selection?.scope==='landmark'&&selection.joint===j?'active':'')} key={j} aria-pressed={selection?.scope==='landmark'&&selection.joint===j} onClick={()=>{setSelection({scope:'landmark',joint:j as Joint});setJoint(j as Joint);}}>{label(j)}</button>)}</div></div>}
    <details className="shortcutHelp"><summary>Keyboard shortcuts</summary><p>Focus the video review area or click the canvas. Space plays/pauses; left/right arrows step; Ctrl/Cmd+Z undoes; Ctrl/Cmd+Shift+Z or Ctrl+Y redoes; Delete removes the selected manual annotation; Esc cancels a partial drawing. Shortcuts do not override text fields, buttons or video controls.</p></details>
    <div className="clubTools"><div><h3>Assisted club tracking</h3><p>In Hybrid mode, mark Grip and Clubhead on a paused frame, then follow those visible image patches a short distance in both directions. It stops when matching becomes unreliable. Find possible shaft uses one grip or the tracked wrist midpoint; the dashed cyan line is a candidate only, never graded or saved as a clubhead.</p></div><div className="clubActions"><button className="secondary" disabled={!editable||mode==='Manual'||clubBusy||indexBusy||!clubCaptureReady||frameSource!=='presented'||annotationClock!=='presentation'||!candidateAnchor} onClick={findShaft}>Find possible shaft</button>{visibleCandidate&&<button className="textbtn" onClick={()=>setShaftPreview(null)}>Hide candidate</button>}<label className="compact">Capture <select value={captureMode} onChange={e=>setCaptureMode(e.target.value as typeof captureMode)} disabled={clubBusy}><option value="verified">Decoded frames (FFmpeg)</option><option value="visual">Browser seeks (visual only)</option></select></label><label className="compact">Range <select value={trackRange} onChange={e=>setTrackRange(+e.target.value)} disabled={clubBusy}><option value={.15}>±0.15 s</option><option value={.25}>±0.25 s</option><option value={.4}>±0.40 s</option></select></label><button className="secondary" disabled={!editable||mode!=='Hybrid'||clubBusy||indexBusy||!manual[key(time)]?.grip||!manual[key(time)]?.clubhead} onClick={trackClub}>{clubBusy?'Tracking '+clubProgress+' samples…':'Track marked club'}</button>{clubBusy?<button className="secondary" onClick={()=>clubAbort.current?.abort()}>Cancel</button>:<button className="textbtn" disabled={sessionBusy||!clubFrames.length} onClick={()=>{setClubFrames([]);setClubProofs({});setClubNotice('Assisted club samples cleared.')}}>Clear assisted samples</button>}</div><p className="hint">{clubFrames.length} assisted samples · {Object.keys(clubProofs).length} timestamp-matched. {clubCaptureReady?'Local capture available.':'Local capture unavailable; choose browser seeks for visual-only tracking.'} Decoded-frame patches may provisionally measure shaft geometry if the original seed remains unchanged. Browser-seek points are visual-only.</p>{clubNotice&&<p className="notice" role="status">{clubNotice}</p>}</div>
    {file&&<div className="timebaseBar"><div><strong>{seeking?'Seeking…':frameSource==='presented'?'Presented video frame':frameSource==='indexed'?'Indexed frame estimate':frameSource==='pending'?'Waiting for a decoded frame':'Approximate video clock'}</strong><p className="hint">{frameIndex?'Decoded timestamp stepping · '+(frameIndex.variable_rate?'variable rate':'approximately constant rate'):'Frame stepping uses selected FPS until decoded timestamps are indexed.'} {annotationClock==='nominal'?'Annotations use nominal frame buckets (legacy/fallback).':'Annotations use presentation timestamps.'}</p>{indexNotice&&<p className="hint" role="status">{indexNotice}</p>}</div><button className="secondary" disabled={!mediaReady||!indexReady||indexBusy||clubBusy||sessionBusy} onClick={getIndex}>{indexBusy?'Indexing…':frameIndex?'Rebuild frame index':'Read frame timestamps'}</button>{indexBusy&&<button className="secondary" onClick={()=>{indexAbort.current?.abort();setIndexNotice('Index request cancelled. Local decoder may finish in the background.');}}>Cancel index request</button>}{!indexReady&&<span className="hint">Optional FFmpeg/ffprobe not available.</span>}{!seeking&&frameSource==='nominal'&&annotationClock==='presentation'&&!Object.keys(manual).length&&!Object.keys(drawings).length&&!annotations.past.length&&!annotations.future.length&&<button className="secondary" onClick={()=>{setAnnotationClock('nominal');setTime(Math.round((video.current?.currentTime||0)*fps)/fps);}}>Use approximate annotations</button>}</div>}
</section>
   </div>
   <div className="screen" id="pane-targets" tabIndex={-1} hidden={section!=='targets'}>
   <section className="panel targets"><h2>Practice reference</h2><p>Targets are stored separately for each club, shot, view and handedness. Defaults are experimental.</p>
   {scenario&&<div className="contextCue"><h3>{scenario.family} · {scenario.context.club} · {scenario.context.shot}</h3><p>{scenario.status==='specialty-review'?'Specialty pairing — use matched personal/coach reference.':'Built-in qualitative reference · v'+scenario.version+' · no validated numeric bands'}</p><ul>{scenario.focus.map(f=><li key={f}>{f}</li>)}</ul><p>{scenario.viewNote}</p><p>{scenario.note}</p><details><summary>Reference coverage</summary><p>{catalogSize} exact club × shot × view × handedness contexts cataloged. No cross-context numeric substitution. Confirm {scenario.core.join(', ')}; optional {scenario.optional.join(', ')} only if reached. Camera/lie and intended carry must be matched independently.</p></details></div>}
   {profile.referencePin&&<div className="notice"><strong>Personal reference: {profile.referencePin.sourceLabel}</strong><p>{profile.referencePin.positionCount} original positions · {profile.referencePin.metricCount} original measured bands · one local exemplar · {profile.referencePin.modified?'user-adjusted':'draft tolerances'} · version {profile.referencePin.version}. No global defaults or unmarked-frame grading.</p><button className="secondary" onClick={()=>{setProfile(defaultProfile(profile.club,profile.shot,profile.view,profile.handed));setReferenceStatus('Restored exploratory default targets; flags disabled.');}}>Reset to exploratory defaults</button></div>}<label className="check enable"><input type="checkbox" checked={profile.enabled} onChange={e=>setConfig({enabled:e.target.checked})}/>Enable provisional target flags</label>{profile.gradeScope!=='checkpoint-only'&&<><label>Maximum head movement (% address torso length)<input type="number" min={1} max={100} value={Math.round(profile.headMax*100)} onChange={e=>setConfig({headMax:Math.min(1,Math.max(.01,+e.target.value/100))})}/></label><label>Maximum projected torso angle change (°)<input type="number" min={1} max={90} value={profile.torsoMax} onChange={e=>setConfig({torsoMax:Math.min(90,Math.max(1,+e.target.value))})}/></label><label>Impact shaft angle target (° from vertical, optional)<input type="number" min={0} max={90} placeholder="No target" value={profile.shaftTarget??''} onChange={e=>setConfig({shaftTarget:e.target.value===''?null:Math.min(90,Math.max(0,+e.target.value))})}/></label><label>Shaft angle tolerance (°)<input type="number" min={1} max={45} value={profile.shaftTolerance} onChange={e=>setConfig({shaftTolerance:Math.min(45,Math.max(1,+e.target.value))})}/></label><label>Maximum hip center movement (% address torso length, optional)<input type="number" min={1} max={100} placeholder="No target" value={profile.hipMax==null?'':Math.round(profile.hipMax*100)} onChange={e=>setConfig({hipMax:e.target.value===''?null:Math.min(1,Math.max(.01,+e.target.value/100))})}/></label><label>Lead elbow angle at top (°, optional)<input type="number" min={0} max={180} placeholder="No target" value={profile.topElbowTarget??''} onChange={e=>setConfig({topElbowTarget:e.target.value===''?null:Math.min(180,Math.max(0,+e.target.value))})}/></label><label>Lead elbow angle at impact (°, optional)<input type="number" min={0} max={180} placeholder="No target" value={profile.impactElbowTarget??''} onChange={e=>setConfig({impactElbowTarget:e.target.value===''?null:Math.min(180,Math.max(0,+e.target.value))})}/></label><label>Lead elbow target tolerance (°)<input type="number" min={1} max={90} value={profile.elbowTolerance??12} onChange={e=>setConfig({elbowTolerance:Math.min(90,Math.max(1,+e.target.value))})}/></label><details className="phaseTargets"><summary>Optional checkpoint-specific overrides</summary>{(['Top','Impact'] as const).map(phaseName=><div key={phaseName}><h3>{phaseName}</h3>{(['HeadMax','TorsoMax','HipMax'] as const).map(metric=>{const field=(phaseName.toLowerCase()+metric) as 'topHeadMax'|'impactHeadMax'|'topTorsoMax'|'impactTorsoMax'|'topHipMax'|'impactHipMax';const percent=metric!=='TorsoMax';return <label key={field}>{metric==='HeadMax'?'Head movement (%)':metric==='HipMax'?'Hip movement (%)':'Torso inclination change (°)'}<input type="number" min={1} max={percent?100:90} placeholder="Use default" value={profile[field]==null?'':percent?Math.round(profile[field]!*100):profile[field]} onChange={e=>setConfig({[field]:e.target.value===''?null:percent?Math.min(1,Math.max(.01,+e.target.value/100)):Math.min(90,Math.max(1,+e.target.value))})}/></label>})}</div>)}</details></>}
   <details className="phaseTargets"><summary>Specific targets for P1–P10</summary><p className="hint">{profile.gradeScope==='checkpoint-only'?'Only explicitly set fields at confirmed positions are graded. Draft tolerances are editable; unset fields stay measurement-only.':'These override applicable defaults only at a confirmed position. At address, displacement relative to itself is not graded. Set values from a coach-approved or personal reference; no ideal numbers are built in.'}</p><label>Checkpoint<select value={targetPosition} onChange={e=>setTargetPosition(e.target.value as Position)}>{positions.map(p=><option key={p} value={p}>{p} · {positionName[p]}</option>)}</select></label>
   {([{k:'headMax',n:'Head movement (%)',min:1,max:100,percent:true},{k:'torsoMax',n:'Torso inclination change (°)',min:1,max:90},{k:'hipMax',n:'Hip movement (%)',min:1,max:100,percent:true},{k:'shaftTarget',n:'Shaft angle from vertical (°)',min:0,max:90},{k:'shaftTolerance',n:'Shaft tolerance (°)',min:1,max:90},{k:'elbowTarget',n:'Lead elbow angle (°)',min:0,max:180},{k:'elbowTolerance',n:'Lead elbow tolerance (°)',min:1,max:90},{k:'armTarget',n:'Lead arm angle from horizontal (°)',min:0,max:90},{k:'armTolerance',n:'Lead arm tolerance (°)',min:1,max:90},{k:'hingeTarget',n:'Forearm–shaft angle (°)',min:0,max:180},{k:'hingeTolerance',n:'Forearm–shaft tolerance (°)',min:1,max:90},{k:'postureTarget',n:'Torso angle from vertical (°)',min:0,max:90},{k:'postureTolerance',n:'Torso angle tolerance (°)',min:1,max:90},{k:'stanceTarget',n:'Stance width (% address torso length)',min:10,max:300,percent:true},{k:'stanceTolerance',n:'Stance width tolerance (%)',min:1,max:100,percent:true}] as {k:keyof PositionTarget;n:string;min:number;max:number;percent?:boolean}[]).filter(f=>targetPosition==='P1'? !['headMax','torsoMax','hipMax'].includes(f.k)&&(profile.view==='Face-on'||!['stanceTarget','stanceTolerance'].includes(f.k)):!['stanceTarget','stanceTolerance'].includes(f.k)).map(f=>{const v=profile.positionTargets?.[targetPosition]?.[f.k];return <label key={f.k}>{f.n}<input type="number" min={f.min} max={f.max} value={v==null?'':f.percent?Math.round(v*100):v} placeholder={profile.gradeScope==='checkpoint-only'?'Unset / no flag':'Inherit / unset'} onChange={e=>{const n=Math.max(f.min,Math.min(f.max,+e.target.value));setPositionTarget(f.k,e.target.value===''?null:f.percent?n/100:n)}}/></label>})}
   </details>
   <div className="referenceLibrary"><h3>Saved reference library</h3><p className="hint">{Object.keys(savedReferences).length} saved profiles · Targets are user-selected, not verified ideal positions.</p><label>Reference notes (coach, drill or video source)<textarea maxLength={500} rows={2} value={referenceNote} onChange={e=>setReferenceNote(e.target.value)}/></label><div className="referenceActions"><button className="primary" onClick={saveReference}>Save profile</button><button className="secondary" disabled={!Object.keys(savedReferences).length} onClick={exportReferences}>Export library</button></div><label className="restore">Import reference library (replaces saved profiles with matching context)<input type="file" accept=".json,application/json" onChange={e=>{importReferences(e.target.files?.[0]);e.target.value=''}}/></label>{referenceStatus&&<p className="notice" role="status">{referenceStatus}</p>}</div>
   <p className="hint">Mark Address, Top and Impact in order. Place or track the needed landmarks. Head, torso and optional hip movement flags apply from backswing through impact. Shaft and forearm–shaft angles require manual or assisted club endpoints. Position-specific targets apply at confirmed checkpoints. These are projected 2D metrics.</p></section>
   </div>
   <div className="screen" id="pane-review" tabIndex={-1} hidden={section!=='review'}>
   <section className="panel swingSummary">{section==='review'&&message&&<p role="status" className="notice">{message}</p>}<div className="panelTitle"><div><h2>Checkpoint review</h2><p>Review the confirmed positions across the swing, even when not paused on them.</p></div><div className="referenceActions"><button className="secondary" disabled={!file||!snapshots.length} onClick={exportReview}>Export coaching report</button><button className="primary" disabled={!file||!mediaReady||!captureOK||reviewSaving||snapshots.length===0} onClick={()=>void saveReview()}>Save review</button></div></div>
   {file&&mediaReady&&<><CaptureFields capture={capture} prior={previousReview?.capture} change={setCameraSetup}/>{!captureOK&&<p className="notice">Use positive camera values up to 1,000 cm height, 10,000 cm distance and 1,000 FPS, or leave blank.</p>}</>}
   {snapshots.length===0?<p className="notice">Mark address, top and impact first. Then annotate or track landmarks at each checkpoint.</p>:<>
   <SequencePanel key={url} result={sequence} patternAt={patternAt} profile={profile} disabled={!mediaReady||sessionBusy} hasFocus={!!focus} onReplay={s=>{
    const v=video.current,range=replayWindow(s.from.t,s.to.t,duration,frameIndex);
    if(!v||!range)return;
    replayStop.current?.();setSection('coach');requestAnimationFrame(()=>v.scrollIntoView({block:'center'}));
    setReplayLabel(s.title+' · '+s.from.position+' → '+s.to.position+' · ¼ speed');
    replayStop.current=replay(v,range,error=>{setReplayLabel('');replayStop.current=null;if(error)setMessage(error)});
   }} onJump={t=>{const v=video.current;v?.pause();const i=frameIndex?matchIndexedTime(frameIndex,t):null;seek(frameIndex&&i!==null?seekForFrame(frameIndex,i):t);setSection('coach');requestAnimationFrame(()=>v?.scrollIntoView({block:'center'}));}} onFocus={s=>{if(s.focus)startFocus(checkpointLabel[s.focus.position],s.focus.position,s.metric)}}/>
   {priorities.length>0&&<div className="priority"><div className="eyebrow">TOP PRACTICE PRIORITIES</div><p>Repeated misses on the same side come first, followed by individual flags and mixed results. Within each group, stronger flags come first.</p>{priorities.map(x=><div key={x.feedback.id}><strong>{x.position||x.phase} · {x.feedback.name}</strong><p>{x.summary}</p><p>Measured {x.feedback.value} · Target: {x.feedback.target}</p><p>{x.pattern==='mixed'?'Check the setup and landmark placement before making a change.':x.feedback.action}</p><button className="textbtn" onClick={()=>reviewCandidate(x.t)}>Review frame</button><button className="secondary" disabled={!!focus||!file} onClick={()=>startFocus(x.phase,x.position,x.feedback.id)}>Choose practice focus</button></div>)}</div>}
   {positives.length>0&&<div className="positiveSummary"><h3>Keep doing these</h3>{positives.map(p=><p key={p.name}><strong>{p.name}</strong> · Within target at {p.good} graded checkpoint{p.good===1?'':'s'}.</p>)}</div>}
   {priorities.length>0&&<details className="practicePlan" open={!sequence.items.length||priorities.some(x=>x.pattern!=='single')}><summary>Practice plan for top priorities</summary>{priorities.map(x=>{const drill=drillFor(x.feedback.id,profile,x.position,x.pattern);return <div className="drillCard" key={x.feedback.id}><strong>{drill.title} · {x.position||x.phase}</strong><ol>{drill.steps.map(step=><li key={step}>{step}</li>)}</ol><p><strong>Retest:</strong> {drill.retest}</p><details><summary>Supporting resources</summary>{[...new Set(drill.references)].map(ref=><a key={ref} href={sources[ref].url} target="_blank" rel="noreferrer">{sources[ref].title}</a>)}</details></div>})}</details>}
   {tempo&&<div className="tempoCard"><h3>Recorded swing timing</h3><div className="tempoNumbers"><div><span>Address → top</span><b>{clock(tempo.backswing)}</b></div><div><span>Top → impact</span><b>{clock(tempo.downswing)}</b></div><div><span>Ratio</span><b>{tempo.ratio.toFixed(2)} : 1</b></div></div><p className="hint">Based on confirmed video timestamps, not necessarily true motion time. Address may include a setup pause. No ideal ratio is assumed.</p></div>}
   <FeedbackTimeline snapshots={snapshots} profile={profile} disabled={!mediaReady||sessionBusy} onSeek={t=>{setSection('coach');reviewCandidate(t);}}/></>}
   {focus&&<PracticeFocusPanel key={focus.id+url} task={focus} current={currentReview} clip={focusClip} onChange={writeFocus} onFinish={finishFocus} onClear={()=>writeFocus(null)}/>}
   <h3 className="historyTitle">Practice history</h3><p className="hint">Recent reviews from the local database and browser cache, not the videos. Up to 50 recent entries; older records remain in the archive.</p>
   {recurring.length>0&&<div className="candidateBox"><h3>Patterns across swings</h3><p>This swing and up to five recent matching recordings. Only graded measurements at the same checkpoint count.</p>{recurring.map(r=><p key={r.position+r.feedback.id}><strong>{r.position} · {r.feedback.name}</strong> · {r.summary}</p>)}</div>}
   {history.length===0?<p className="notice">No reviews saved yet.</p>:<div className="historyControls"><select aria-label="Select previous review" value={selectedReview} onChange={e=>setSelectedReview(e.target.value)}><option value="">Select a previous review</option>{history.map(r=><option key={r.id} value={r.id}>{new Date(r.created).toLocaleString()} · {r.profile.club} · {r.videoName}</option>)}</select><button className="secondary" disabled={!previousReview||reviewSaving} onClick={()=>void removeReview()}>Remove</button></div>}
   {previousReview&&<div className="comparison">{!file||!snapshots.length?<p>Open a swing and confirm its checkpoints to compare.</p>:!matching?<p>Check the club, shot, camera setup, view, handedness, analysis mode, practice targets and timing policy. Copy the selected setup only if the camera settings really match.</p>:comparison.length===0?<p>No comparable measurements. Annotate or track the same landmarks in both swings.</p>:<><p className="hint">Compare only consistently filmed clips. Differences are measurements, not proof of improvement.</p>{retest&&retest.compared>0&&<div className="notice"><strong>Matched-checkpoint retest</strong><p>{retest.improved} moved toward target · {retest.worse} moved away · {retest.unchanged} same flag, out of {retest.compared} comparable graded metrics. This is a target-band comparison, not overall swing improvement.</p></div>}<table><thead><tr><th>Measurement</th><th>Previous</th><th>Current</th></tr></thead><tbody>{comparison.map(r=><tr key={r.phase+r.id}><td>{r.phase} · {r.name}</td><td style={{color:colors[r.previousState]}}>{r.previous}</td><td style={{color:colors[r.currentState]}}>{r.current}</td></tr>)}</tbody></table></>}</div>}
   </section>
   </div>
   <div className="screen" id="pane-compare" tabIndex={-1} hidden={section!=='compare'}>
   <ComparePanel primaryFile={file} captureReady={clubCaptureReady} primaryAnnotationClock={annotationClock} primaryDrawingsAt={t=>[...(annotationLookup(drawings,t,fps,annotationClock,frameIndex)||[]),...guides]} primaryUrl={url} primaryName={file?.name||''} primaryMarks={marks} primaryDetails={detailMarks} primaryProfile={profile} primaryDuration={duration} primaryFps={fps} primaryIndex={frameIndex} primaryAspect={aspect} primaryPoseAt={poseAt} onApplyPersonalReference={applyPersonalReference} onOpen={()=>video.current?.pause()}/>
   </div>
   {section==='library'&&<div className="screen" id="pane-library" tabIndex={-1}>
    <VideoLibrary file={file} locked={busy||sessionBusy} open={clip=>{if(editorGeneration===generation.current)load(clip)}}/>
   </div>}
   <div className="screen" id="pane-archive" tabIndex={-1} hidden={section!=='archive'}>
   {section==='archive'&&sessionNotice&&<p className="notice" role="status">{sessionNotice}</p>}
   <ArchivePanel revision={archiveRevision} history={history} current={previousReview??currentReview} canRestore={!!file&&mediaReady&&!sessionBusy} canSave={!!file&&mediaReady&&!sessionBusy} onSaveSession={saveArchiveSession} onRestoreSession={async f=>{if(editorGeneration!==generation.current)throw Error("Video changed while retrieving archive record. Select the original clip again.");await restore(f);}} onReview={r=>{setExtraReview(r);setSelectedReview(r.id);}} onRemoveReview={removeLocalReview} onRefreshHistory={refreshArchiveHistory} workspace={{schema:1,focus,references:{schema:2,profiles:savedReferences}}} onRestoreWorkspace={restoreWorkspace}/>
   </div>
   <div className="screen" id="pane-files" tabIndex={-1} hidden={section!=='files'}>
<section className="panel"><h2>Sessions</h2><p>Import the matching video before restoring a session.</p>
   <label className="restore">Restore a saved session (import matching video first)<input type="file" accept=".json,application/json" disabled={!mediaReady||sessionBusy} onChange={e=>{restore(e.target.files?.[0]);e.target.value='';}}/></label>
    {section==='files'&&sessionNotice&&<p className="hint" role="status">{sessionNotice}</p>}
</section>
   {file&&<MovieExport file={file} index={frameIndex} ready={clubCaptureReady} aspect={aspect} fps={fps} clock={annotationClock} drawings={showDrawing?drawings:{}} guides={showGuides?guides:[]} poseAt={showSkeleton?poseAt:()=>({})} marks={confirmed} summary={showLiveFlags&&profile.enabled?timelineSummary:[]} pause={()=>video.current?.pause()}/>}
   </div>
   <div className="screen" id="pane-setup" tabIndex={-1} hidden={section!=='setup'}>
   <DiagnosticsPanel/>
  <BenchmarkSet/>
  <footer>Swing Coach v0.5.25 · Measurements use the camera view. True 3D rotation requires calibration.</footer>
   </div>
</main></div>
 </div>;
}

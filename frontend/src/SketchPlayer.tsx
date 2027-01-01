import {useEffect,useRef,useState,type RefObject,type PointerEvent} from 'react';
import {containRect,normalizedPoint} from './videoGeometry';
import {indexMatchesDuration,isVideoIndex,stepTarget,type VideoIndex} from './videoTime';
import {tools,atTime,degrees,limit,shift,type Mark,type Point,type Scope,type Kind} from './sketch';
import './sketch.css';

type Props={player:RefObject<HTMLVideoElement|null>;file:File;url:string;starts:number[];sync:()=>void;onError:()=>void};
type Drag={id:number;from:Point;original:Mark;handle:number;creating:boolean};
type Size={w:number;h:number};
type Tool=Kind|'select'|'pan';
const colors=['#ffdd34','#ff5159','#42e6fc','#59ff8d','#ffffff'];
const hint:Record<Tool,string>={
 select:'Drag a shape or its handles.',pan:'Drag to move the zoomed image.',
 line:'Drag between two points.',circle:'Drag from the center out.',
 horizontal:'Tap to mark a height.',vertical:'Tap to mark a position.',
 angle:'Tap three points. The second is the vertex.',arrow:'Drag toward the point of interest.',
 box:'Drag between opposite corners.',pen:'Drag to draw freely.',
 parallel:'Tap the two ends of a line, then a point on the second line.',text:'Tap to add a note.'
};

function Shape({mark,size,selected}:{mark:Mark;size:Size;selected:boolean}){
 const {w,h}=size;
 const points=mark.points.map(({x,y})=>({x:x*w,y:y*h}));
 const [a,b=a,c]=points;
 const line=(p:Point,q:Point)=><line x1={p.x} y1={p.y} x2={q.x} y2={q.y}/>;
 const label=(p:Point,value:string)=><text x={limit(p.x+6,2,Math.max(2,w-value.length*10))} y={limit(p.y-8,17,h-2)}
  fontSize="16" fontWeight="bold" paintOrder="stroke" stroke="#101820" strokeWidth="3" fill={mark.color}>{value}</text>;
 const body=()=>{
  switch(mark.kind){
   case 'horizontal':return line({x:0,y:a.y},{x:w,y:a.y});
   case 'vertical':return line({x:a.x,y:0},{x:a.x,y:h});
   case 'circle':return <circle cx={a.x} cy={a.y} r={Math.hypot(a.x-b.x,a.y-b.y)}/>;
   case 'box':return <rect x={Math.min(a.x,b.x)} y={Math.min(a.y,b.y)} width={Math.abs(b.x-a.x)} height={Math.abs(b.y-a.y)}/>;
   case 'arrow':{
    const t=Math.atan2(b.y-a.y,b.x-a.x);
    const wing=(r:number)=>line(b,{x:b.x-15*Math.cos(r),y:b.y-15*Math.sin(r)});
    return <>{line(a,b)}{wing(t-.5)}{wing(t+.5)}</>;
   }
   case 'parallel':return <>{line(a,b)}{c&&line(c,{x:c.x+b.x-a.x,y:c.y+b.y-a.y})}</>;
   case 'angle':return <>{line(a,b)}{c&&<>{line(b,c)}{label(b,degrees(points))}</>}</>;
   case 'text':return label(a,mark.text??'');
   case 'pen':return <polyline points={points.map(p=>p.x+','+p.y).join(' ')}/>;
   default:return line(a,b);
  }
 };
 return <g data-mark={mark.id} stroke={mark.color} strokeWidth={mark.width} fill="none" strokeLinecap="round" strokeLinejoin="round">
  <g className="hit" strokeWidth="18" opacity="0">{body()}</g>
  {body()}
  {selected&&mark.kind!=='pen'&&points.map((p,i)=><circle key={i} data-handle={i} cx={p.x} cy={p.y} r="7" stroke="#123" strokeWidth="2" fill="#fff"/>)}
 </g>;
}

export default function SketchPlayer({player,file,url,starts,sync,onError}:Props){
 const root=useRef<HTMLDivElement>(null),stage=useRef<HTMLDivElement>(null);
 const [open,setOpen]=useState(false),[hidden,setHidden]=useState(false);
 const [tool,setTool]=useState<Tool>('line'),[scope,setScope]=useState<Scope>('video');
 const [color,setColor]=useState(colors[0]),[width,setWidth]=useState(3);
 const [marks,setMarks]=useState<Mark[]>([]),[selected,select]=useState(0);
 const [draft,setDraft]=useState<Mark|null>(null);
 const drag=useRef<Drag|null>(null),nextId=useRef(1);
 const past=useRef<Mark[][]>([]),future=useRef<Mark[][]>([]);
 const [size,setSize]=useState({w:0,h:0,x:0,y:0});
 const [base,setBase]=useState({w:0,h:0});
 const [time,setTime]=useState(0),[duration,setDuration]=useState(0),[playing,setPlaying]=useState(false);
 const [rate,setRate]=useState(1),[zoom,setZoom]=useState(1);
 const pan=useRef<Point|null>(null);
 const [index,setIndex]=useState<VideoIndex|null>(null),[timing,setTiming]=useState('Checking frame times…');
 const [requested,request]=useState(false);
 const active=marks.find(m=>m.id===selected&&atTime(m,time,index));
 const currentScope=scope==='swing'&&starts.length<2?'video':scope;

 useEffect(()=>{
  const leave=()=>{if(!document.fullscreenElement){setZoom(1);setTool(t=>t==='pan'?'line':t)}};
  document.addEventListener('fullscreenchange',leave);
  return ()=>document.removeEventListener('fullscreenchange',leave);
 },[]);
 useEffect(()=>{
  const video=player.current!;
  const resize=()=>{
   const rect=containRect({w:video.clientWidth,h:video.clientHeight},{w:video.videoWidth,h:video.videoHeight});
   setSize(rect);
   if(zoom===1)setBase({w:rect.w,h:rect.h});
  };
  const observer=new ResizeObserver(resize);
  observer.observe(video);
  video.addEventListener('loadedmetadata',resize);
  resize();
  return ()=>{observer.disconnect();video.removeEventListener('loadedmetadata',resize)};
 },[player,zoom]);
 useEffect(()=>{
  if(!requested||!duration)return;
  const controller=new AbortController();
  const form=new FormData();form.append('file',file);
  fetch('/api/video-index',{method:'POST',body:form,signal:controller.signal}).then(async r=>{
   const data=r.ok?await r.json():null;
   if(!isVideoIndex(data)||!indexMatchesDuration(data,duration))throw Error();
   setIndex(data);setTiming('Indexed frames');
  }).catch(()=>{if(!controller.signal.aborted)setTiming('Approximate steps · 1/30 s')});
  return ()=>controller.abort();
 },[file,requested,duration]);
 useEffect(()=>{
  const v=player.current!;
  if(!playing||!marks.some(m=>m.scope!=='video')||!v.requestVideoFrameCallback)return;
  let id:number;
  const tick:VideoFrameRequestCallback=(_,frame)=>{setTime(frame.mediaTime);id=v.requestVideoFrameCallback(tick)};
  id=v.requestVideoFrameCallback(tick);
  return ()=>v.cancelVideoFrameCallback(id);
 },[player,marks,playing]);
 function reset(){drag.current=null;pan.current=null;setDraft(null);select(0)}
 function commit(items:Mark[]){
  past.current=[...past.current.slice(-99),marks];future.current=[];setMarks(items);
 }
 function undo(redo=false){
  reset();
  const before=(redo?future:past).current.pop();
  if(before){(redo?past:future).current.push(marks);setMarks(before)}
 }
 function remove(){if(active){commit(marks.filter(m=>m!==active));reset()}}
 function style(change:Partial<Mark>){
  if(active)commit(marks.map(m=>m===active?{...m,...change}:m));
 }
 function seek(t:number){const v=player.current!;v.pause();reset();v.currentTime=t;setTime(t)}
 function step(d:-1|1){seek(stepTarget(player.current!.currentTime,d,30,duration,index))}
 function toggle(){
  reset();setHidden(false);setZoom(1);setTool('line');
  if(!open){player.current!.pause();request(true)}
  else if(document.fullscreenElement===root.current)void document.exitFullscreen();
  setOpen(!open);
 }
 function position(e:PointerEvent<SVGSVGElement>,clamp=false){
  const r=e.currentTarget.getBoundingClientRect();
  return normalizedPoint(e.clientX,e.clientY,{x:r.left,y:r.top,w:r.width,h:r.height},clamp);
 }
 function down(e:PointerEvent<SVGSVGElement>){
  if(!open||!e.isPrimary||e.button!==0||drag.current)return;
  const from=position(e);if(!from)return;
  e.preventDefault();player.current!.pause();root.current?.focus({preventScroll:true});
  e.currentTarget.setPointerCapture(e.pointerId);
  if(playing)return;
  if(tool==='pan'){
   pan.current={x:e.clientX+stage.current!.scrollLeft,y:e.clientY+stage.current!.scrollTop};return;
  }
  if(tool==='select'){
   const target=e.target as SVGElement;
   const id=Number(target.closest('[data-mark]')?.getAttribute('data-mark'));
   const original=marks.find(m=>m.id===id);
   select(id);
   if(original)drag.current={id,from,original,handle:Number(target.dataset.handle??-1),creating:false};
   return;
  }
  if(marks.length>=200)return;
  select(0);
  const t=player.current!.currentTime;
  const mark:Mark={kind:tool,id:nextId.current++,points:[from],color,width,scope:currentScope,time:t,
   start:starts.slice(1).filter(s=>s<=t).at(-1)??0,end:starts.slice(1).find(s=>s>t)??Infinity};
  if(tool==='angle'||tool==='parallel'){
   const updated=draft?{...draft,points:[...draft.points,from]}:mark;
   if(updated.points.length===3){commit([...marks,updated]);reset()}else setDraft(updated);
   return;
  }
  if(tool==='text'){
   const text=window.prompt('Swing note')?.trim().slice(0,60);
   if(text)commit([...marks,{...mark,text}]);
   return;
  }
  drag.current={from,id:mark.id,original:mark,creating:true,handle:-1};
  setDraft(mark);
 }
 function move(e:PointerEvent<SVGSVGElement>){
  if(!e.isPrimary)return;
  if(pan.current){stage.current!.scrollTo(pan.current.x-e.clientX,pan.current.y-e.clientY);return}
  const d=drag.current,p=position(e,true);if(!d||!p)return;
  const {original,handle,from}=d;
  let points:Point[];
  if(!d.creating)points=handle<0?shift(original.points,from,p):original.points.map((q,i)=>i===handle?p:q);
  else if(original.kind==='pen')points=[...(draft??original).points.slice(0,3999),p];
  else if(original.kind==='vertical'||original.kind==='horizontal')points=[p];
  else points=[from,p];
  setDraft({...original,points});
 }
 function up(e:PointerEvent<SVGSVGElement>){
  if(!e.isPrimary)return;
  pan.current=null;
  const d=drag.current;if(!d)return;
  if(draft){
   if(!d.creating)commit(marks.map(m=>m.id===d.id?draft:m));
   else if(draft.points.length>1||['vertical','horizontal'].includes(draft.kind))commit([...marks,draft]);
  }
  drag.current=null;setDraft(null);
 }
 const visible=marks.filter(m=>m.id!==draft?.id&&atTime(m,time,index));
 if(draft)visible.push(draft);
 useEffect(()=>{
  const viewport=stage.current!;
  viewport.scrollTo((viewport.scrollWidth-viewport.clientWidth)/2,(viewport.scrollHeight-viewport.clientHeight)/2);
 },[zoom]);
 const v=()=>player.current!;
 return <div className="sketch" ref={root} tabIndex={-1} onKeyDown={e=>{
  if(!open||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return;
  if(e.key==='Escape')reset();
  else if(e.key==='ArrowLeft')step(-1);
  else if(e.key==='ArrowRight')step(1);
  else if(e.key==='Delete')remove();
  else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z')undo(e.shiftKey);
  else return;
  e.preventDefault();
 }}>
  <div className="sketchStage" ref={stage} style={zoom===1?undefined:{height:base.h}}>
   <div style={{position:'relative',width:zoom===1?'100%':base.w*zoom,margin:'auto'}}>
    <video ref={player} controls={!open} playsInline preload="metadata" src={url} onError={onError}
     style={zoom===1?undefined:{maxHeight:'none'}}
     onLoadedMetadata={()=>setDuration(v().duration)} onRateChange={()=>setRate(v().playbackRate)}
     onTimeUpdate={()=>{sync();setTime(v().currentTime)}} onSeeked={()=>{sync();setTime(v().currentTime)}}
     onPlay={()=>{reset();setPlaying(true)}} onPause={()=>{setPlaying(false);setTime(v().currentTime)}}/>
    {!hidden&&size.w>0&&<svg aria-label="Swing drawing layer" className={open?'sketchLayer editing':'sketchLayer'}
     style={{left:size.x,top:size.y,width:size.w,height:size.h,pointerEvents:open?'auto':'none',cursor:tool==='pan'?'grab':tool==='select'?'default':'crosshair'}}
     onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={reset}>
     {visible.map(m=><Shape key={m.id} mark={m} size={size} selected={open&&selected===m.id}/>)}
     {draft&&draft.points.length<3&&draft.points.map((p,i)=><circle key={i} cx={p.x*size.w} cy={p.y*size.h} r="4" fill={draft.color}/>)}
    </svg>}
   </div>
  </div>
  <div className="sketchBar">
   <button className="primary" aria-expanded={open} onClick={toggle}>{open?'Done':'Draw'}</button>
   {marks.length>0&&<button onClick={()=>{reset();setHidden(!hidden)}}>{hidden?'Show drawings':'Hide drawings'}</button>}
   {open&&<>
    <button onClick={()=>playing?v().pause():void v().play()}>{playing?'Pause':'Play'}</button>
    <button disabled={!duration} aria-label="Previous frame" onClick={()=>step(-1)}>‹</button>
    <button disabled={!duration} aria-label="Next frame" onClick={()=>step(1)}>›</button>
    <select aria-label="Playback speed" value={rate} onChange={e=>v().playbackRate=Number(e.target.value)}>
     {[.1,.25,.5,1].map(r=><option key={r} value={r}>{r}×</option>)}
    </select>
    <select aria-label="Zoom" value={zoom} onChange={e=>{
     reset();const z=Number(e.target.value);setZoom(z);setTool(z===1?'line':'pan');
    }}>
     {[1,1.5,2,3].map(z=><option key={z} value={z}>{z*100}%</option>)}
    </select>
    {document.fullscreenEnabled&&<button onClick={()=>{setZoom(1);setTool('line');reset();if(document.fullscreenElement)void document.exitFullscreen();else void root.current?.requestFullscreen()}}>Full screen</button>}
   </>}
  </div>
  {open&&<div className="sketchTools">
   <div className="sketchBar">
    <input aria-label="Video position" type="range" min={0} max={duration} step="0.001" value={time} onChange={e=>seek(+e.target.value)}/>
    <small>{time.toFixed(3)} s · {timing}</small>
   </div>
   {!hidden&&<>
    <div className="sketchBar">
     <select aria-label="Drawing tool" value={tool} onChange={e=>{reset();setTool(e.target.value as Tool)}}>
      <option value="select">Select / move</option>
      {Object.entries(tools).map(([key,name])=><option key={key} value={key}>{name}</option>)}
      {zoom>1&&<option value="pan">Pan</option>}
     </select>
     <select aria-label="Drawing visibility" value={active?.scope??currentScope} onChange={e=>{
      const value=e.target.value as Scope;
      const t=v().currentTime;
      style({scope:value,time:t,start:starts.slice(1).filter(s=>s<=t).at(-1)??0,end:starts.slice(1).find(s=>s>t)??Infinity});
      setScope(value);setDraft(null);
     }}>
      <option value="video">Entire video</option>
      {starts.length>1&&<option value="swing">Current swing</option>}
      <option value="frame">Current frame</option>
     </select>
     <select aria-label="Stroke width" value={active?.width??width} onChange={e=>{
      const width=+e.target.value;setWidth(width);style({width});setDraft(null);
     }}>
      <option value={2}>Thin</option><option value={3}>Medium</option><option value={6}>Thick</option>
     </select>
     {colors.map((c,i)=><button key={c} className="swatch" aria-label={['Yellow','Red','Blue','Green','White'][i]}
      aria-pressed={(active?.color??color)===c} style={{background:c}} onClick={()=>{setColor(c);style({color:c});setDraft(null)}}/>)}
    </div>
    <div className="sketchBar">
     <button disabled={!past.current.length&&!draft} onClick={()=>draft?reset():undo()}>Undo</button>
     <button disabled={!future.current.length} onClick={()=>undo(true)}>Redo</button>
     <button disabled={!active} onClick={remove}>Delete</button>
     <button disabled={!marks.length} onClick={()=>{reset();commit([])}}>Clear all</button>
     <small>{marks.length>=200?'200 marks reached. Remove a mark to add more.':hint[tool]}</small>
    </div>
   </>}
   <small>Drawings clear when you switch videos or reload.</small>
  </div>}
 </div>;
}

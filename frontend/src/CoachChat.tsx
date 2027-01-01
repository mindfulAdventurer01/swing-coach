import {useEffect,useRef,useState} from 'react';
import type {Finding,Tile} from './findings';

type Turn={question:string;answer:string};
type Props={points:Finding[];tiles:Tile[];swing:number;pause:()=>void};

export default function CoachChat({points,tiles,swing,pause}:Props){
 const [history,setHistory]=useState<Turn[]>([]);
 const [draft,setDraft]=useState(''),[pending,setPending]=useState('');
 const [error,setError]=useState('');
 const active=useRef<AbortController|null>(null);
 const log=useRef<HTMLDivElement>(null);
 useEffect(()=>()=>{active.current?.abort()},[]);
 useEffect(()=>{
  if(log.current)log.current.scrollTop=log.current.scrollHeight;
 },[history,pending]);
 async function send(){
  const question=draft.trim();
  if(!question||active.current)return;
  pause();
  const controller=new AbortController();
  active.current=controller;
  setPending(question);setDraft('');setError('');
  const review=['Swing '+swing,...tiles.map(t=>[t.label,t.value,t.detail].join(' | ')),
   ...points.map(p=>[p.kind,p.label,p.text].filter(Boolean).join(' | '))].join('\n');
  try{
   const response=await fetch('/api/coach/chat',{method:'POST',signal:controller.signal,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({question,review,history:history.slice(-3)})});
   const data=await response.json();
   if(!response.ok||typeof data.answer!=='string'){
    setDraft(question);
    setError(typeof data.detail==='string'?data.detail:'The local coach couldn’t answer. Try again.');
   }else setHistory(prev=>[...prev,{question,answer:data.answer}]);
  }catch{
   if(!controller.signal.aborted){setDraft(question);setError('Couldn’t reach the local coach. Check the app and try again.')}
  }finally{
   active.current=null;
   if(!controller.signal.aborted)setPending('');
  }
 }
 return <details className="coachChat" onToggle={e=>{if(e.currentTarget.open)pause()}}>
  <summary>Ask Coach</summary>
  <small>Local AI · Swing {swing} measurements and notes only. Switching swings clears this chat.</small>
  <div role="log" aria-label="Coach conversation" ref={log}>
   {history.map((turn,i)=><div key={i}><p><strong>You</strong> {turn.question}</p><p><strong>Coach</strong> {turn.answer}</p></div>)}
   {pending&&<><p><strong>You</strong> {pending}</p><p>Thinking locally…</p></>}
  </div>
  {error&&<p role="alert">{error}</p>}
  <form onSubmit={e=>{e.preventDefault();void send()}}>
   <input aria-label="Ask about this swing" maxLength={800} value={draft} disabled={!!pending}
    placeholder="How can I improve my posture?" onChange={e=>setDraft(e.target.value)}/>
   <button disabled={!!pending||!draft.trim()}>Send</button>
  </form>
 </details>;
}

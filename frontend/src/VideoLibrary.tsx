import {useEffect,useRef,useState} from 'react';
import {tooLarge} from './analysisProgress';

const digests=new WeakMap<File,Promise<string>>();
export function videoDigest(file:File){
 const prior=digests.get(file);
 if(prior)return prior;
 const work=file.arrayBuffer().then(bytes=>crypto.subtle.digest('SHA-256',bytes))
  .then(hash=>Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join(''));
 digests.set(file,work);
 work.catch(()=>digests.delete(file));
 return work;
}

type Entry={digest:string;name:string;updated:number;engine:string|null;current:boolean;analysisBytes:number;videoBytes:number;mime:string|null};
type Inventory={items:Entry[];diskBytes:number;limit:number;engine:string};
const size=(n:number)=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KiB':(n/1048576).toFixed(1)+' MiB';

async function request(path:string,options?:RequestInit){
 const response=await fetch('/api/library'+path,{cache:'no-store',...options});
 if(!response.ok)throw Error((await response.json().catch(()=>null))?.detail||'Local library unavailable.');
 return response;
}

export default function VideoLibrary({file,open,locked}:{file:File|null;open:(clip:File)=>void;locked:boolean}){
 const [inventory,setInventory]=useState<Inventory|null>(null);
 const [active,setActive]=useState(true),[message,setMessage]=useState('Reading library…');
 const [selected,setSelected]=useState('');
 const alive=useRef(true);
 const refresh=async()=>{
  const data:Inventory=await (await request('')).json();
  setInventory(data);
  if(file&&!tooLarge(file.size))setSelected(await videoDigest(file));
 };
 const run=async(work:()=>Promise<string>)=>{
  setActive(true);setMessage('Working locally…');
  try{setMessage(await work())}catch(e){setMessage(String(e))}
  finally{setActive(false)}
 };
 useEffect(()=>{
  alive.current=true;
  void run(async()=>{await refresh();return ''});
  return ()=>{alive.current=false};
 },[file,locked]);
 const saved=inventory?.items.find(item=>item.digest===selected);
 const save=()=>run(async()=>{
  if(!file||!selected||await videoDigest(file)!==selected)throw Error('Select the video again.');
  const body=new FormData();body.append('file',file);
  await request('/'+selected+'/video',{method:'POST',body});
  await refresh();return 'Original saved on this computer.';
 });
 const reopen=(item:Entry)=>run(async()=>{
  const response=await request('/'+item.digest+'/video');
  const clip=new File([await response.blob()],item.name,{type:item.mime||''});
  if(await videoDigest(clip)!==item.digest)throw Error('Stored video failed its identity check.');
  if(alive.current)open(clip);
  return '';
 });
 const remove=(item:Entry,part:'video'|'analysis'|'both')=>{
  const label=part==='both'?'original and analysis':part==='video'?'original':part;
  if(!window.confirm('Delete the saved '+label+' for '+item.name+' from this library? This cannot be undone. Your outside files and practice archive will stay intact.'))return;
  void run(async()=>{
   await request('/'+item.digest+'/'+part,{method:'DELETE'});
   await refresh();return 'Deleted saved '+label+'.';
  });
 };
 const disabled=locked||active;
 return <section className="panel videoLibrary">
  <div className="panelTitle"><div><h2>Video library</h2><p>Analysis is saved automatically. Keep an original here to reopen it without finding the file again.</p></div>
   <button className="secondary" disabled={disabled} onClick={()=>void run(async()=>{await refresh();return ''})}>Refresh</button></div>
  {inventory&&<p className="notice">{size(inventory.diskBytes)} on disk · {size(inventory.items.reduce((a,i)=>a+i.analysisBytes+i.videoBytes,0))} of {size(inventory.limit)} used for clips and results · {inventory.engine}</p>}
  {file&&<div className="libraryRow">
   <div><strong>Current video · {file.name}</strong><p>{tooLarge(file.size)?'Trim to 150 MiB or less.':saved?.videoBytes?'Original already stored.':'Save a private local copy of this video.'}</p></div>
   {!saved?.videoBytes&&<button className="primary" disabled={disabled||!selected||tooLarge(file.size)} onClick={save}>Save original to library</button>}
  </div>}
  <p role="status">{message}</p>
  {inventory&&!inventory.items.length&&<p>No saved clips or analyses yet.</p>}
  {inventory?.items.map(item=><div className="libraryRow" key={item.digest}>
   <div><strong>{item.name}</strong><p>{new Date(item.updated*1000).toLocaleString()} · {item.digest.slice(0,10)}</p>
    <p>{item.analysisBytes?size(item.analysisBytes)+' analysis · '+item.engine+(item.current?'':' · Outdated, reanalyze to update'):'No analysis'} · {item.videoBytes?size(item.videoBytes)+' video':'Import matching file to reuse'}</p></div>
   {item.videoBytes>0&&<button className="primary" disabled={disabled} onClick={()=>void reopen(item)}>Open video</button>}
   <details><summary>Manage</summary>
    {item.analysisBytes>0&&<button className="secondary" disabled={disabled} onClick={()=>remove(item,'analysis')}>Delete analysis</button>}
    {item.videoBytes>0&&<button className="secondary" disabled={disabled} onClick={()=>remove(item,'video')}>Delete original</button>}
    {item.analysisBytes>0&&item.videoBytes>0&&<button className="secondary" disabled={disabled} onClick={()=>remove(item,'both')}>Delete both</button>}
   </details>
  </div>)}
  <p className="hint">Opening a video replaces the current workspace. Save edits and confirmed checkpoints separately in Practice archive. Archive backups exclude this library.</p>
 </section>;
}

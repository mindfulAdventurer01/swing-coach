export type AnalysisProgress={id:string;state:'receiving'|'running'|'complete'|'cancelled'|'failed';cancel_requested:boolean;uploaded_bytes:number;decoded_frames:number;sampled_frames:number;clip_seconds:number};
export function validAnalysisProgress(value:unknown,id:string):value is AnalysisProgress{
 if(!value||typeof value!=='object')return false;
 const p=value as AnalysisProgress;
 return p.id===id&&['receiving','running','complete','cancelled','failed'].includes(p.state)&&typeof p.cancel_requested==='boolean'&&[p.uploaded_bytes,p.decoded_frames,p.sampled_frames,p.clip_seconds].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0)&&p.sampled_frames<=p.decoded_frames;
}
export function describeProgress(p:AnalysisProgress|null,cancelPending:boolean){
 if(cancelPending)return p?.cancel_requested?'Cancellation acknowledged. Waiting for worker to stop…':'Cancellation requested; awaiting server acknowledgement…';
 if(!p)return 'Waiting for local server to receive the clip…';
 if(p.state==='receiving')return 'Staging clip · '+(p.uploaded_bytes/1048576).toFixed(1)+' MB';
 if(p.state==='running')return p.decoded_frames+' decoded · '+p.sampled_frames+' sampled · '+p.clip_seconds.toFixed(2)+' s of clip examined';
 return 'Analysis '+p.state+'.';
}

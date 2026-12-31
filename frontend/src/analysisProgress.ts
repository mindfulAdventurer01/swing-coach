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

export const trackingPreference='swing-coach-track-import-v1';
export const tooLarge=(size:number)=>size>150*1024*1024;

export function setupHint(status:{pose_ready:boolean;model_present:boolean;missing_pose_packages?:string[]} | null){
 if(!status)return 'Cannot reach the local server. Check the server and retry.';
 if(status.pose_ready)return '';
 const missing=status.missing_pose_packages??[];
 const parts=[];
 if(!status.model_present)parts.push('Missing pose_landmarker_full.task. Install the pose model in the configured models folder.');
 if(missing.length)parts.push('Missing Python packages — '+missing.join(', ')+'. Install requirements.txt or rebuild the Docker image.');
 return (parts.join(' ')||'Pose setup incomplete. Check local setup for details.')+' You can place landmarks manually.';
}

export function measurementHint(id:string,missing:string[],hasAddress:boolean,faceOn:boolean,atAddress:boolean){
 if(id==='hip'||id==='shoulder')return 'A single uncalibrated camera cannot verify true axial rotation.';
 if(id==='stance'&&(!faceOn||!atAddress))return 'Use a face-on recording and pause at the marked Address frame.';
 const needsBase=['head','hipdrift','torso','stance'].includes(id);
 const tips=[];
 if(needsBase&&!hasAddress)tips.push('Mark Address (P1) to set the baseline.');
 const required=missing.filter(label=>hasAddress||!label.startsWith('Address '));
 if(required.length)tips.push('Missing or unreliable landmarks — '+required.join(', ')+'.');
 if(required.some(label=>/grip|clubhead/.test(label)))tips.push('Pause in Hybrid mode and place Grip and Clubhead on the club.');
 else if(required.length)tips.push('Choose a clearer frame or correct these points in Hybrid or Manual mode.');
 if(!tips.length)tips.push(needsBase?'Check shoulder and hip spacing at Address and on this frame.':'Check for overlapping or very closely spaced points on this frame.');
 return tips.join(' ');
}

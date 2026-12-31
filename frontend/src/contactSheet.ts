import type {Pose} from './coaching';
import type {Drawing} from './annotations';
import type {AnnotationClock,VideoIndex} from './videoTime';
import {validateColorCapture,canAnnotateCapture,paintPose,paintDrawings} from './comparison';
import type {CheckpointRow,ColorCapture} from './comparison';
import {containRect} from './videoGeometry';
export type SheetClip={file:File;duration:number;aspect:number;index:VideoIndex|null;clock:AnnotationClock;poseAt:(t:number)=>Pose;drawingsAt:(t:number)=>Drawing[]};
async function capture(clip:SheetClip,times:number[],signal:AbortSignal){
 const data=new FormData();data.append('file',clip.file);data.append('timestamps',JSON.stringify(times));
 const r=await fetch('/api/checkpoint-capture',{method:'POST',body:data,signal});
 if(!r.ok){const e=await r.json().catch(()=>({}));throw Error(typeof e.detail==='string'?e.detail:'Local checkpoint capture failed.');}
 return validateColorCapture(await r.json(),times,clip.duration,clip.aspect,clip.index);
}
export async function buildCheckpointSheet(plan:CheckpointRow[],primary:SheetClip,ref:SheetClip|null,signal:AbortSignal,progress:(s:string)=>void):Promise<Blob>{
 if(!plan.length)throw Error('Mark at least one checkpoint first.');
 progress('Decoding your checkpoint frames…');
 const a=await capture(primary,plan.map(p=>p.primary),signal);signal.throwIfAborted();
 let b:ColorCapture|null=null;
 if(ref){progress('Decoding reference checkpoint frames…');b=await capture(ref,plan.map(p=>p.reference!),signal);}
 signal.throwIfAborted();progress('Rendering labeled contact sheet…');
 const width=520*(ref?2:1),rowHeight=340,canvas=document.createElement('canvas');canvas.width=width;canvas.height=76+plan.length*rowHeight;
 const c=canvas.getContext('2d');if(!c)throw Error('Image canvas unavailable.');
 c.fillStyle='#12251b';c.fillRect(0,0,width,canvas.height);
 c.font='bold 23px sans-serif';c.fillStyle='#fff';c.fillText('Swing Coach · confirmed checkpoints',16,30);
 c.font='13px sans-serif';c.fillStyle='#d4e8da';c.fillText('Decoded image times · screen-space geometry, not calibrated 3D',16,52,width-32);
 function panel(cap:ColorCapture,clip:SheetClip,i:number,x:number,y:number,label:string){
  const m=cap.matches[i],f=cap.frames.find(f=>f.index===m.index)!;
  c!.fillStyle='#fff';c!.font='bold 14px sans-serif';c!.fillText(label+' · '+clip.file.name,x+12,y+42,496);
  const raw=atob(f.rgb),rgba=new Uint8ClampedArray(raw.length/3*4);
  for(let k=0,j=0;k<raw.length;k+=3,j+=4){rgba[j]=raw.charCodeAt(k);rgba[j+1]=raw.charCodeAt(k+1);rgba[j+2]=raw.charCodeAt(k+2);rgba[j+3]=255;}
  const temp=document.createElement('canvas');temp.width=cap.width;temp.height=cap.height;temp.getContext('2d')!.putImageData(new ImageData(rgba,cap.width,cap.height),0,0);
  const r=containRect({w:496,h:242},{w:cap.width,h:cap.height});r.x+=x+12;r.y+=y+52;
  c!.drawImage(temp,r.x,r.y,r.w,r.h);
  const eligible=canAnnotateCapture(m,clip.clock);
  if(eligible){c!.save();c!.beginPath();c!.rect(r.x,r.y,r.w,r.h);c!.clip();paintPose(c!,clip.poseAt(m.t),r);paintDrawings(c!,clip.drawingsAt(m.t),r);c!.restore();}
  c!.font='13px sans-serif';c!.fillStyle=m.exact?'#b5f5c1':'#ffd38a';c!.fillText('Marked '+m.requested.toFixed(3)+' s · decoded '+m.t.toFixed(3)+' s · '+(m.exact?'exact':'approximate'),x+12,y+312,496);
  c!.fillStyle='#d4e8da';c!.fillText(eligible?'Eligible saved landmarks and drawings, if available':'Annotations withheld: '+(m.exact?'nominal annotation clock':'approximate frame match'),x+12,y+330,496);
 }
 plan.forEach((p,i)=>{const y=76+i*rowHeight;c.fillStyle=i%2?'#1c3527':'#163022';c.fillRect(0,y,width,rowHeight);c.fillStyle='#fff';c.font='bold 16px sans-serif';c.fillText(p.position+' · '+p.label,12,y+22,width-24);panel(a,primary,i,0,y,'Your swing');if(ref&&b)panel(b,ref,i,520,y,'Reference');});
 signal.throwIfAborted();
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG render failed.')),'image/png'));
 signal.throwIfAborted();return blob;
}

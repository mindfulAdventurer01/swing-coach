export const RECORD_SECONDS=40,RECORD_BYTES=120*1024*1024;
export type CaptureQuality='720p30'|'1080p30'|'1080p60';
export const recordingMimes=['video/mp4;codecs=avc1.42E01E','video/webm;codecs=vp8','video/webm;codecs=vp9','video/mp4','video/webm'] as const;
export function preferredVideoMime(supported:(mime:string)=>boolean):string|null{
 return recordingMimes.find(mime=>supported(mime))??null;
}
export function cameraConstraints(quality:CaptureQuality,device:string):MediaStreamConstraints{
 const [width,height,rate]=quality==='720p30'?[1280,720,30]:quality==='1080p60'?[1920,1080,60]:[1920,1080,30];
 return {audio:false,video:{width:{ideal:width,max:1920},height:{ideal:height,max:1920},frameRate:{ideal:rate,max:60},...(device?{deviceId:{exact:device}}:{facingMode:{ideal:'environment'}})}};
}
export function recordingName(mime:string,now=new Date()){
 return 'swing-'+now.toISOString().replace(/[:.]/g,'-')+(mime.startsWith('video/mp4')?'.mp4':'.webm');
}
/** Compressed bytes only; never emit a truncated clip after a size failure. */
export class RecordingBuffer{
 private chunks:Blob[]=[];bytes=0;failed=false;
 constructor(private limit=RECORD_BYTES){}
 add(chunk:Blob){
  if(this.failed)return false;
  if(this.bytes+chunk.size>this.limit){this.discard();return false;}
  if(chunk.size){this.chunks.push(chunk);this.bytes+=chunk.size;}
  return true;
 }
 discard(){this.failed=true;this.chunks=[];this.bytes=0;}
 finish(mime:string){if(this.failed||!this.bytes)return null;const result=new Blob(this.chunks,{type:mime});this.chunks=[];this.bytes=0;return result;}
}
export function canReviewOriginal(duration:number,width:number,height:number,seekableEnd:number){
 return Number.isFinite(duration)&&duration>0&&duration<=45&&width>0&&height>0&&Number.isFinite(seekableEnd)&&seekableEnd>=duration-.06;
}
export async function finalizeCameraFile(file:File,signal:AbortSignal){
 const body=new FormData();body.append('file',file);
 const response=await fetch('/api/recording-finalize',{method:'POST',body,signal});
 if(!response.ok){
  let detail='Recording finalization failed. Save the original file.';
  try{const error=await response.json();if(typeof error.detail==='string')detail=error.detail;}catch{}
  throw Error(detail);
 }
 const type=response.headers.get('Content-Type')?.split(';')[0],duration=Number(response.headers.get('X-Swing-Duration'));
 if((type!=='video/webm'&&type!=='video/mp4')||!Number.isFinite(duration)||duration<=0||duration>45)throw Error('Finalized file lacks valid media metadata.');
 const blob=await response.blob();
 if(!blob.size||blob.size>150*1024*1024)throw Error('Invalid finalized recording size.');
 return new File([blob],recordingName(type),{type});
}

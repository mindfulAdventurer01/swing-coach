import {trackClubPair} from './clubTrack';
import type {Gray,Pair} from './clubTrack';
import type {Frame,Point} from './coaching';
function waitEvent(video:HTMLVideoElement,name:string,timeout=6000):Promise<void>{
 return new Promise((resolve,reject)=>{
  const cleanup=()=>{clearTimeout(timer);video.removeEventListener(name,ok);video.removeEventListener('error',bad)};
  const ok=()=>{cleanup();resolve()};const bad=()=>{cleanup();reject(Error('Could not decode the selected video frame.'))};
  const timer=window.setTimeout(()=>{cleanup();reject(Error('Timed out while decoding the selected video frame.'))},timeout);
  video.addEventListener(name,ok,{once:true});video.addEventListener('error',bad,{once:true});
 });
}
export async function trackAroundSeed(url:string,t:number,fps:number,grip:Point,clubhead:Point,range:number,signal:AbortSignal,onProgress:(n:number)=>void):Promise<{frames:Frame[];warning:string}>{
 if(![grip.x,grip.y,clubhead.x,clubhead.y,t,fps,range].every(Number.isFinite)||fps<=0||range<=0)throw Error('Invalid seed or frame rate.');
 const v=document.createElement('video');v.muted=true;v.preload='auto';v.playsInline=true;
 const ready=waitEvent(v,'loadeddata');v.src=url;v.load();
 const check=()=>{if(signal.aborted)throw Error('Club tracking cancelled.')};
 try{
  await ready;check();
  if(!Number.isFinite(v.duration)||v.duration<=0||t<0||t>v.duration||!v.videoWidth||!v.videoHeight)throw Error('Invalid video duration or dimensions.');
  const canvas=document.createElement('canvas'),scale=Math.min(1,640/Math.max(v.videoWidth,v.videoHeight));
  const w=canvas.width=Math.max(1,Math.round(v.videoWidth*scale)),h=canvas.height=Math.max(1,Math.round(v.videoHeight*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('Could not create a frame reader.');
  const frame=async(target:number):Promise<Gray>=>{
   check();const next=Math.max(0,Math.min(v.duration-.001,target));
   if(Math.abs(v.currentTime-next)>.001||v.readyState<2){const seeking=waitEvent(v,'seeked');v.currentTime=next;await seeking}
   check();ctx.drawImage(v,0,0,w,h);const rgba=ctx.getImageData(0,0,w,h).data;
   const pixels=new Uint8Array(w*h);
   for(let i=0,j=0;i<rgba.length;i+=4,j++)pixels[j]=(77*rgba[i]+150*rgba[i+1]+29*rgba[i+2])>>8;
   return {width:w,height:h,pixels};
  };
  const initial=await frame(t);
  const seed:Pair={grip:{x:grip.x*w,y:grip.y*h},clubhead:{x:clubhead.x*w,y:clubhead.y*h}};
  const samples:Frame[]=[];
  const step=1/Math.min(60,fps),count=Math.min(24,Math.floor(range/step));
  const stops:string[]=[];let done=0;
  for(const direction of [-1,1]){
   let prev=initial,pair=seed;
   for(let i=1;i<=count;i++){
    const when=t+direction*step*i;
    if(when<0||when>=v.duration)break;
    const next=await frame(when);
    const matched=trackClubPair(prev,next,pair,18);
    done++;onProgress(done);check();
    if(!matched){stops.push(direction<0?'backward':'forward');break;}
    pair=matched.pair;prev=next;
    samples.push({t:when,pose:{grip:{x:pair.grip.x/w,y:pair.grip.y/h,confidence:matched.score},clubhead:{x:pair.clubhead.x/w,y:pair.clubhead.y/h,confidence:matched.score}}});
   }
  }
  samples.sort((a,b)=>a.t-b.t);
  return {frames:samples,warning:stops.length?'Stopped '+stops.join(' and ')+' where the manually seeded patches became ambiguous, occluded, low-texture or moved too far. Review every retained sample.':'Short-range image patch tracking finished. Review each endpoint; this is not automatic club detection.'};
 }finally{v.removeAttribute('src');v.load();}
}

import {matchIndexedTime} from './poseEvidence.js';
import {seekForFrame,type VideoIndex} from './videoTime.js';

export function replayWindow(start:number,end:number,duration:number,index:VideoIndex|null){
 if(![start,end,duration].every(Number.isFinite)||start<0||end<=start||end>duration)return null;
 if(!index)return {start,end};
 const a=matchIndexedTime(index,start),b=matchIndexedTime(index,end);
 if(a===null||b===null||a>=b)return null;
 return {start:seekForFrame(index,a),end:Math.min(duration,seekForFrame(index,b))};
}

/** A temporary playback override. Restore the viewer on interruption or completion. */
export function replay(v:HTMLVideoElement,window:{start:number;end:number},done:(error?:string)=>void){
 const rate=v.playbackRate,loop=v.loop;
 let stopped=false,id=0;
 function stop(error?:string){
  if(stopped)return;
  stopped=true;cancelAnimationFrame(id);
  v.removeEventListener('pause',paused);v.removeEventListener('ended',finish);
  v.removeEventListener('error',failed);
  v.pause();v.loop=loop;v.playbackRate=rate;done(error);
 }
 function finish(){if(stopped)return;stop();v.currentTime=window.end;}
 function paused(){if(v.paused){if(v.ended)finish();else stop();}}
 function failed(){stop('Replay unavailable. Use the frame buttons to inspect the two positions.');}
 function tick(){
  if(stopped)return;
  if(!v.seeking&&v.currentTime>=window.end){finish();return;}
  id=requestAnimationFrame(tick);
 }
 try{
  v.pause();v.loop=false;v.playbackRate=.25;v.currentTime=window.start;
  v.addEventListener('pause',paused);v.addEventListener('ended',finish);v.addEventListener('error',failed);
  void v.play().catch(failed);id=requestAnimationFrame(tick);
 }catch{failed();}
 return ()=>stop();
}

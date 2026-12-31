/** Local-video presentation time and annotation identity. Seconds in the movie timeline. */
export type AnnotationClock='presentation'|'nominal';
export type VideoIndex={timestamps:number[];duration:number;nominal_fps:number;variable_rate:boolean;width:number;height:number;rotation:number|null;sample_aspect_ratio:string;source:'ffprobe-decoded';start_offset:number};
export function isVideoIndex(v:unknown):v is VideoIndex{
 if(!v||typeof v!=='object')return false;
 const x=v as VideoIndex;
 return x.source==='ffprobe-decoded'&&Number.isFinite(x.duration)&&x.duration>0&&x.duration<=45.001&&
 Number.isFinite(x.nominal_fps)&&x.nominal_fps>=0&&typeof x.variable_rate==='boolean'&&
 Number.isInteger(x.width)&&x.width>0&&Number.isInteger(x.height)&&x.height>0&&
 (x.rotation===null||Number.isFinite(x.rotation))&&typeof x.sample_aspect_ratio==='string'&&
 Array.isArray(x.timestamps)&&x.timestamps.length>0&&x.timestamps.length<=18000&&
 x.timestamps.every((t,i)=>Number.isFinite(t)&&t>=0&&t<=x.duration+.001&&(i===0||t>x.timestamps[i-1]))&&
 Number.isFinite(x.start_offset)&&Math.abs(x.start_offset-x.timestamps[0])<1e-6;
}
export function indexMatchesDuration(index:VideoIndex,duration:number){
 return Number.isFinite(duration)&&Math.abs(duration-index.duration)<=.06;
}
/** Floor/interval lookup, never nearest future frame. */
export function frameAt(times:readonly number[],t:number):number{
 if(!times.length||!Number.isFinite(t))return -1;
 let lo=0,hi=times.length;
 while(lo<hi){const mid=(lo+hi)>>>1;if(times[mid]<=t+.000001)lo=mid+1;else hi=mid;}
 return Math.max(0,lo-1);
}
/** Seek inside the target frame's display interval, not a possibly rounded boundary. */
export function seekForFrame(index:VideoIndex,i:number):number{
 const at=Math.max(0,Math.min(index.timestamps.length-1,Math.trunc(i)));
 const a=index.timestamps[at];
 const next=index.timestamps[at+1]??index.duration;
 return a+Math.max(0,Math.min(.01,(next-a)/2));
}
export function stepTarget(t:number,dir:-1|1,fps:number,duration:number,index?:VideoIndex|null){
 if(index){const i=frameAt(index.timestamps,t);return seekForFrame(index,Math.max(0,Math.min(index.timestamps.length-1,i+dir)));}
 return Math.max(0,Math.min(duration,t+dir/Math.max(1,fps)));
}
export function annotationKey(t:number,fps:number,clock:AnnotationClock){
 return clock==='presentation'?'t:'+Math.round(t*1e6):String(Math.round(t*fps));
}
export function annotationTime(key:string,fps:number,clock:AnnotationClock){
 if(clock==='presentation')return /^t:\d+$/.test(key)?Number(key.slice(2))/1e6:NaN;
 return /^\d+$/.test(key)?Number(key)/fps:NaN;
}
export function annotationLookup<T>(items:Record<string,T>,t:number,fps:number,clock:AnnotationClock,index?:VideoIndex|null):T|undefined{
 const direct=items[annotationKey(t,fps,clock)];
 if(direct!==undefined||clock==='nominal'||!index)return direct;
 if(t<index.timestamps[0]-.000001)return undefined;
 const i=frameAt(index.timestamps,t);
 return i<0?undefined:items[annotationKey(index.timestamps[i],fps,clock)];
}
export function approximateDisplayTime(t:number,index:VideoIndex|null,fps:number,clock:AnnotationClock){
 if(!Number.isFinite(t))return 0;
 if(clock==='presentation'&&index){const i=frameAt(index.timestamps,t);return i<0?t:index.timestamps[i];}
 return clock==='nominal'?Math.round(t*fps)/fps:t;
}

/** Coded-frame observations are unsafe when display transforms are known to differ. */
export function poseGeometryCompatible(index:VideoIndex|null,aspect:number){
 return !index||(index.rotation===0&&Number.isFinite(aspect)&&Math.abs(index.width/index.height-aspect)<.02&&['1:1','unknown','N/A','0:1'].includes(index.sample_aspect_ratio));
}

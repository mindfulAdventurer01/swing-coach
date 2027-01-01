import {frameAt,type VideoIndex} from './videoTime.js';

export const tools={
 line:'Line',circle:'Circle',vertical:'Vertical',horizontal:'Horizontal',angle:'Angle',
 arrow:'Arrow',box:'Box',pen:'Pen',parallel:'Parallel lines',text:'Text'
};
export type Kind=keyof typeof tools;
export type Point={x:number;y:number};
export type Scope='video'|'swing'|'frame';
export type Mark={
 id:number;kind:Kind;points:Point[];color:string;width:number;text?:string;
 scope:Scope;time:number;start:number;end:number
};
export const limit=(n:number,min=0,max=1)=>Math.min(max,Math.max(min,n));
export function atTime(mark:Mark,time:number,index:VideoIndex|null){
 if(mark.scope==='video')return true;
 if(mark.scope==='swing')return time>=mark.start&&time<mark.end;
 // Keep the captured time, so a pending index can refine frame membership later.
 const frame=(t:number)=>index?frameAt(index.timestamps,t):Math.floor(t*30);
 return frame(mark.time)===frame(time);
}
export function shift(points:Point[],from:Point,to:Point){
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 const dx=limit(to.x-from.x,-Math.min(...xs),1-Math.max(...xs));
 const dy=limit(to.y-from.y,-Math.min(...ys),1-Math.max(...ys));
 return points.map(p=>({x:p.x+dx,y:p.y+dy}));
}
export function degrees([a,b,c]:Point[]){
 const u=a.x-b.x,v=a.y-b.y,x=c.x-b.x,y=c.y-b.y;
 if(Math.hypot(u,v)<1||Math.hypot(x,y)<1)return '—';
 return (Math.atan2(Math.abs(u*y-v*x),u*x+v*y)*180/Math.PI).toFixed(1)+'°';
}

/** Display geometry: normalized coordinates are relative to visible upright video pixels. */
export type Dimensions={w:number;h:number};
export type Rect={x:number;y:number;w:number;h:number};
export function containRect(view:Dimensions,video:Dimensions):Rect{
 if(![view.w,view.h,video.w,video.h].every(n=>Number.isFinite(n)&&n>0))return {x:0,y:0,w:0,h:0};
 const scale=Math.min(view.w/video.w,view.h/video.h),w=video.w*scale,h=video.h*scale;
 return {x:(view.w-w)/2,y:(view.h-h)/2,w,h};
}
export function normalizedPoint(x:number,y:number,rect:Rect,clamp=false){
 if(![x,y,rect.x,rect.y,rect.w,rect.h].every(Number.isFinite)||rect.w<=0||rect.h<=0)return null;
 const u=(x-rect.x)/rect.w,v=(y-rect.y)/rect.h;
 if(!clamp&&(u<0||u>1||v<0||v>1))return null;
 return {x:Math.max(0,Math.min(1,u)),y:Math.max(0,Math.min(1,v))};
}
export function toDisplay(p:{x:number;y:number},rect:Rect){return {x:rect.x+p.x*rect.w,y:rect.y+p.y*rect.h};}

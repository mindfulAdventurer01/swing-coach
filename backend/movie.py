"""Burn validated normalized vectors into a silent, timestamp-checked MP4."""
import math
import shutil
import subprocess
from .video_index import inspect_video
from .club_capture import match_timestamp, verify_capture_times

def require(ok):
    if not ok:
        raise ValueError("Invalid overlay data or incompatible video timeline. Rebuild the frame index.")

def number(x):
    return type(x) in (float,int) and abs(x)<=100000 and math.isfinite(x)

def clock(n):
    return f"{n//360000}:{n//6000%60:02}:{n//100%60:02}.{n%100:02}"

def subtitles(plan,index):
    require(isinstance(plan,dict) and plan.get("schema")==1 and plan.get("clock")=="presentation")
    w,h=index["width"],index["height"]
    require(index["rotation"]==0 and index["sample_aspect_ratio"] in ("1:1","unknown","N/A","0:1"))
    require(plan.get("width")==w and plan.get("height")==h and 32<=min(w,h) and max(w,h)<=4096)
    times=index["timestamps"]
    require(times[0]==0 and len(times)>=2 and len(times)<=3600 and all(b-a>=.001 for a,b in zip(times,times[1:])))
    expected=plan.get("times")
    require(isinstance(expected,list) and len(expected)==len(times) and all(number(t) and match_timestamp(times,t)==i for i,t in enumerate(expected)))
    scale=min(1,1280/max(w,h))
    w,h=2*round(w*scale/2),2*round(h*scale/2)
    require(min(w,h)>=32)
    stroke=max(2,round(min(w,h)/230))
    lines=[f"""[Script Info]
ScriptType: v4.00+
PlayResX: {w}
PlayResY: {h}
ScaledBorderAndShadow: yes
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,{max(12,round(min(w,h)/23))},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1,0,7,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"""]
    # ASS uses centiseconds. Expand the media clock 100x during rendering.
    ticks=[round(t*10000) for t in times]
    def event(start,end,text):
        lines.append(f"Dialogue: 0,{clock(start)},{clock(end)},Default,,0,0,0,,{text}")
    segments=0
    def draw(items,start,end):
        nonlocal segments
        require(isinstance(items,list) and len(items)<=128)
        for item in items:
            require(isinstance(item,list) and len(item) in (3,5,7))
            kind,*v=item
            require(all(number(n) and 0<=n<=1 for n in v))
            pts=[(round(x*w),round(y*h)) for x,y in zip(v[::2],v[1::2])]
            x,y=pts[0]
            if kind=="circle":
                require(len(pts)==2)
                radius=math.dist(*pts)
                pts=[(round(x+radius*math.cos(i*math.pi/32)),round(y+radius*math.sin(i*math.pi/32))) for i in range(65)]
            elif kind=="dot":
                require(len(pts)==1)
                pts=[(x-stroke,y),(x+stroke,y)]
            else:
                require(kind in ("line","bone") and len(pts)>=2)
            segments+=len(pts)-1
            require(segments<=60000)
            color="F9E867" if kind in ("dot","bone") else "15CCFA"
            # libass closes filled paths. Use individual narrow quadrilaterals.
            paths=[]
            for (x,y),(u,v) in zip(pts,pts[1:]):
                length=math.hypot(u-x,v-y)
                if not length: continue
                dx=round((y-v)*stroke/length);dy=round((u-x)*stroke/length)
                paths.append(f"m {x+dx} {y+dy} l {u+dx} {v+dy} {u-dx} {v-dy} {x-dx} {y-dy}")
            if paths:
                event(start,end,r"{\an7\pos(0,0)\bord0\shad0\1c&H"+color+r"&\p1}"+" ".join(paths))
    draw(plan.get("guides"),0,ticks[-1]+10000)
    frames=plan.get("frames")
    require(isinstance(frames,list) and len(frames)<=len(times))
    prev=-1
    for frame in frames:
        require(isinstance(frame,list) and len(frame)==4)
        i,items,position,status=frame
        require(type(i)==int and prev<i<len(times))
        prev=i
        start=max(0,ticks[i]-2)
        end=ticks[i+1]-2 if i+1<len(times) else ticks[i]+10000
        draw(items,start,end)
        require(type(position)==int and 0<=position<=10 and isinstance(status,str) and status in ("good","warn","bad","unknown","info"))
        if position:
            color,label={"good":("84ED78","Within target"),"bad":("6262FF","Outside target"),"warn":("39CCFF","Near limit")}.get(status,("FFFFFF","Checkpoint"))
            event(start,end,r"{\an7\pos(6,6)\1c&H"+color+f"&}}P{position}  {label}")
    if len(lines)==1:raise ValueError("No eligible overlays. Add a guide, mark a checkpoint or enable a drawing layer.")
    return w,h,"\n".join(lines)+"\n"

def render_movie(path,plan):
    path=path.resolve()
    index=inspect_video(path)
    w,h,script=subtitles(plan,index)
    (path.parent/"overlay.ass").write_text(script,encoding="utf-8")
    out=path.parent/"result.mp4"
    speed=plan.get("speed",1)
    require(number(speed) and speed in (1,.5,.25) and index["duration"]/speed<=45.001)
    divisor=int(100*speed)
    vf=f"scale={w}:{h},setsar=1,settb=AVTB,setpts=100*PTS,ass=overlay.ass,setpts=round(PTS/{divisor}),showinfo"
    last_us=round((index["duration"]-index["timestamps"][-1])*1e6/speed)
    require(last_us>0)
    cmd=[shutil.which("ffmpeg"),"-nostdin","-hide_banner","-protocol_whitelist","file",
         "-format_whitelist","mov,matroska,webm,avi,mpegts,mpeg,flv","-copyts","-start_at_zero","-noautorotate","-i",str(path),
         "-map","0:v:0","-map_metadata","-1","-map_chapters","-1","-an","-sn","-dn","-vf",vf,
         "-fps_mode","passthrough","-bsf:v",f"setts=duration=if(eq(N\\,{len(index['timestamps'])-1})\\,{last_us}\\,DURATION)","-bf","0","-enc_time_base","1:1000000","-c:v","libx264","-threads","2","-preset","veryfast",
         "-crf","19","-pix_fmt","yuv420p","-movflags","+faststart","-fs",str(80*1024*1024),str(out)]
    try:
        result=subprocess.run(cmd,cwd=path.parent,capture_output=True,check=True,timeout=120)
    except (OSError,subprocess.SubprocessError) as e:
        raise ValueError("Movie export failed. Check FFmpeg for libass and libx264 or try a shorter clip.") from e
    expected=[t/speed for t in index["timestamps"]]
    verify_capture_times(result.stderr,expected)
    check=inspect_video(out)
    actual=check["timestamps"]
    require(len(actual)==len(index["timestamps"]) and all(match_timestamp(actual,t)==i for i,t in enumerate(expected)))
    require(abs(check["duration"]-index["duration"]/speed)<=.06 and out.stat().st_size<=80*1024*1024)
    return out.read_bytes()

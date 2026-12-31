import json, shutil, subprocess, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.main import app
from backend.movie import subtitles,render_movie
from backend.video_index import inspect_video

def plan(idx):
    return dict(schema=1,clock="presentation",width=idx["width"],height=idx["height"],times=idx["timestamps"],
                guides=[["line",.1,.8,.9,.8]],frames=[[2,[["line",.1,.5,.9,.5]],4,"good"]])

class MovieTests(unittest.TestCase):
    def test_invalid(self):
        idx=dict(width=160,height=90,rotation=0,sample_aspect_ratio="1:1",timestamps=[0,.1,.2])
        for change in (dict(clock="nominal"),dict(times=[0,.1,.21]),dict(frames=[[3,[],0,"info"]]),dict(guides=[["line",0,1,2,1]]),dict(frames=[[1,[],1,"bad\ntext"]]),dict(frames=[],guides=[])):
            with self.subTest(change=change),self.assertRaises(ValueError):subtitles({**plan(idx),**change},idx)
    def test_api_bounds(self):
        c=TestClient(app,base_url="http://127.0.0.1")
        with patch("backend.main.capture_available",return_value=True):
            for raw,code in [(b'bad',422),(b'x'*950001,413),(b'{}',400)]:
                self.assertEqual(c.post('/api/annotated-movie',files={'file':('a',b''),'overlay':('o',raw)}).status_code,code)
    def exercise(self,vfr,speed=1,rate=30):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'in.mp4'
            cmd=['ffmpeg','-v','error','-f','lavfi','-i',f'color=black:size=160x90:rate={rate}:duration=1']
            if vfr:cmd+=['-vf',"select='not(mod(n,5))+not(mod(n,7))'",'-fps_mode','vfr']
            subprocess.run(cmd+['-c:v','libx264',str(p)],check=True)
            idx=inspect_video(p)
            if vfr:
                r=TestClient(app,base_url="http://127.0.0.1").post('/api/annotated-movie',files={'file':('a',p.read_bytes()),'overlay':('o',json.dumps(plan(idx)).encode())})
                self.assertEqual(r.status_code,200,r.text[:200] if r.status_code!=200 else '')
                data=r.content
            else:data=render_movie(p,{**plan(idx),"speed":speed})
            out=Path(tmp)/'export.mp4';out.write_bytes(data)
            self.assertAlmostEqual(inspect_video(out)["duration"],idx["duration"]/speed,delta=.003)
            pixels=subprocess.check_output(['ffmpeg','-v','error','-i',str(out),'-fps_mode','passthrough','-pix_fmt','rgb24','-threads','1','-f','rawvideo','pipe:1'])
            def red(i,y):return pixels[(i*160*90+y*160+80)*3]
            self.assertGreater(red(2,45),150)
            for i in (0,1,3,len(idx["timestamps"])-1):
                self.assertLess(red(i,45),35)
                self.assertGreater(red(i,72),150)
    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'),'FFmpeg missing')
    def test_cfr(self):self.exercise(False)
    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'),'FFmpeg missing')
    def test_vfr(self):self.exercise(True)
    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'),'FFmpeg missing')
    def test_slow(self):self.exercise(False,.25)
    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'),'FFmpeg missing')
    def test_high_speed_source(self):self.exercise(False,.5,120)

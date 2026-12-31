import base64
import math
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.main import app
from backend.club_capture import match_timestamp,choose_window,verify_capture_times,capture_frames
class CaptureLogicTests(unittest.TestCase):
    def test_timestamp_unique(self):
        self.assertEqual(match_timestamp([0,.01,.033,.1],.0330001),2)
        self.assertIsNone(match_timestamp([0,.01,.033,.1],.02))
        self.assertIsNone(match_timestamp([0,.0005,.001],.00025))
    def test_bounded_neighbors(self):
        index={"timestamps":[i/240 for i in range(100)]}
        self.assertEqual(choose_window(index,50/240,.4),(26,74,50))
        with self.assertRaises(ValueError):choose_window(index,50/240,1)
        with self.assertRaises(ValueError):choose_window(index,math.nan,.2)
    def test_capture_timestamp_mismatch(self):
        data=b"[Parsed_showinfo_3 @ x] config in time_base: 1/1000, frame_rate: 30/1\n[Parsed_showinfo_3 @ x] n: 0 pts: 33 pts_time:0.033\n"
        self.assertEqual(verify_capture_times(data,[.033]),0)
        with self.assertRaises(ValueError):verify_capture_times(data,[.04])
        with self.assertRaises(ValueError):verify_capture_times(data,[.033,.066])
    def test_capture_endpoint_missing_and_empty(self):
        c=TestClient(app,base_url="http://127.0.0.1")
        with patch("backend.main.capture_available",return_value=False):
            self.assertEqual(c.post("/api/club-capture",files={"file":("x.mp4",b"test")}).status_code,503)
        with patch("backend.main.capture_available",return_value=True):
            self.assertEqual(c.post("/api/club-capture",files={"file":("x.mp4",b"")}).status_code,400)

@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),"FFmpeg unavailable")
class CaptureActualTests(unittest.TestCase):
    def make(self,folder,vfr=False,portrait=False):
        f=Path(folder)/"clip.mp4"
        cmd=["ffmpeg","-hide_banner","-loglevel","error","-f","lavfi","-i",f"testsrc2=size={'90x160' if portrait else '160x90'}:rate=60","-t","1"]
        if vfr:cmd+=["-vf","select='not(mod(n,5))+not(mod(n,7))'","-fps_mode","vfr"]
        cmd+=["-c:v","libx264","-pix_fmt","yuv420p",str(f)]
        subprocess.run(cmd,check=True,timeout=15)
        return f
    def test_actual_cfr_pixels_and_api(self):
        with tempfile.TemporaryDirectory() as tmp:
            f=self.make(tmp);r=capture_frames(f,.5,.13)
            self.assertEqual(r["source"],"ffmpeg-index-match-v1")
            self.assertEqual(r["seed_index"],30)
            self.assertLessEqual(r["max_delta_ms"],.5)
            self.assertEqual(len(r["frames"]),15)
            self.assertEqual(len(base64.b64decode(r["frames"][0]["gray"])),160*90)
            with f.open("rb") as stream:
                response=TestClient(app,base_url="http://127.0.0.1").post("/api/club-capture?t=0.5&radius=0",files={"file":("clip.mp4",stream)})
            self.assertEqual(response.status_code,200,response.text[:200]);self.assertEqual(len(response.json()["frames"]),1)
    def test_actual_vfr_and_portrait(self):
        from backend.video_index import inspect_video
        with tempfile.TemporaryDirectory() as tmp:
            f=self.make(tmp,True,True);index=inspect_video(f)
            t=index["timestamps"][6];r=capture_frames(f,t,.25)
            self.assertTrue(r["index"]["variable_rate"])
            self.assertEqual((r["width"],r["height"]),(90,160))
            self.assertEqual([x["t"] for x in r["frames"]],[index["timestamps"][x["index"]] for x in r["frames"]])
            self.assertLessEqual(r["max_delta_ms"],.5)

import base64
import json
import math
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.main import app
from backend.checkpoint_capture import choose_checkpoints,capture_checkpoints
from backend.video_index import inspect_video

class CheckpointLogicTests(unittest.TestCase):
    def test_exact_and_approximate(self):
        idx={"timestamps":[.02,.1,.23],"duration":.3}
        result=choose_checkpoints(idx,[.02,.12,.15,.23])
        self.assertEqual([(m["index"],m["exact"]) for m in result],[(0,True),(1,False),(1,False),(2,True)])
    def test_invalid_times(self):
        idx={"timestamps":[.02,.1,.23],"duration":.3}
        for ts in ([],[.1,.1],[.2,.1],[-1],[.31],[math.nan],[True],[.001],list(range(11))):
            with self.subTest(ts=ts),self.assertRaises(ValueError):choose_checkpoints(idx,ts)
    def test_endpoint_invalid_and_unavailable(self):
        c=TestClient(app,base_url="http://127.0.0.1")
        with patch("backend.main.capture_available",return_value=False):
            self.assertEqual(c.post("/api/checkpoint-capture",data={"timestamps":"[0]"},files={"file":("x.mp4",b"x")}).status_code,503)
        with patch("backend.main.capture_available",return_value=True):
            for ts in ("null","[true]","[NaN]","[1,0]","[]"):
                self.assertEqual(c.post("/api/checkpoint-capture",data={"timestamps":ts},files={"file":("x.mp4",b"x")}).status_code,422)
            self.assertEqual(c.post("/api/checkpoint-capture",data={"timestamps":"[0]"},files={"file":("x.mp4",b"")}).status_code,400)

@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),"FFmpeg unavailable")
class CheckpointDecodeTests(unittest.TestCase):
    def clip(self,folder,portrait=False):
        f=Path(folder)/"clip.mp4"
        cmd=["ffmpeg","-hide_banner","-loglevel","error","-f","lavfi","-i",f"testsrc2=size={'90x160' if portrait else '160x90'}:rate=60","-t","1"]
        if portrait:cmd+=["-vf","select='not(mod(n,5))+not(mod(n,7))'","-fps_mode","vfr"]
        subprocess.run(cmd+["-c:v","libx264","-pix_fmt","yuv420p",str(f)],check=True,timeout=20)
        return f
    def test_color_and_dedup_api(self):
        with tempfile.TemporaryDirectory() as tmp:
            f=self.clip(tmp);times=[0,.003,.5]
            with f.open("rb") as data:
                r=TestClient(app,base_url="http://127.0.0.1").post("/api/checkpoint-capture",data={"timestamps":json.dumps(times)},files={"file":("clip.mp4",data)})
            self.assertEqual(r.status_code,200,r.text[:250]);v=r.json()
            self.assertEqual([m["exact"] for m in v["matches"]],[True,False,True])
            self.assertEqual(len(v["frames"]),2)
            rgb=base64.b64decode(v["frames"][0]["rgb"])
            self.assertEqual(len(rgb),160*90*3)
            self.assertTrue(any(rgb[i]!=rgb[i+1] for i in range(0,len(rgb),3)))
            self.assertLessEqual(v["max_delta_ms"],.5)
    def test_portrait_vfr(self):
        with tempfile.TemporaryDirectory() as tmp:
            f=self.clip(tmp,True);idx=inspect_video(f)
            t=idx["timestamps"][4];v=capture_checkpoints(f,[t])
            self.assertTrue(v["index"]["variable_rate"])
            self.assertEqual((v["width"],v["height"]),(90,160))
            self.assertEqual(v["frames"][0]["t"],t)
            self.assertTrue(v["matches"][0]["exact"])

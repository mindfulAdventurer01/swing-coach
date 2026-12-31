"""Actual decoder fixtures generated from original test patterns, never real golf footage."""
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend.main import app
from backend.video_index import inspect_video, parse_index


class IndexContractTests(unittest.TestCase):
    def fixture(self):
        return {"streams":[{"width":160,"height":90,"avg_frame_rate":"30/1"}],
                "format":{"duration":"0.2","start_time":"1.0"},
                "frames":[{"best_effort_timestamp_time":t} for t in ["1.000000","1.033333","1.090000","1.106667"]]}
    def test_normalized_vfr(self):
        obj=parse_index(self.fixture())
        self.assertEqual(obj["timestamps"],[0,.033333,.09,.106667])
        self.assertTrue(obj["variable_rate"])
    def test_reject_duplicate_missing_or_duration(self):
        for raw in ["1.000000","N/A","0.7","1.5"]:
            data=self.fixture();data["frames"][1]["best_effort_timestamp_time"]=raw
            with self.assertRaises(ValueError): parse_index(data)
        data=self.fixture();data["format"]["duration"]="46"
        with self.assertRaises(ValueError): parse_index(data)
    def test_api_unavailable_and_empty(self):
        client=TestClient(app,base_url="http://127.0.0.1")
        with patch("backend.main.ffprobe_available",return_value=False):
            self.assertEqual(client.post("/api/video-index",files={"file":("x.mp4",b"x")}).status_code,503)
        with patch("backend.main.ffprobe_available",return_value=True):
            self.assertEqual(client.post("/api/video-index",files={"file":("x.mp4",b"")}).status_code,400)
    def test_index_status(self):
        self.assertIsInstance(TestClient(app,base_url="http://127.0.0.1").get("/api/status").json()["frame_index_ready"],bool)


@unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),"FFmpeg/ffprobe executables are required")
class ActualDecoderTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
    def generate(self,name,filter=None,size="160x90"):
        p=self.root/name
        cmd=["ffmpeg","-hide_banner","-loglevel","error","-f","lavfi","-i",f"testsrc2=size={size}:rate=30","-t","1"]
        if filter: cmd+=["-vf",filter,"-fps_mode","vfr"]
        cmd+=["-c:v","libx264","-pix_fmt","yuv420p",str(p)]
        subprocess.run(cmd,check=True,timeout=15,capture_output=True)
        return p
    def test_cfr_decodes_actual_timestamps_and_endpoint(self):
        p=self.generate("cfr.mp4")
        r=TestClient(app,base_url="http://127.0.0.1").post("/api/video-index",files={"file":("cfr.mp4",p.read_bytes(),"video/mp4")})
        self.assertEqual(r.status_code,200,r.text); result=r.json()
        self.assertEqual(len(result["timestamps"]),30)
        self.assertFalse(result["variable_rate"])
        self.assertAlmostEqual(result["timestamps"][17],17/30,places=5)
    def test_vfr_decodes_missing_intervals(self):
        p=self.generate("vfr.mp4","select='not(mod(n,5))+not(mod(n,3))'")
        result=inspect_video(p)
        self.assertTrue(result["variable_rate"])
        self.assertGreater(len(result["timestamps"]),5)
        self.assertLess(len(result["timestamps"]),30)
        gaps=[b-a for a,b in zip(result["timestamps"],result["timestamps"][1:])]
        self.assertGreater(max(gaps)-min(gaps),.04)
    def test_portrait_and_rotation_metadata(self):
        portrait=self.generate("portrait.mp4",size="90x160")
        result=inspect_video(portrait)
        self.assertEqual((result["width"],result["height"]),(90,160))
        rotated=self.root/"rotated.mp4"
        versioned=subprocess.run(["ffmpeg","-v","error","-display_rotation","90","-i",str(portrait),"-c","copy",str(rotated)],timeout=15,capture_output=True)
        if versioned.returncode:
            subprocess.run(["ffmpeg","-v","error","-y","-i",str(portrait),"-c","copy","-metadata:s:v:0","rotate=90",str(rotated)],check=True,timeout=15,capture_output=True)
        self.assertEqual(abs(inspect_video(rotated)["rotation"]),90)
    def test_bad_file_fails_cleanly(self):
        p=self.root/"bad.mp4";p.write_bytes(b"not a video")
        with self.assertRaises(ValueError):inspect_video(p)
        self.assertEqual(TestClient(app,base_url="http://127.0.0.1").post("/api/video-index",files={"file":("bad.mp4",p.read_bytes())}).status_code,422)

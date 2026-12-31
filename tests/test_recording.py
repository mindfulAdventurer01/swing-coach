import tempfile
import subprocess
import shutil
import unittest
from pathlib import Path
from fastapi.testclient import TestClient
from backend.recording import finalize_recording,recording_available
from backend.main import app
from backend.video_index import inspect_video

class RecordingTests(unittest.TestCase):
    @unittest.skipUnless(recording_available(),"FFmpeg/ffprobe required")
    def test_streamed_webm_finalized_and_indexed_without_reencoding(self):
        # Browser-like streamed container has no final duration/seek metadata.
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"raw.webm"
            r=subprocess.run([shutil.which("ffmpeg"),"-v","error","-f","lavfi","-i","testsrc2=size=160x90:rate=25","-t","0.44","-c:v","libvpx","-f","webm","-live","1","pipe:1"],capture_output=True,check=True,timeout=15)
            p.write_bytes(r.stdout)
            # -live 1 may omit duration; the returned remux must be indexable.
            out,media,index=finalize_recording(p,d)
            self.assertEqual(media,"video/webm")
            self.assertEqual(len(index["timestamps"]),11)
            self.assertAlmostEqual(index["duration"],.44,places=2)
            self.assertEqual(index["timestamps"][1],.04)
            response=TestClient(app,base_url="http://127.0.0.1").post("/api/recording-finalize",files={"file":("camera.webm",p.read_bytes(),"video/webm")})
            self.assertEqual(response.status_code,200,response.text[:200] if response.status_code!=200 else "")
            self.assertEqual(response.headers["content-type"],"video/webm")
            q=Path(d)/"returned.webm";q.write_bytes(response.content)
            self.assertEqual(inspect_video(q)["timestamps"],index["timestamps"])
    @unittest.skipUnless(recording_available(),"FFmpeg/ffprobe required")
    def test_invalid_and_empty_recording_rejected(self):
        c=TestClient(app,base_url="http://127.0.0.1")
        self.assertEqual(c.post("/api/recording-finalize",files={"file":("bad.webm",b"not video","video/webm")}).status_code,422)
        self.assertEqual(c.post("/api/recording-finalize",files={"file":("empty.webm",b"","video/webm")}).status_code,400)
    @unittest.skipUnless(recording_available(),"FFmpeg/ffprobe required")
    def test_h264_remux_preserves_timestamps(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"raw.mp4"
            subprocess.run([shutil.which("ffmpeg"),"-v","error","-f","lavfi","-i","testsrc2=size=160x90:rate=30","-t","0.4","-c:v","libx264","-pix_fmt","yuv420p","-movflags","frag_keyframe+empty_moov",str(p)],check=True,timeout=15)
            out,media,index=finalize_recording(p,d)
            self.assertEqual(media,"video/mp4")
            self.assertEqual(len(index["timestamps"]),12)
            self.assertEqual(index["timestamps"][0],0)

    @unittest.skipUnless(recording_available(),"FFmpeg/ffprobe required")
    def test_overlong_clip_is_not_silently_trimmed_to_supported_length(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"long.mp4"
            subprocess.run([shutil.which("ffmpeg"),"-v","error","-f","lavfi","-i","color=black:size=32x32:rate=1","-t","47","-c:v","libx264","-pix_fmt","yuv420p",str(p)],check=True,timeout=15)
            with self.assertRaises(ValueError):finalize_recording(p,d)

import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import library, online, reports
from backend.main import app


class Reports(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.folder = root / "inbox"
        self.folder.mkdir()
        env = patch.dict(os.environ, SWING_DIRECTORY=str(self.folder),
                         SWING_DATA_DIR=str(root/"db"), OPENAI_API_KEY="")
        env.start()
        self.addCleanup(env.stop)
        self.client = TestClient(app, base_url="http://127.0.0.1")
        self.addCleanup(self.client.close)
        self.digest = hashlib.sha256(b"movie").hexdigest()
        self.report = dict(schema_version=1, video_sha256=self.digest, video_name="practice.mp4",
                           generated_at="2026-01-02T01:00:00Z",
                           swings=[dict(start_seconds=0, strengths=["Balanced finish"],
                                        improvements=[], uncertain=[], next_step=None, measurements=[])])
        self.url = "/api/reports/manual/" + self.digest

    def inbox(self):
        return self.client.get("/api/reports").json()

    def upload(self, data):
        return self.client.post("/api/reports/import", files={"file":("../../evil.json",data)})

    def test_startup_revisions_and_offline_coexistence(self):
        path = self.folder / "first.json"
        path.write_text(json.dumps(self.report))
        with self.client:
            self.assertEqual(self.client.get(self.url).json(), self.report)
            path.rename(self.folder/"renamed.JSON")
            path.write_text(json.dumps(dict(self.report, video_name="another-name.mp4"), indent=2))
            reports.scan()
            self.report["swings"][0]["strengths"] = ["Stable setup"]
            path.write_text(json.dumps(dict(self.report, generated_at="2026-01-01T01:00:00Z")))
            reports.scan()
            self.assertEqual(self.client.get(self.url).json()["swings"][0]["strengths"], ["Balanced finish"])
            self.report["generated_at"] = "2026-01-03T01:00:00Z"
            self.report["swings"][0]["strengths"] = ["Smooth transition"]
            path.write_text(json.dumps(self.report))
            reports.scan()
            reports.scan()
            self.assertEqual(self.client.get(self.url).json(), self.report)
            self.assertEqual(len(self.inbox()["items"]), 1)
            library.save_result(self.digest, "practice.mp4", {}, library.engine())
            self.assertEqual(len(self.client.get("/api/library").json()["items"]), 1)
            with library.database() as db:
                self.assertEqual(db.execute("SELECT count(*) FROM swing_reports").fetchone()[0], 3)

    def test_manual_file_picker_and_retention(self):
        with patch("backend.online.HTTPSConnection") as remote:
            for _ in range(2):
                self.assertEqual(self.upload(json.dumps(self.report)).json(), {"digest":self.digest})
            reports.scan()
            paths = list(self.folder.iterdir())
            self.assertEqual(len(paths), 1)
            self.assertRegex(paths[0].name, "^[a-f0-9]{64}[.]json$")
            paths[0].unlink()
            reports.scan()
            self.assertEqual(self.client.get(self.url).json(), self.report)
            remote.assert_not_called()

    def test_partial_write_recovers(self):
        path = self.folder/"pending.json"
        path.write_text("{")
        (self.folder/"okay.json").write_text(json.dumps(self.report))
        reports.scan()
        self.assertEqual(self.inbox()["issues"], ["pending.json"])
        self.assertEqual(len(self.inbox()["items"]), 1)
        path.write_text(json.dumps(self.report))
        reports.scan()
        self.assertEqual(self.inbox()["issues"], [])

    def test_shared_library_budget(self):
        with patch.object(library, "MAX_LIBRARY", 1):
            self.assertEqual(self.upload(json.dumps(self.report)).status_code, 507)
            self.assertFalse(self.inbox()["items"])
        reports.scan()
        self.assertEqual(len(self.inbox()["items"]), 1)

    def test_invalid_input(self):
        for bad in [b" "* (reports.MAX_BYTES+1), b'{"a":1,"a":2}', b"[]",
                    json.dumps(dict(self.report, unexpected=True)),
                    json.dumps(dict(self.report, video_sha256="invalid")),
                    json.dumps(dict(self.report, generated_at="2026-01-01")),
                    json.dumps(dict(self.report, swings=self.report["swings"]*2))]:
            self.assertEqual(self.upload(bad).status_code, 422)
        self.assertFalse(list(self.folder.iterdir()))
        self.assertFalse(self.inbox()["items"])

    def test_online_requires_opt_in_and_reuses_result(self):
        files = {"file":("private.mp4",b"movie")}
        with patch("backend.online.HTTPSConnection") as conn, patch("backend.online.samples",return_value=([],2)):
            url = "/api/online?confirm=true"
            self.assertEqual(self.client.post(url,files=files).status_code,403)
            os.environ["OPENAI_API_KEY"]="fake"
            self.assertEqual(self.client.post("/api/online",files=files).status_code,403)
            conn.assert_not_called()
            response = conn.return_value.getresponse.return_value
            response.status = 200
            content = dict(type="output_text", text=json.dumps({"swings":self.report["swings"]}))
            response.read.return_value = json.dumps(dict(status="completed",output=[dict(content=[content])]))
            for _ in range(2):
                result = self.client.post(url,files=files)
                self.assertEqual(result.json()["video_sha256"],self.digest)
            conn.return_value.request.assert_called_once()
            payload = conn.return_value.request.call_args.args[2]
            self.assertNotIn("private.mp4",payload)
            self.assertFalse(json.loads(payload)["store"])
            self.assertEqual(self.client.get(self.url).status_code,404)

    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),"needs FFmpeg")
    def test_sample_frames(self):
        clip = self.folder/"clip"
        subprocess.run(["ffmpeg","-v","error","-f","lavfi","-i","testsrc2=size=320x180:rate=20",
                        "-t","1","-c:v","mpeg4","-f","mp4",str(clip)],check=True,timeout=20)
        frames,duration = online.samples(clip)
        self.assertEqual(duration,1)
        self.assertEqual(len(frames),8)
        self.assertTrue(frames[1]["image_url"].startswith("data:image/jpeg;base64,"))

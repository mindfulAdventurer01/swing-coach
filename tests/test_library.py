import hashlib
import os
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend import library
from backend.main import app


class LibraryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        env = patch.dict(os.environ, SWING_DATA_DIR=tmp.name, SWING_POSE_MODEL=tmp.name+'/absent')
        env.start()
        self.addCleanup(env.stop)
        self.client = TestClient(app, base_url="http://127.0.0.1")
        self.source = b"clip data"
        self.digest = hashlib.sha256(self.source).hexdigest()
        self.path = "/api/library/"+self.digest
        self.result = dict(frames=[dict(t=0, pose={})], width=320, height=180,
                           timebase="container-presentation", fps=30)

    def analyze(self, name="first.mp4"):
        with patch("backend.main.available", return_value=True), patch("backend.main.analyze", return_value=self.result.copy()):
            response = self.client.post("/api/analyze",files={"file":(name,self.source,"video/mp4")})
        self.assertEqual(response.status_code,200,response.text)
        return response.json()

    def items(self):
        return self.client.get("/api/library").json()["items"]

    def save(self, content=None):
        return self.client.post(self.path+"/video",files={"file":("copy.mp4",content or self.source,"video/mp4")})

    def test_metadata_only_and_duplicate_replacement(self):
        self.assertTrue(self.analyze()["cached"])
        self.assertEqual(self.client.get(self.path+"/analysis").json(),self.result)
        self.assertEqual(self.client.get(self.path+"/video").status_code,404)
        self.result["fps"]=60
        self.analyze("renamed.mp4")
        self.assertEqual(self.client.get(self.path+"/analysis").json()["fps"],60)
        self.assertEqual(len(self.items()),1)
        self.assertEqual(self.items()[0]["videoBytes"],0)
        self.source=b"other bytes"
        self.analyze()
        self.assertEqual(len(self.items()),2)

    def test_optional_original_and_independent_removal(self):
        self.assertEqual(self.save().status_code,200)
        self.analyze()
        self.assertEqual(self.save().status_code,200)
        self.assertEqual(len(self.items()),1)
        response=self.client.get(self.path+"/video")
        self.assertEqual(response.content,self.source)
        self.assertEqual(response.headers["cache-control"],"no-store")
        self.assertEqual(response.headers["content-disposition"],"attachment")
        self.assertEqual(self.client.delete(self.path+"/analysis").status_code,204)
        self.assertEqual(self.client.get(self.path+"/analysis").status_code,204)
        self.assertEqual(self.client.get(self.path+"/video").content,self.source)
        self.analyze()
        self.client.delete(self.path+"/video")
        self.assertEqual(self.client.get(self.path+"/analysis").json(),self.result)
        self.assertEqual(self.items()[0]["videoBytes"],0)
        self.client.delete(self.path+"/both")
        self.assertEqual(self.items(),[])

    def test_mismatch_rolls_back_and_cross_origin_delete_denied(self):
        self.analyze()
        self.assertEqual(self.save(b"mismatch").status_code,400)
        self.assertEqual(self.items()[0]["videoBytes"],0)
        response=self.client.delete(self.path+"/both",headers={"Origin":"https://example.org"})
        self.assertEqual(response.status_code,403)
        self.assertEqual(len(self.items()),1)

    def test_opt_in_saves_original_with_one_request(self):
        with patch("backend.main.available",return_value=True), patch("backend.main.analyze",return_value=self.result):
            response=self.client.post("/api/analyze?keep_original=true",files={"file":("swing.mp4",self.source,"video/mp4")})
        self.assertTrue(response.json()["original_saved"])
        self.assertEqual(self.client.get(self.path+"/video").content,self.source)
        self.assertEqual(self.client.get(self.path+"/analysis").json(),self.result)

    def test_engine_and_model_invalidation(self):
        library.save_result(self.digest,"clip.mp4",self.result,("old",None))
        self.assertEqual(self.client.get(self.path+"/analysis").status_code,409)
        self.assertFalse(self.items()[0]["current"])
        self.analyze()
        with patch("backend.library.engine",return_value=(library.ENGINE,"other-model")):
            self.assertEqual(self.client.get(self.path+"/analysis").status_code,409)
            self.assertFalse(self.items()[0]["current"])
        self.assertTrue(self.items()[0]["current"])

    def test_quota_failure_preserves_prior_work_and_returns_fresh_result(self):
        self.analyze()
        self.result["fps"]=60
        with patch("backend.library.MAX_LIBRARY",1):
            self.assertEqual(self.save().status_code,507)
            result=self.analyze()
            self.assertFalse(result["cached"])
            self.assertEqual(result["fps"],60)
        self.assertEqual(self.client.get(self.path+"/analysis").json()["fps"],30)

    def test_failed_analysis_does_not_replace_result(self):
        self.analyze()
        with patch("backend.main.available",return_value=True), patch("backend.main.analyze",side_effect=ValueError("bad clip")):
            self.assertEqual(self.client.post("/api/analyze",files={"file":("copy.mp4",self.source)}).status_code,422)
        self.assertEqual(self.client.get(self.path+"/analysis").json(),self.result)

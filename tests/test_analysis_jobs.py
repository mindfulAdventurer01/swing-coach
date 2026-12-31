import threading
from concurrent.futures import ThreadPoolExecutor
import unittest
from unittest.mock import patch
from uuid import uuid4
from fastapi.testclient import TestClient
from backend.analysis_jobs import JobRegistry,JobConflict,JobBusy,AnalysisCancelled
from backend.main import app

class JobTests(unittest.TestCase):
    def test_one_active_and_unique(self):
        r=JobRegistry(max_records=2);a=uuid4();j=r.create(a)
        with self.assertRaises(JobConflict):r.create(a)
        with self.assertRaises(JobBusy):r.create(uuid4())
        j.finish('complete');r.create(uuid4()).finish('complete');r.create(uuid4());self.assertIsNone(r.get(a))
    def test_cancel_atomic(self):
        j=JobRegistry().create(uuid4());j.request_cancel()
        with self.assertRaises(AnalysisCancelled):j.checkpoint()
        self.assertEqual(j.finish('complete'),'cancelled')
        self.assertEqual(j.finish('failed'),'cancelled')
    def test_terminal_complete_stays_complete(self):
        j=JobRegistry().create(uuid4());j.finish('complete');j.request_cancel()
        self.assertFalse(j.snapshot()['cancel_requested'])
    def test_poll_and_cancel_running_request(self):
        started=threading.Event();release=threading.Event();ident=str(uuid4())
        def worker(path,job):
            job.update(decoded=8,sampled=3,clip_seconds=.25);started.set()
            if not release.wait(5):raise RuntimeError('timeout')
            job.checkpoint()
            return {'frames':[]}
        with patch('backend.main.available',return_value=True),patch('backend.main.analyze',side_effect=worker),ThreadPoolExecutor(max_workers=1) as pool:
            future=pool.submit(lambda:TestClient(app,base_url="http://127.0.0.1").post('/api/analyze?job_id='+ident,files={'file':('private.mp4',b'test','video/mp4')}))
            try:
                self.assertTrue(started.wait(5));c=TestClient(app,base_url="http://127.0.0.1");route='/api/analysis-jobs/'+ident
                status=c.get(route).json();self.assertEqual(status['state'],'running');self.assertEqual(status['sampled_frames'],3);self.assertNotIn('private.mp4',str(status))
                self.assertTrue(c.post(route+'/cancel').json()['cancel_requested'])
            finally:release.set()
            self.assertEqual(future.result(timeout=5).status_code,409)
            self.assertEqual(c.get(route).json()['state'],'cancelled')
    def test_unknown_id(self):
        self.assertEqual(TestClient(app,base_url="http://127.0.0.1").get('/api/analysis-jobs/'+str(uuid4())).status_code,404)
    def test_setup_diagnostics(self):
        data=TestClient(app,base_url="http://127.0.0.1").get('/api/diagnostics').json()
        self.assertEqual(data['schema'],1);self.assertFalse(data['pose']['runtime_verified'])
        self.assertTrue(data['server']['local_only']);self.assertIn('ffprobe',data['media'])
        self.assertNotIn('path',data['pose']['model'])

    def test_cancel_before_upload_registration(self):
        c=TestClient(app,base_url="http://127.0.0.1");ident=str(uuid4());route='/api/analysis-jobs/'+ident
        self.assertTrue(c.post(route+'/cancel').json()['cancel_requested'])
        with patch('backend.main.available',return_value=True),patch('backend.main.analyze') as worker:
            self.assertEqual(c.post('/api/analyze?job_id='+ident,files={'file':('clip.mp4',b'foo','video/mp4')}).status_code,409)
            worker.assert_not_called()
        self.assertEqual(c.get(route).json()['state'],'cancelled')

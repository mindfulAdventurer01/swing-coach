import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.main import app

class ApiTests(unittest.TestCase):
    def setUp(self):
        self.client=TestClient(app,base_url="http://127.0.0.1")
    def test_status(self):
        r=self.client.get('/api/status')
        self.assertEqual(r.status_code,200)
        self.assertEqual(r.json()['version'],'0.5.21')
        self.assertIsInstance(r.json()['pose_ready'],bool)
    def test_missing_pose_reports_unavailable(self):
        with patch('backend.main.available',return_value=False):
            r=self.client.post('/api/analyze',files={'file':('sample.mp4',b'fake','video/mp4')})
        self.assertEqual(r.status_code,503)
        self.assertIn('Manual mode',r.json()['detail'])
    def test_empty_upload(self):
        with patch('backend.main.available',return_value=True):
            r=self.client.post('/api/analyze',files={'file':('sample.mp4',b'','video/mp4')})
        self.assertEqual(r.status_code,400)
    def test_mocked_analysis_flow(self):
        result={'frames':[{'t':0,'pose':{}}]}
        with patch('backend.main.available',return_value=True), patch('backend.main.analyze',return_value=result):
            r=self.client.post('/api/analyze',files={'file':('sample.mp4',b'fake','video/mp4')})
        self.assertEqual(r.status_code,200)
        self.assertEqual(r.json(),result)

if __name__=='__main__': unittest.main()

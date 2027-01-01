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
        self.assertEqual(r.json()['version'],'0.5.25')
        self.assertIsInstance(r.json()['pose_ready'],bool)
    def test_status_reports_packages_even_when_model_absent(self):
        with patch('backend.main.MODEL') as model, patch('backend.main.importlib.util.find_spec', side_effect=lambda name: None if name in ('av','numpy') else True):
            model.is_file.return_value=False
            status=self.client.get('/api/status').json()
            self.assertFalse(status['pose_ready'])
            self.assertFalse(status['model_present'])
            self.assertEqual(status['missing_pose_packages'],['av','numpy'])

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
        with patch('backend.main.available',return_value=True), patch('backend.main.analyze',return_value=result), patch('backend.library.save_result') as save:
            r=self.client.post('/api/analyze',files={'file':('sample.mp4',b'fake','video/mp4')})
        self.assertEqual(r.status_code,200)
        self.assertEqual(r.json(),{**result,'cached':True})
        save.assert_called_once()

if __name__=='__main__': unittest.main()

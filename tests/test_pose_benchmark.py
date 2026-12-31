import copy
import json
from pathlib import Path
import unittest
from backend.pose_benchmark import evaluate,pair_times
FIXTURE=Path(__file__).parent/'fixtures'/'pose_benchmark_synthetic.json'
class BenchmarkTests(unittest.TestCase):
    def test_known_error_and_coverage(self):
        r=evaluate(json.loads(FIXTURE.read_text()));s=r['overall']
        self.assertEqual(r['matched_frames'],2);self.assertAlmostEqual(s['coverage'],2/3);self.assertAlmostEqual(s['mean_error_height'],.015);self.assertAlmostEqual(s['false_confident_rate'],.5);self.assertAlmostEqual(s['within_threshold_of_visible'],2/3)
    def test_one_to_one_pairing(self):
        got=list(pair_times([{'t':0},{'t':.01}],[{'t':.005}],.02));self.assertIsNotNone(got[0][1]);self.assertIsNone(got[1][1])
    def test_invalid_data(self):
        d=json.loads(FIXTURE.read_text());d['cases'][0]['labels'][1]['t']=0
        with self.assertRaises(ValueError):evaluate(d)
    def test_confidence_cutoff(self):
        r=evaluate(json.loads(FIXTURE.read_text()),confidence=.95)
        self.assertEqual(r['overall']['coverage'],0);self.assertIsNone(r['overall']['mean_error_height'])

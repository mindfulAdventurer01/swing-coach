import copy
import json
import unittest
from pathlib import Path
from backend.club_benchmark import evaluate
class ClubBenchmarkTests(unittest.TestCase):
    def setUp(self):
        self.fixture=json.loads((Path(__file__).parent/'fixtures/club_benchmark_synthetic.json').read_text())
    def test_error_coverage_reversals_negatives_and_occlusion(self):
        out=evaluate(self.fixture);r=out["groups"][0]
        self.assertEqual(out["unmatched_predictions_unscored"],1)
        self.assertEqual(r["pair_coverage"],2/3)
        self.assertAlmostEqual(r["directed_shaft_angle_error_degrees"]["mean"],90)
        self.assertEqual(r["endpoint_direction_reversals_over_90_degrees"],1)
        self.assertEqual(r["no_club_false_rate"],1)
        self.assertEqual(r["occluded_endpoints"],1)
        self.assertEqual(r["predicted_occluded_endpoints"],0)
        self.assertEqual(r["endpoints"]["grip"]["coverage"],.75)
    def test_duplicate_timestamp_association_abstains(self):
        case=self.fixture["cases"][0];p=copy.deepcopy(case["predictions"][0]);p["t"]=.0001
        case["predictions"].insert(1,p)
        out=evaluate(self.fixture)
        self.assertEqual(out["ambiguous_duplicate_predictions"],1)
        self.assertEqual(out["groups"][0]["pair_coverage"],1/3)
    def test_reject_bad_provenance_unlabeled_negative_and_unknown_method(self):
        for modify in [lambda x:x.update(source="fabricated"),lambda x:x["cases"][0].update(method="ridge-candidate"),lambda x:x["cases"][0]["labels"][3]["points"]["grip"].update(visibility="visible",x=.3,y=.4)]:
            data=copy.deepcopy(self.fixture);modify(data)
            with self.assertRaises(ValueError):evaluate(data)
if __name__=="__main__":unittest.main()

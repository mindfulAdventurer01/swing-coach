from types import SimpleNamespace
import unittest
from backend.pose_pipeline import PresentationSampler,SubjectGuard,extract_joints
class PosePipelineTests(unittest.TestCase):
    def test_cfr_preserves_times(self):
        s=PresentationSampler(60,1)
        actual=[x for i in range(7) if (x:=s.consider(1+i/60)) is not None]
        self.assertEqual([x[1] for x in actual],[0,33,67,100])
        self.assertFalse(s.approximate)
    def test_vfr_keeps_original_pts(self):
        s=PresentationSampler(30,0)
        self.assertEqual([x[1] for t in [0,.012,.042,.085,.084,.12] if (x:=s.consider(t)) is not None],[0,42,85,120])
        self.assertEqual(s.skipped_nonmonotonic,1)
    def test_missing_time_is_labeled(self):
        s=PresentationSampler(25,None);self.assertEqual(s.consider(None),(0,0));self.assertEqual(s.consider(None),(.04,40));self.assertTrue(s.approximate)
    def test_duration_limit(self):
        with self.assertRaises(ValueError):PresentationSampler(30,0).consider(45.1)
    def test_invalid_landmarks_and_confidence(self):
        pts=[SimpleNamespace(x=.2,y=.3,visibility=.8,presence=.6) for _ in range(33)]
        pts[0].x=float('nan');pts[11].presence=None;pts[12].x=9
        got=extract_joints(pts);self.assertNotIn('nose',got);self.assertEqual(got['left_shoulder']['confidence'],0);self.assertNotIn('right_shoulder',got);self.assertEqual(got['left_hip']['confidence'],.6)
    def test_ambiguous_subject_withheld(self):
        pts=[SimpleNamespace(x=.2,y=.3,visibility=.8,presence=.6)]*33
        s=SubjectGuard();self.assertTrue(s.observe([pts]));self.assertFalse(s.observe([pts,pts]));self.assertFalse(s.observe([pts]));self.assertEqual(s.withheld_frames,2)

    def test_subject_continuity_abstains_after_large_jump(self):
        def points(cx):
            pts=[SimpleNamespace(x=cx,y=.3,visibility=.9,presence=.9) for _ in range(33)]
            pts[11].x=cx-.05;pts[12].x=cx+.05
            pts[23].x=cx-.04;pts[24].x=cx+.04
            pts[23].y=pts[24].y=.45
            return pts
        guard=SubjectGuard()
        self.assertTrue(guard.observe([points(.25)],0,1))
        self.assertTrue(guard.observe([points(.26)],.03,1))
        self.assertEqual(guard.observe([points(.75)],.06,1),{})
        self.assertTrue(guard.identity_uncertain)
        self.assertEqual(guard.observe([points(.25)],.09,1),{})

    def test_subject_continuity_abstains_after_prolonged_loss(self):
        pts=[SimpleNamespace(x=.5,y=.3,visibility=.9,presence=.9) for _ in range(33)]
        pts[23].y=pts[24].y=.5
        guard=SubjectGuard()
        self.assertTrue(guard.observe([pts],0,1))
        self.assertEqual(guard.observe([], .1,1),{})
        self.assertFalse(guard.identity_uncertain)
        self.assertEqual(guard.observe([pts],.4,1),{})
        self.assertTrue(guard.identity_uncertain)

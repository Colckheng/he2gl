"""Partial-source provenance and study timing, never quality acceptance."""
import json
import unittest
from PIL import Image
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from build_run_bridge_review import IDS, MARKS, PACKAGE, bridge_pose_at, relative_point
from restore_character_assets import digest


class RunBridgeReview(unittest.TestCase):
    def test_study_boundaries_and_explicit_end_card(self):
        for i, phase in enumerate(IDS):
            self.assertEqual(bridge_pose_at(i*400), phase)
            self.assertEqual(bridge_pose_at(i*400+399), phase)
        for time in range(1600, 2000):
            self.assertIsNone(bridge_pose_at(time))
        for time in [-1, 2000]:
            with self.assertRaises(ValueError):
                bridge_pose_at(time)

    def test_display_transform_is_one_full_canvas_scale(self):
        origin = [469, 566]
        actual = relative_point([800, 1100], origin, 0.32, 1254)
        self.assertAlmostEqual(actual[0], (800*768/1254-469)*0.32)
        self.assertAlmostEqual(actual[1], (1100*768/1254-566)*0.32)
        a = relative_point([700, 900], origin, 0.32, 1254)
        b = relative_point([800, 1000], origin, 0.32, 1254)
        self.assertAlmostEqual(b[0]-a[0], b[1]-a[1])

    def test_two_originals_are_raw_and_byte_identical_to_tool_outputs(self):
        provenance = json.loads((PACKAGE/'generation_provenance.json').read_text())
        self.assertEqual(len(provenance['records']), 2)
        for record in provenance['records']:
            with self.subTest(pose=record['pose']):
                path = PACKAGE/record['pose']/'candidate.png'
                meta = json.loads(path.with_name('output_metadata.json').read_text())[0]
                self.assertEqual(digest(path), digest(record['originalGeneratedPath']))
                self.assertEqual(digest(path), meta['sha256'])
                with Image.open(path) as im:
                    self.assertEqual(im.mode, 'RGB')
                    self.assertEqual(im.size, (1254, 1254))
                self.assertEqual(meta['transparent_fraction'], 0)

    def test_missing_poses_are_not_silently_filled(self):
        provenance = json.loads((PACKAGE/'generation_provenance.json').read_text())
        self.assertEqual(provenance['actualNewPoseCount'], 2)
        self.assertEqual(provenance['intendedNewPoseCount'], 4)
        self.assertEqual({r['pose'] for r in provenance['missing']}, {'push_off_far', 'flight_near_lead'})
        for record in provenance['missing']:
            self.assertFalse((PACKAGE/record['pose']/'candidate.png').exists())
        failure = json.loads((PACKAGE/'generation_failure.json').read_text())
        self.assertEqual(failure['errorType'], 'usage_limit_reached')
        self.assertEqual(failure['httpStatus'], 429)

    def test_markers_have_explicit_uncertainty_and_stay_in_canvas(self):
        marks = json.loads(MARKS.read_text())
        self.assertEqual(marks['uncertaintySourcePx'], 10)
        self.assertEqual([r['id'] for r in marks['rows']], list(IDS))
        for row in marks['rows']:
            for key in ('eye', 'waist', 'nearSole', 'farSole'):
                self.assertTrue(all(0 <= p < marks['sourceSize'] for p in row[key]))


if __name__ == '__main__':
    unittest.main()

"""Candidate pixels/provenance and offline schedule checks, not visual acceptance."""
import json
import unittest
import numpy as np
from PIL import Image
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from restore_character_assets import ROOT, digest, prepare
from build_right_transition_review import BASE, pose_at


class RightTransitionReview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.items = []
        for recipe_file, batch in [('right_costume_masks_20260913_v1.json', 'right_costume_mask_20260913_v1'),
                                   ('right_transition_masks_20260913_v1.json', 'right_transition_mask_20260913_v1')]:
            recipes = json.loads((ROOT/'tools'/'data'/recipe_file).read_text())
            folder = ROOT/BASE/batch
            for recipe in recipes:
                cls.items.append((recipe, folder))

    def test_all_three_rgb_and_unmasked_pixels_preserved(self):
        self.assertEqual(len(self.items), 3)
        for recipe, folder in self.items:
            with self.subTest(name=recipe['name']):
                with Image.open(ROOT/recipe['source']) as im:
                    self.assertEqual(im.mode, 'RGB')
                    source = np.asarray(im.convert('RGBA'))
                with Image.open(folder/'frames'/recipe['name']) as im:
                    self.assertEqual(im.mode, 'RGBA')
                    output = np.asarray(im)
                with Image.open(folder/'masks'/recipe['name']) as im:
                    mask = np.asarray(im) > 0
                np.testing.assert_array_equal(source[:, :, :3], output[:, :, :3])
                np.testing.assert_array_equal(source[~mask], output[~mask])
                np.testing.assert_array_equal(source[:, :, 3] != output[:, :, 3], mask)
                self.assertTrue(np.all(output[mask, 3] == 0))

    def test_background_seeds_and_protected_character_points(self):
        for recipe, folder in self.items:
            with self.subTest(name=recipe['name']), Image.open(folder/'frames'/recipe['name']) as im:
                for point in recipe['seeds']:
                    self.assertEqual(im.getpixel(tuple(point))[3], 0)
                for point in recipe['preserve_points']:
                    self.assertEqual(im.getpixel(tuple(point))[3], 255)

    def test_exact_recipe_reproduction_without_geometric_edits(self):
        for recipe, folder in self.items:
            with self.subTest(name=recipe['name']), Image.open(ROOT/recipe['source']) as source:
                output, mask = prepare(source.convert('RGBA'), recipe)
                with Image.open(folder/'frames'/recipe['name']) as saved:
                    self.assertEqual(output.tobytes(), saved.tobytes())
                    self.assertEqual(saved.size, source.size)
                with Image.open(folder/'masks'/recipe['name']) as saved:
                    self.assertEqual(mask.tobytes(), saved.tobytes())
                self.assertEqual(recipe['exterior_white_band'], 0)
                self.assertEqual(recipe.get('scale', 1), 1)
                self.assertEqual(recipe['offset'], [0, 0])

    def test_source_and_output_hashes_match_processing_report(self):
        for recipe, folder in self.items:
            with self.subTest(name=recipe['name']):
                report = json.loads((folder/'report.json').read_text())
                row = next(r for r in report['items'] if r['name'] == recipe['name'])
                self.assertEqual(digest(ROOT/recipe['source']), recipe['sha256'])
                self.assertEqual(digest(folder/'sources'/recipe['name']), recipe['sha256'])
                self.assertEqual(digest(folder/'frames'/recipe['name']), row['outputHash'])
                self.assertEqual(digest(folder/'masks'/recipe['name']), row['maskHash'])

    def test_schedule_boundaries_and_invalid_times(self):
        expected = {0: 'neutral', 399: 'neutral', 400: 'start', 519: 'start',
                    520: 'run', 1359: 'run', 1360: 'settle', 1479: 'settle', 1480: 'neutral', 1999: 'neutral'}
        for time, pose in expected.items():
            self.assertEqual(pose_at(time, True), pose)
            self.assertEqual(pose_at(time, False), 'run' if 400 <= time < 1360 else 'neutral')
        for time in [-1, 2000]:
            with self.assertRaises(ValueError):
                pose_at(time, True)

    def test_review_uses_frozen_sources_one_candidate_origin_and_same_run_clock(self):
        folder = ROOT/BASE/'right_transition_review_20260913_v1'
        report = json.loads((folder/'report.json').read_text())
        self.assertFalse(report['runtimeModified'])
        self.assertFalse(report['visualAccepted'])
        self.assertEqual(len(report['sourceHashes']), 7)
        self.assertEqual(len(report['trace']), 50)
        for source, expected_hash in report['sourceHashes'].items():
            self.assertEqual(digest(ROOT/source), expected_hash)
            self.assertEqual(digest(folder/report['sourceCopies'][source]), expected_hash)
        for sample in report['trace']:
            left, right = sample['columns']
            for col, row in enumerate(sample['columns']):
                self.assertEqual(row['pose'], pose_at(sample['timeMs'], bool(col)))
                if row['pose'] != 'run':
                    self.assertEqual(row['originIn768Units'], report['candidateOriginIn768Units'])
            if left['pose'] == right['pose'] == 'run':
                self.assertEqual(left, right)
        with Image.open(folder/'transition_compare.gif') as gif:
            total = 0
            for i in range(gif.n_frames):
                gif.seek(i)
                total += gif.info['duration']
            self.assertEqual(total, 2000)


if __name__ == '__main__':
    unittest.main()

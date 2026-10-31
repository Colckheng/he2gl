"""Regression checks for the two specifically authorized bridge alpha masks."""
import json
import unittest
import numpy as np
from PIL import Image
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from restore_character_assets import ROOT, digest

RECIPES = ROOT / 'tools/right_run_bridge_masks_20260914_v1.json'
OUTPUT = ROOT / 'references/silverwolf/review/right_run_bridge_mask_20260914_v1'
PROBE = ROOT / 'references/silverwolf/review/right_run_bridge_mask_20260914_probe1'


class RunBridgeMasks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.recipes = json.loads(RECIPES.read_text(encoding='utf-8'))

    def test_exact_two_sources_and_no_transform(self):
        self.assertEqual({r['name'] for r in self.recipes},
                         {'push_off_near_masked.png', 'flight_far_lead_masked.png'})
        for r in self.recipes:
            self.assertEqual(digest(ROOT / r['source']), r['sha256'])
            self.assertEqual(digest(OUTPUT / 'sources' / r['name']), r['sha256'])
            self.assertEqual(r['offset'], [0, 0])
            self.assertEqual(r['canvas'], [1254, 1254])
            self.assertEqual(r['exterior_white_band'], 0)
            self.assertEqual(r.get('scale', 1), 1)
            self.assertNotIn('crop', r)

    def test_only_masked_alpha_changes(self):
        for r in self.recipes:
            with self.subTest(pose=r['name']):
                with Image.open(ROOT / r['source']) as im:
                    self.assertEqual(im.mode, 'RGB')
                    source = np.array(im.convert('RGBA'))
                with Image.open(OUTPUT / 'frames' / r['name']) as im:
                    self.assertEqual(im.mode, 'RGBA')
                    frame = np.array(im)
                with Image.open(OUTPUT / 'masks' / r['name']) as im:
                    mask = np.array(im) > 0
                self.assertEqual(source.shape, frame.shape)
                self.assertTrue(np.array_equal(source[:, :, :3], frame[:, :, :3]))
                self.assertTrue(np.array_equal(source[~mask], frame[~mask]))
                self.assertTrue(np.array_equal(frame[:, :, 3] == 0, mask))

    def test_background_voids_and_character_checkpoints(self):
        for r in self.recipes:
            with Image.open(OUTPUT / 'frames' / r['name']) as im:
                alpha = np.array(im)[:, :, 3]
            self.assertEqual(len(r['preserve_points']), 17)
            for x, y in r['seeds']:
                self.assertEqual(alpha[y, x], 0, (r['name'], 'background', x, y))
            for x, y in r['preserve_points']:
                self.assertEqual(alpha[y, x], 255, (r['name'], 'character', x, y))

    def test_probe_correction_is_only_the_enclosed_flight_gap(self):
        name = 'push_off_near_masked.png'
        self.assertEqual(digest(PROBE / 'frames' / name), digest(OUTPUT / 'frames' / name))
        name = 'flight_far_lead_masked.png'
        with Image.open(PROBE / 'frames' / name) as im:
            before = np.array(im)
        with Image.open(OUTPUT / 'frames' / name) as im:
            after = np.array(im)
        changed = np.any(before != after, axis=2)
        self.assertEqual(int(changed.sum()), 9170)
        self.assertTrue(changed[807, 525])
        y, x = np.nonzero(changed)
        self.assertGreaterEqual(int(x.min()), 390)
        self.assertLess(int(x.max()), 600)
        self.assertGreaterEqual(int(y.min()), 720)
        # Full-source review: the wedge tapers to y857 just above the bent knee.
        self.assertLess(int(y.max()), 860)

    def test_saved_inspections_and_recipe_are_traceable(self):
        report = json.loads((OUTPUT / 'report.json').read_text())
        self.assertEqual(report['recipeHash'], digest(RECIPES))
        self.assertEqual(len(report['items']), 2)
        for item in report['items']:
            self.assertEqual(item['outputHash'], digest(OUTPUT / 'frames' / item['name']))
            self.assertEqual(item['maskHash'], digest(OUTPUT / 'masks' / item['name']))
            pose = item['name'].removesuffix('_masked.png')
            inspection = json.loads((OUTPUT / 'inspection' / pose / 'report.json').read_text())
            self.assertEqual(inspection['summary']['failed'], [])
            self.assertEqual(inspection['imageSha256'], item['outputHash'])


if __name__ == '__main__':
    unittest.main()

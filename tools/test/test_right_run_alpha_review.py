"""Four authorized masks and offline schedules; not full art acceptance."""
import json
import unittest
import numpy as np
from PIL import Image, ImageDraw
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from build_right_run_alpha_review import MASK_BATCH, PHASES, RECIPE, transition_pose_at
from restore_character_assets import ROOT, digest, prepare


class RightRunAlphaReview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.recipes = json.loads((ROOT/RECIPE).read_text())
        cls.report = json.loads((ROOT/MASK_BATCH/'report.json').read_text())

    def test_exact_authorized_selection_and_source_integrity(self):
        selection = json.loads((ROOT/'tools/right_run_selected_20260914_v1.json').read_text())
        self.assertEqual(len(self.recipes), 4)
        self.assertEqual([r['source'] for r in self.recipes], [p['selected'] for p in selection['phases']])
        self.assertEqual(self.report['recipeHash'], digest(ROOT/RECIPE))
        for recipe, row in zip(self.recipes, self.report['items']):
            with self.subTest(name=recipe['name']):
                self.assertEqual(digest(ROOT/recipe['source']), recipe['sha256'])
                self.assertEqual(digest(ROOT/MASK_BATCH/'sources'/recipe['name']), recipe['sha256'])
                self.assertEqual(digest(ROOT/MASK_BATCH/'frames'/recipe['name']), row['outputHash'])
                self.assertEqual(digest(ROOT/MASK_BATCH/'masks'/recipe['name']), row['maskHash'])

    def test_all_four_exact_pixels_except_background_alpha(self):
        for recipe in self.recipes:
            with self.subTest(name=recipe['name']):
                with Image.open(ROOT/recipe['source']) as im:
                    self.assertEqual(im.mode, 'RGB')
                    source = np.asarray(im.convert('RGBA'))
                with Image.open(ROOT/MASK_BATCH/'frames'/recipe['name']) as im:
                    self.assertEqual(im.mode, 'RGBA')
                    self.assertEqual(im.size, (1254, 1254))
                    output = np.asarray(im)
                with Image.open(ROOT/MASK_BATCH/'masks'/recipe['name']) as im:
                    mask = np.asarray(im) > 0
                np.testing.assert_array_equal(source[:, :, :3], output[:, :, :3])
                np.testing.assert_array_equal(source[~mask], output[~mask])
                np.testing.assert_array_equal(source[:, :, 3] != output[:, :, 3], mask)
                self.assertTrue(np.all(output[mask, 3] == 0))

    def test_background_and_all_protected_regions(self):
        for recipe in self.recipes:
            with self.subTest(name=recipe['name']), Image.open(ROOT/MASK_BATCH/'frames'/recipe['name']) as image:
                for point in recipe['seeds']:
                    self.assertEqual(image.getpixel(tuple(point))[3], 0)
                for point in recipe['preserve_points']:
                    self.assertEqual(image.getpixel(tuple(point))[3], 255)
                protected = Image.new('1', image.size)
                for polygon in recipe['protect']:
                    ImageDraw.Draw(protected).polygon(polygon, fill=1)
                self.assertTrue(np.all(np.asarray(image)[:, :, 3][np.asarray(protected)] == 255))

    def test_recipe_reproduces_pixels_without_geometric_edits(self):
        for recipe in self.recipes:
            with self.subTest(name=recipe['name']), Image.open(ROOT/recipe['source']) as source:
                generated, mask = prepare(source.convert('RGBA'), recipe)
                with Image.open(ROOT/MASK_BATCH/'frames'/recipe['name']) as saved:
                    self.assertEqual(generated.tobytes(), saved.tobytes())
                with Image.open(ROOT/MASK_BATCH/'masks'/recipe['name']) as saved:
                    self.assertEqual(mask.tobytes(), saved.tobytes())
                self.assertEqual(recipe.get('scale', 1), 1)
                self.assertEqual(recipe['offset'], [0, 0])
                self.assertEqual(recipe['exterior_white_band'], 0)
                self.assertNotIn('crop', recipe)

    def test_four_unique_original_size_outputs_and_hair_voids(self):
        self.assertEqual(tuple(r['name'].replace('_masked.png', '') for r in self.recipes), PHASES)
        self.assertEqual(len({digest(ROOT/MASK_BATCH/'frames'/r['name']) for r in self.recipes}), 4)
        # The plain-white upper loop in passing_a was separately identified by its
        # inner black contour, not inherited from an earlier stance's highlight.
        with Image.open(ROOT/MASK_BATCH/'frames/passing_a_masked.png') as im:
            self.assertEqual(im.getpixel((470, 210))[3], 0)
            self.assertEqual(im.getpixel((548, 234))[3], 255)

    def test_transition_boundaries_and_two_complete_cycles(self):
        for time, expected in {0: 'neutral', 399: 'neutral', 400: 'start', 519: 'start', 520: 'run',
                               1479: 'run', 1480: 'settle', 1599: 'settle', 1600: 'neutral', 1999: 'neutral'}.items():
            self.assertEqual(transition_pose_at(time), expected)
        self.assertEqual(sum(transition_pose_at(t) == 'run' for t in range(2000)), 960)
        for time in [-1, 2000]:
            with self.assertRaises(ValueError):
                transition_pose_at(time)


if __name__ == '__main__':
    unittest.main()

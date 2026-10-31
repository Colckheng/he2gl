"""Regression checks for the explicitly authorized immutable candidate-mask package."""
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


class RightStanceMask(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.recipe=json.loads((ROOT/'tools/right_stance_masks_20260913_v1.json').read_text())[0]
        cls.batch=ROOT/'references/silverwolf/review/right_stance_mask_20260913_v1'
        cls.source=Image.open(ROOT/cls.recipe['source']).convert('RGBA')
        cls.output=Image.open(cls.batch/'frames'/cls.recipe['name']).convert('RGBA')
        cls.mask=np.asarray(Image.open(cls.batch/'masks'/cls.recipe['name']))>0

    def test_pixels_are_exact_except_reviewed_alpha(self):
        a,b=np.asarray(self.source),np.asarray(self.output)
        np.testing.assert_array_equal(a[:,:,:3],b[:,:,:3])
        np.testing.assert_array_equal(a[~self.mask],b[~self.mask])
        np.testing.assert_array_equal(a[:,:,3]!=b[:,:,3],self.mask)
        self.assertTrue(np.all(b[self.mask,3]==0))

    def test_seed_gaps_clear_and_character_checkpoints_remain(self):
        for point in self.recipe['seeds']:self.assertEqual(self.output.getpixel(tuple(point))[3],0)
        for point in self.recipe['preserve_points']:self.assertEqual(self.output.getpixel(tuple(point)),self.source.getpixel(tuple(point)))
        # Ambiguous pale upper-ponytail streak is conservatively retained.
        self.assertEqual(self.output.getpixel((475,210)),self.source.getpixel((475,210)))

    def test_recipe_reproduces_full_size_without_resizing_or_edge_erasure(self):
        expected,mask=prepare(self.source,self.recipe)
        self.assertEqual(expected.size,(1254,1254));self.assertEqual(expected.tobytes(),self.output.tobytes())
        np.testing.assert_array_equal(np.asarray(mask)>0,self.mask)
        self.assertEqual(self.recipe['exterior_white_band'],0)
        self.assertEqual(self.recipe.get('scale',1),1);self.assertEqual(self.recipe['offset'],[0,0])

    def test_source_and_mask_provenance_match_saved_report(self):
        row=json.loads((self.batch/'report.json').read_text())['items'][0]
        self.assertEqual(digest(ROOT/self.recipe['source']),self.recipe['sha256'])
        self.assertEqual(digest(self.batch/'sources'/self.recipe['name']),self.recipe['sha256'])
        self.assertEqual(digest(self.batch/'frames'/self.recipe['name']),row['outputHash'])
        self.assertEqual(digest(self.batch/'masks'/self.recipe['name']),row['maskHash'])


if __name__=='__main__':unittest.main()

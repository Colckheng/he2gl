import unittest
import numpy as np
from PIL import Image, ImageDraw
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from restore_character_assets import prepare


class RestorationSafety(unittest.TestCase):
    def source(self):
        im=Image.new('RGBA',(24,24),(0,0,0,0))
        d=ImageDraw.Draw(im)
        d.rectangle((1,1,22,22),fill=(200,200,200,255))
        d.rectangle((7,7,16,16),fill=(20,20,50,255))
        d.rectangle((9,9,14,14),fill=(230,230,230,255))
        return im

    def recipe(self):
        return {'region':[(0,0),(23,0),(23,23),(0,23)],'seeds':[(2,2)]}

    def test_enclosed_white_costume_and_source_rgb_are_preserved(self):
        im=self.source();before=im.tobytes();out,mask=prepare(im,self.recipe())
        self.assertEqual(im.tobytes(),before)
        self.assertEqual(out.getpixel((12,12)),im.getpixel((12,12)))
        self.assertEqual(out.getpixel((2,2)),(200,200,200,0))
        np.testing.assert_array_equal(np.asarray(out)[:,:,:3],np.asarray(im)[:,:,:3])

    def test_region_bounds_prevent_global_color_deletion(self):
        r=self.recipe();r['region']=[(0,0),(5,0),(5,23),(0,23)]
        out,_=prepare(self.source(),r)
        self.assertEqual(out.getpixel((20,20))[3],255)

    def test_protect_polygon_blocks_background_connected_character(self):
        r=self.recipe();r['protect']=[[(1,1),(4,1),(4,4),(1,4)]];r['seeds']=[(5,2)]
        out,_=prepare(self.source(),r)
        self.assertEqual(out.getpixel((2,2))[3],255)

    def test_checkpoint_prevents_character_erasure(self):
        r=self.recipe();r['preserve_points']=[(2,2)]
        with self.assertRaisesRegex(ValueError,'checkpoint'):prepare(self.source(),r)

    def test_invalid_seed_rejected(self):
        r=self.recipe();r['seeds']=[(8,8)]
        with self.assertRaisesRegex(ValueError,'seed'):prepare(self.source(),r)

    def test_translation_is_exact_and_does_not_clip(self):
        r=self.recipe();r.update(offset=[2,3],canvas=[28,28])
        out,_=prepare(self.source(),r)
        self.assertEqual(out.getpixel((14,15)),self.source().getpixel((12,12)))
        r['offset']=[-10,0]
        with self.assertRaisesRegex(ValueError,'clip'):prepare(self.source(),r)

    def test_fractional_translation_and_wide_edge_band_rejected(self):
        for option in [{'offset':[0.5,0]},{'exterior_white_band':3}]:
            with self.assertRaises(ValueError):prepare(self.source(),dict(self.recipe(),**option))

    def test_retired_lower_body_deletion_is_disabled(self):
        from normalize_silverwolf_action_frames import remove_baked_ground_shadow
        with self.assertRaisesRegex(RuntimeError,'disabled'):remove_baked_ground_shadow(self.source())


if __name__=='__main__':unittest.main()

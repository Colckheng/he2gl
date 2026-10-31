import unittest
from PIL import Image
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from prepare_idle_sprite import prepare


class PrepareIdleTests(unittest.TestCase):
    def test_rejects_rgb_and_opaque_fake_transparency(self):
        for source in [Image.new("RGB", (768, 768)), Image.new("RGBA", (768, 768), "white")]:
            with self.assertRaisesRegex(ValueError, "genuine RGBA"):
                prepare(source)

    def test_preserves_core_and_antialias_but_removes_far_noise(self):
        source = Image.new("RGBA", (768, 768))
        source.putpixel((384, 500), (100, 120, 200, 255))
        source.putpixel((385, 500), (100, 120, 200, 8))
        source.putpixel((10, 10), (255, 0, 0, 8))
        before = source.tobytes()
        output, parameters = prepare(source)
        self.assertEqual(source.tobytes(), before)
        self.assertEqual(output.getpixel((384, 500)), (100, 120, 200, 255))
        self.assertEqual(output.getpixel((385, 500))[3], 8)
        self.assertEqual(output.getpixel((10, 10))[3], 0)
        self.assertEqual(parameters["removed_faint_pixels"], 1)
        self.assertLess(parameters["largest_removed_alpha"], 16)

    def test_whole_canvas_resize_preserves_registration(self):
        source = Image.new("RGBA", (1536, 1536))
        for x in range(900, 1000):
            for y in range(1300, 1400):
                source.putpixel((x, y), (80, 100, 120, 255))
        output, parameters = prepare(source)
        box = output.getchannel("A").point(lambda v: 255 if v >= 128 else 0).getbbox()
        self.assertEqual(output.size, (768, 768))
        self.assertEqual(box, (450, 650, 500, 700))
        self.assertEqual(parameters["translation"], [0, 0])
        self.assertIsNone(parameters["crop"])

    def test_rejects_contour_fit_or_upscaling(self):
        for size in [(768, 900), (384, 384)]:
            with self.assertRaisesRegex(ValueError, "whole square"):
                prepare(Image.new("RGBA", size))


if __name__ == "__main__":
    unittest.main()

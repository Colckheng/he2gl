import json
import tempfile
import unittest
from pathlib import Path
from PIL import Image, ImageDraw, ImageSequence
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

import build_silverwolf_audit_package as audit


class AuditTests(unittest.TestCase):
    def test_existing_output_preserves_manual_notes(self):
        with tempfile.TemporaryDirectory(prefix="silverwolf-audit-test-") as temp:
            out = Path(temp) / "existing"
            audit.reserve_output(out)
            notes = out / "README.md"
            notes.write_text("manual review", encoding="utf-8")
            with self.assertRaises(FileExistsError):
                audit.reserve_output(out)
            self.assertEqual(notes.read_text(encoding="utf-8"), "manual review")

    def test_fixed_canvas_preserves_different_silhouette_sizes(self):
        images = []
        for width in (100, 200):
            image = Image.new("RGBA", (768, 768))
            ImageDraw.Draw(image).rectangle((200, 300, 200 + width, 400), fill="white")
            images.append(audit.fixed_sprite(image))
        self.assertEqual(images[0].size, images[1].size)
        bboxes = [image.getchannel("A").getbbox() for image in images]
        self.assertGreater(bboxes[1][2] - bboxes[1][0], (bboxes[0][2] - bboxes[0][0]) * 1.7)

    def test_four_and_six_frame_samples_share_same_loop_duration(self):
        config = json.loads((audit.ROOT / "public/assets/data/silverwolf_runtime_v1.json").read_text(encoding="utf-8"))
        for count in (4, 6):
            weights = config["frameWeights"][str(count)]
            self.assertEqual(audit.sample(weights, 0, 480, 0.55), audit.sample(weights, 480, 480, 0.55))
            selected = {audit.sample(weights, t, 480, 0.55)[0] for t in range(0, 480, 20)}
            self.assertEqual(selected, set(range(count)))
        with tempfile.TemporaryDirectory(prefix="silverwolf-gif-test-") as temp:
            out = Path(temp) / "sample.gif"
            frames = [Image.new("RGB", (4, 4), (i * 10, 0, 0)) for i in range(24)]
            audit.write_gif(frames, out)
            with Image.open(out) as gif:
                self.assertEqual(sum(frame.info["duration"] for frame in ImageSequence.Iterator(gif)), 480)

    def test_runtime_requires_source_evidence(self):
        with tempfile.TemporaryDirectory(prefix="silverwolf-evidence-test-") as temp:
            with self.assertRaisesRegex(ValueError, "snapshot_manifest"):
                audit.validate_runtime(Path(temp), Path(temp), [])

    def test_unarmed_direction_profile_can_disable_overlay(self):
        config = json.loads((audit.ROOT / "public/assets/data/silverwolf_runtime_v1.json").read_text(encoding="utf-8"))
        frames = [Image.new("RGBA", (768, 768), (255, 0, 0, 255)) for _ in range(6)]
        frames[1] = Image.new("RGBA", (768, 768), (0, 0, 255, 255))
        crisp = audit.sampled_cell(frames, config, "down_right", 72)
        config["bodyAnimationProfiles"] = {}
        config["blendStrength"] = 0.55  # Explicit historical fixture; current runtime is globally crisp.
        legacy = audit.sampled_cell(frames, config, "down_right", 72)
        self.assertEqual(crisp.getpixel((100, 100)), (255, 0, 0, 255))
        self.assertGreater(legacy.getpixel((100, 100))[2], 0)

    def test_missing_runtime_is_not_a_pass(self):
        self.assertEqual(audit.copy_runtime(None, Path("unused"))["status"], "not_supplied")


if __name__ == "__main__":
    unittest.main()

import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from PIL import Image
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from build_idle_pose_review import build, gate, read_sprite


class IdlePoseReviewTests(unittest.TestCase):
    def fixture(self, directory, name, mode="RGBA", size=(768, 768), alpha=255):
        image = Image.new(mode, size)
        color = (100, 110, 120, alpha) if mode == "RGBA" else (100, 110, 120)
        image.paste(color, (200, 200, 400, 400))
        file = directory / name
        image.save(file)
        return file

    def test_rejects_rgb_and_all_opaque_rgba(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            rgb = self.fixture(root, "rgb.png", "RGB")
            opaque = root / "opaque.png"
            Image.new("RGBA", (768, 768), (60, 60, 60, 255)).save(opaque)
            for file in [rgb, opaque]:
                result = gate(read_sprite(file)[1])
                self.assertFalse(result["technicalReady"])
                self.assertFalse(result["limitedPreparationEligible"])

    def test_empty_and_faint_canvas_not_accepted(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for alpha in [0, 5]:
                result = gate(read_sprite(self.fixture(root, f"faint{alpha}.png", alpha=alpha))[1])
                self.assertFalse(result["technicalReady"])
                self.assertFalse(result["limitedPreparationEligible"])

    def test_large_square_is_preparable_not_runtime_ready(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            large = gate(read_sprite(self.fixture(root, "large.png", size=(1254, 1254)))[1])
            self.assertFalse(large["technicalReady"])
            self.assertTrue(large["limitedPreparationEligible"])
            for size in [(384, 384), (768, 900)]:
                result = gate(read_sprite(self.fixture(root, "other.png", size=size))[1])
                self.assertFalse(result["technicalReady"])
                self.assertFalse(result["limitedPreparationEligible"])

    def test_format_pass_never_claims_visual_acceptance(self):
        with tempfile.TemporaryDirectory() as temp:
            result = gate(read_sprite(self.fixture(Path(temp), "base.png"))[1])
            self.assertTrue(result["technicalReady"])
            self.assertFalse(result["visualAccepted"])
            self.assertEqual(result["promotion"], "review-only")

    def test_bundle_preserves_original_bytes_hashes_and_prompts(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            base = self.fixture(root, "base.png")
            candidate = self.fixture(root, "candidate.png", "RGB", (1254, 1254))
            (root / "prompt.md").write_text("Original prompt\n", encoding="utf-8")
            before = [file.read_bytes() for file in [base, candidate]]
            out = root / "review"
            report = build(base, [candidate], out)
            self.assertEqual((out / "base.png").read_bytes(), before[0])
            self.assertEqual((out / "candidate_01.png").read_bytes(), before[1])
            self.assertEqual([file.read_bytes() for file in [base, candidate]], before)
            self.assertEqual((out / "prompt_01.md").read_bytes(), (root / "prompt.md").read_bytes())
            self.assertEqual(report["display"]["gameScale"], .32)
            self.assertFalse(report["runtimeModified"])
            for name, sha in json.loads((out / "bundle_hashes.json").read_text()).items():
                self.assertEqual(hashlib.sha256((out / name).read_bytes()).hexdigest(), sha)
            with self.assertRaises(FileExistsError):
                build(base, [candidate], out)

    def test_bad_base_and_duplicates_fail_before_output_creation(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            base = self.fixture(root, "base.png")
            bad = self.fixture(root, "bad.png", "RGB")
            for first, candidates in [(bad, [base]), (base, [base]), (base, [])]:
                with self.assertRaises(ValueError):
                    build(first, candidates, root / "review")
                self.assertFalse((root / "review").exists())


if __name__ == "__main__":
    unittest.main()

"""Check the HD publication contract without touching production assets."""
import copy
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

import pack_3d_hd as hd
from pack_3d_library import DIRECTIONS, STANCES, InvalidClip, PendingClip


def fixture():
    names = ["run_unarmed", "run_armed_primary", "run_armed_secondary", "run_armed_melee"]
    names += [f"action_{index}" for index in range(43)]
    def clip(name, count):
        return {"path": hd.SOURCE_PREFIX + name + ".png", "count": count,
                "frameSize": 384, "logicalSize": 768, "displayScale": 1.0926829268292684,
                "origin": {"x": .5, "y": .7}, "cycleMs": 480, "weaponFrames": [None] * count}
    base = {"directions": list(DIRECTIONS),
            "clips": {name: {direction: clip(name + "/" + direction, 29 if index == 0 else 19)
                             for direction in DIRECTIONS} for index, name in enumerate(names)},
            "locomotionStops": {}}
    for stance in STANCES:
        base["locomotionStops"][stance] = {
            direction: {**clip("locomotion_stop/" + stance + "/" + direction, 56),
                        "columns": 8, "framesPerVariant": 7,
                        "startingPhases": [i / 8 for i in range(8)], "cycleMs": 120}
            for direction in DIRECTIONS}
    return base


class HDCropTests(unittest.TestCase):
    def write_source(self, source):
        source.mkdir()
        for index in range(2):
            image = Image.new("RGBA", (768, 768))
            image.paste((50 + index, 100, 150, 255), (200, 200, 600, 600))
            image.putpixel((201, 201), (16, 32, 64, 127))
            image.save(source / f"{index:03d}.png")
        (source / "sockets.json").write_text(json.dumps({"indices": [0, 1], "frames": [None, None]}))

    def test_metadata_changes_storage_without_changing_registration(self):
        base = fixture()
        before = copy.deepcopy(base)
        candidate, entries = hd.candidate_manifest(base)
        self.assertEqual(base, before)
        self.assertEqual(len(entries), 408)
        for collection, action, direction, old in entries:
            new = candidate[collection][action][direction]
            self.assertEqual(new["frameSize"] * new["displayScale"], old["frameSize"] * old["displayScale"])
            for field in ("origin", "logicalSize", "cycleMs", "count"):
                self.assertEqual(new[field], old[field])
            self.assertNotIn("packedFrame", new)
            self.assertEqual(new["columns"], 7 if collection == "locomotionStops" else 4)
            self.assertEqual(new["weaponFrames"], [])

    def test_native_rgba_exactly_reconstructs_the_source_canvas(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "source"
            self.write_source(source)
            clip = {"count": 2, "columns": 4, "path": "assets/test.png"}
            record, _ = hd.pack_clip("test/right", clip, source, root / "atlas.png")
            self.assertEqual(record["atlasSize"], [1632, 408])
            self.assertEqual(record["packedFrame"], {"x": 196, "y": 196, "width": 408, "height": 408})
            with Image.open(root / "atlas.png") as atlas:
                for index in range(2):
                    restored = Image.new("RGBA", (768, 768))
                    restored.paste(atlas.crop((index * 408, 0, (index + 1) * 408, 408)), (196, 196))
                    with Image.open(source / f"{index:03d}.png") as original:
                        self.assertEqual(restored.tobytes(), original.tobytes())

    def test_published_hd_can_be_rebuilt_without_scaling_twice(self):
        first, _ = hd.candidate_manifest(fixture())
        rebuilt, _ = hd.candidate_manifest(first)
        self.assertEqual(rebuilt, first)
        self.assertEqual(rebuilt['camera']['frameSize'], 768)
        self.assertEqual(rebuilt['quality'], 'native-hd')

    def test_union_crop_retains_faint_pixels_across_all_frames(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "source"
            self.write_source(source)
            with Image.open(source / "000.png") as image:
                image.putpixel((100, 200), (255, 255, 255, 1))
                image.save(source / "000.png")
            destination = root / "atlas.png"
            record, _ = hd.pack_clip("test", {"count": 2, "columns": 4, "path": "test.png"}, source, destination)
            self.assertEqual(record["packedFrame"], {"x": 96, "y": 196, "width": 508, "height": 408})
            self.assertTrue(record["outsideReferenceBounds"])
            with Image.open(destination) as atlas:
                for index in range(2):
                    restored = Image.new("RGBA", (768, 768))
                    restored.paste(atlas.crop((index * 508, 0, (index + 1) * 508, 408)), (96, 196))
                    with Image.open(source / f"{index:03d}.png") as original:
                        self.assertEqual(restored.tobytes(), original.tobytes())

    def test_visible_canvas_clipping_rejects_without_replacing(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "source"
            self.write_source(source)
            with Image.open(source / "000.png") as image:
                image.putpixel((0, 200), (255, 255, 255, 255))
                image.save(source / "000.png")
            destination = root / "atlas.png"
            destination.write_bytes(b"previous")
            with self.assertRaisesRegex(InvalidClip, "visible pixel margin"):
                hd.pack_clip("test", {"count": 2, "columns": 4, "path": "test.png"}, source, destination)
            self.assertEqual(destination.read_bytes(), b"previous")

    def test_incomplete_frames_never_publish(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "source"
            self.write_source(source)
            (source / "001.png").unlink()
            with self.assertRaises(PendingClip):
                hd.pack_clip("test", {"count": 2, "columns": 4, "path": "test.png"}, source, root / "atlas.png")
            self.assertFalse((root / "atlas.png").exists())


if __name__ == "__main__":
    unittest.main()

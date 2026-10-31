"""Publication invariants for fixed-cell action and phase-matched stop atlases."""
import copy
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image

import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

import pack_3d_library as pack


def action_clip():
    return {"count": 8, "frameSize": 384, "logicalSize": 768,
            "displayScale": 1.0926829268292684, "origin": {"x": 0.5, "y": 0.7},
            "path": "assets/action.png"}


def stop_clip():
    return {**action_clip(), "count": 56, "columns": 8, "framesPerVariant": 7,
            "startingPhases": [index / 8 for index in range(8)], "cycleMs": 120, "path": "assets/stop.png"}


def manifest_fixture():
    actions = ["run_unarmed", "run_armed_primary", "run_armed_secondary", "run_armed_melee"]
    actions += [f"action_{index}" for index in range(43)]
    return {"directions": list(pack.DIRECTIONS), "unrelated": {"keep": True},
            "clips": {action: {direction: action_clip() for direction in pack.DIRECTIONS}
                      for action in actions},
            "locomotionStops": {stance: {direction: stop_clip() for direction in pack.DIRECTIONS}
                                for stance in pack.STANCES}}


class PackLibraryTests(unittest.TestCase):
    def write_frames(self, directory, count):
        directory.mkdir(parents=True, exist_ok=True)
        for index in range(count):
            frame = Image.new("RGBA", (384, 384))
            frame.paste((index + 1, 80, 160, 255), (100, 20, 240, 340))
            frame.save(directory / f"{index:03d}.png")
        (directory / "sockets.json").write_text(json.dumps({
            "indices": list(range(count)), "frames": [{"frame": index} for index in range(count)]
        }), encoding="utf-8")

    def test_fixed_cells_preserve_all_pixels_and_frame_order(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            for clip in (action_clip(), stop_clip()):
                columns = clip.get("columns", 4)
                source = root / str(columns)
                self.write_frames(source, clip["count"])
                before = {path.name: hashlib.sha256(path.read_bytes()).hexdigest()
                          for path in source.glob("*.png")}
                destination = root / f"atlas_{columns}.png"
                record, sockets = pack.pack_clip("test", "right", clip, source, destination)
                self.assertEqual(record["columns"], columns)
                self.assertEqual(len(sockets), clip["count"])
                with Image.open(destination) as atlas:
                    self.assertEqual(atlas.size, (columns * 384, ((clip["count"] + columns - 1) // columns) * 384))
                    for index in range(clip["count"]):
                        x, y = (index % columns) * 384, (index // columns) * 384
                        with Image.open(source / f"{index:03d}.png") as frame:
                            self.assertEqual(atlas.crop((x, y, x+384, y+384)).tobytes(), frame.tobytes())
                self.assertEqual(before, {path.name: hashlib.sha256(path.read_bytes()).hexdigest()
                                          for path in source.glob("*.png")})

    def test_columns_invalidate_cache_and_legacy_key_stays_available(self):
        with tempfile.TemporaryDirectory() as temporary:
            source = Path(temporary)
            clip = action_clip()
            self.write_frames(source, clip["count"])
            four = pack.source_state(source, clip)[1]
            eight = pack.source_state(source, {**clip, "columns": 8})[1]
            self.assertNotEqual(four, eight)
            self.assertNotEqual(four, pack.source_state(source, clip, legacy=True)[1])

    def test_partial_render_never_publishes(self):
        with tempfile.TemporaryDirectory() as temporary:
            source = Path(temporary) / "frames"
            clip = stop_clip()
            self.write_frames(source, clip["count"])
            (source / "055.png").unlink()
            destination = Path(temporary) / "atlas.png"
            with self.assertRaises(pack.PendingClip):
                pack.pack_clip("unarmed", "right", clip, source, destination)
            self.assertFalse(destination.exists())

    def test_clipped_frame_rejected_without_replacing_atlas(self):
        with tempfile.TemporaryDirectory() as temporary:
            source = Path(temporary) / "frames"
            clip = action_clip()
            self.write_frames(source, clip["count"])
            with Image.open(source / "000.png") as frame:
                frame.putpixel((0, 100), (255, 255, 255, 255))
                frame.save(source / "000.png")
            destination = Path(temporary) / "atlas.png"
            destination.write_bytes(b"previous atlas")
            with self.assertRaisesRegex(pack.InvalidClip, "CLIPPING"):
                pack.pack_clip("test", "right", clip, source, destination)
            self.assertEqual(destination.read_bytes(), b"previous atlas")

    def test_coverage_and_stop_registration(self):
        manifest = manifest_fixture()
        entries, errors = pack.manifest_entries(manifest)
        self.assertEqual(len(entries), 408)
        self.assertEqual(errors, {})
        missing = copy.deepcopy(manifest)
        missing.pop("locomotionStops")
        self.assertIn("manifest/stances", pack.manifest_entries(missing)[1])
        missing = copy.deepcopy(manifest)
        missing["clips"]["run_unarmed"].pop("up")
        self.assertIn("manifest/clips/run_unarmed", pack.manifest_entries(missing)[1])
        altered = copy.deepcopy(manifest)
        altered["locomotionStops"]["primary"]["right"]["displayScale"] = 1
        self.assertIn("manifest/locomotionStops/primary/right", pack.manifest_entries(altered)[1])

    def test_socket_merge_preserves_both_collections_and_other_fields(self):
        with tempfile.TemporaryDirectory() as temporary:
            manifest_path = Path(temporary) / "manifest.json"
            javascript_path = manifest_path.with_suffix(".js")
            manifest = manifest_fixture()
            manifest["clips"]["run_unarmed"]["up"]["weaponFrames"] = [{"preserve": True}]
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
            updates = {("clips", "run_unarmed", "right"): [None],
                       ("locomotionStops", "primary", "down"): [{"x": 150}]}
            with patch.object(pack, "MANIFEST", manifest_path), patch.object(pack, "JAVASCRIPT", javascript_path):
                pack.publish_manifest(updates)
            result = json.loads(manifest_path.read_text(encoding="utf-8"))
            self.assertEqual(result["unrelated"], {"keep": True})
            self.assertEqual(result["clips"]["run_unarmed"]["up"]["weaponFrames"], [{"preserve": True}])
            self.assertEqual(result["clips"]["run_unarmed"]["right"]["weaponFrames"], [None])
            self.assertEqual(result["locomotionStops"]["primary"]["down"]["weaponFrames"], [{"x": 150}])
            self.assertEqual(javascript_path.read_bytes(), b"globalThis.SILVERWOLF_3D_ACTIONS=" + pack.json_bytes(result) + b";\n")

    def test_completion_requires_stop_library_and_reports_separate_totals(self):
        def pack_stub(action, direction, clip, directory, destination, collection):
            return {"action": action, "direction": direction, "collection": collection,
                    "count": clip["count"], "bytes": 123, "sha256": "tested", "columns": clip.get("columns", 4)}, []

        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            manifest_path = root / "manifest.json"
            manifest = manifest_fixture()
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
            with patch.object(pack, "MANIFEST", manifest_path), \
                    patch.object(pack, "JAVASCRIPT", root / "manifest.js"), \
                    patch.object(pack, "PUBLIC", root), patch.object(pack, "WORK", root), \
                    patch.object(pack, "REPORT", root / "report.json"), \
                    patch.object(pack, "source_state", return_value=([root / "sockets.json"], "unchanged")), \
                    patch.object(pack, "read_sockets", return_value=[]), \
                    patch.object(pack, "pack_clip", side_effect=pack_stub), patch("builtins.print"):
                report = pack.scan({})
                self.assertTrue(report["complete"])
                self.assertEqual(report["expectedClips"], 408)
                self.assertEqual(report["actionClips"], {"expected": 376, "valid": 376})
                self.assertEqual(report["stopClips"], {"expected": 32, "valid": 32})
                self.assertEqual(report["frameCounts"], {"actions": 3008, "locomotionStops": 1792})
                manifest.pop("locomotionStops")
                manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
                report = pack.scan({})
                self.assertFalse(report["complete"])
                self.assertEqual(report["validClips"], 376)
                self.assertEqual(report["expectedClips"], 408)


if __name__ == "__main__":
    unittest.main()

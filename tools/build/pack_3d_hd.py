"""Validate native 768 renders and pack trimmed HD atlases.

The public manifest is never changed here. Only after all 408 clips and 9016
native frames pass is the candidate written to animation_hd_v1/manifest.json.
Each clip retains exact RGBA pixels inside its fixed union of nonzero alpha,
plus four pixels of padding. All frames of the clip share that rectangle. The
runtime restores the 768-pixel source canvas from packedFrame metadata.

  python tools/pack_3d_hd.py --available
  python tools/pack_3d_hd.py --complete
"""
import argparse
import copy
import hashlib
import io
import json
import math
from pathlib import Path
from datetime import datetime, timezone

from PIL import Image

import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from pack_3d_library import (ROOT, PUBLIC, ALPHA_THRESHOLD, MIN_MARGIN,
                             InvalidClip, PendingClip, atomic_bytes, json_bytes,
                             manifest_entries, read_sockets)


BASE_MANIFEST = PUBLIC / "assets/data/silverwolf_3d_actions.json"
WORK = ROOT / "references/silverwolf/model3d/animation_hd_v1"
REPORT = WORK / "atlas_validation.json"
CANDIDATE = WORK / "manifest.json"
SIZE = 768
PADDING = 4
CROP_MODE = "clip-alpha-union-v1"
REFERENCE_BOUNDS = (112, 156, 656, 668)
EXPECTED_CLIPS = 408
EXPECTED_FRAMES = 9016
SOURCE_PREFIX = "assets/sprites/silverwolf/3d_v2/"
TARGET_PREFIX = "assets/sprites/silverwolf/3d_hd_v1/"


def candidate_manifest(base):
    """Change storage resolution only; preserve gameplay registration/timing."""
    # Repacking a published HD library is supported without first downgrading
    # the live manifest. Normalize a private copy for the legacy coverage check.
    base = copy.deepcopy(base)
    for collection in ('clips', 'locomotionStops'):
        for directions in base.get(collection, {}).values():
            for clip in directions.values():
                if clip.get('frameSize') == SIZE and clip.get('path', '').startswith(TARGET_PREFIX):
                    clip['path'] = SOURCE_PREFIX + clip['path'][len(TARGET_PREFIX):]
                    clip['frameSize'] = 384
                    clip['displayScale'] *= 2
                    clip['columns'] = 8 if collection == 'locomotionStops' else 4
                    clip.pop('packedFrame', None)
    entries, errors = manifest_entries(base)
    if errors:
        raise InvalidClip("base manifest is incomplete: " + json.dumps(errors))
    if len(entries) != EXPECTED_CLIPS or sum(c[3]["count"] for c in entries) != EXPECTED_FRAMES:
        raise InvalidClip("base manifest must contain 408 clips and 9016 frames")
    candidate = copy.deepcopy(base)
    candidate.setdefault('camera', {})['frameSize'] = SIZE
    candidate['quality'] = 'native-hd'
    for collection, action, direction, source in entries:
        clip = candidate[collection][action][direction]
        if not source["path"].startswith(SOURCE_PREFIX):
            raise InvalidClip(f"unexpected base path: {source['path']}")
        if source["frameSize"] != 384 or source.get("logicalSize") != SIZE:
            raise InvalidClip("base source must be 384 pixels on a logical 768 canvas")
        clip["path"] = TARGET_PREFIX + source["path"][len(SOURCE_PREFIX):]
        clip["frameSize"] = SIZE
        clip["displayScale"] = source["displayScale"] / 2
        clip.pop("packedFrame", None)
        clip["columns"] = 7 if collection == "locomotionStops" else 4
        # HD sockets are merged only from completed HD renders, never inherited.
        clip["weaponFrames"] = []
    return candidate, entries


def source_state(directory, clip):
    paths = [directory / "sockets.json"]
    paths += [directory / f"{index:03d}.png" for index in range(clip["count"])]
    try:
        metadata = [(p.name, p.stat().st_mtime_ns, p.stat().st_size) for p in paths]
    except FileNotFoundError:
        raise PendingClip("missing HD frames or sockets.json") from None
    state = {"files": metadata, "frameSize": SIZE, "cropMode": CROP_MODE,
             "cropPadding": PADDING,
             "count": clip["count"], "columns": clip["columns"],
             "path": clip["path"], "threshold": ALPHA_THRESHOLD,
             "margin": MIN_MARGIN}
    return paths, hashlib.sha256(json_bytes(state)).hexdigest()


def pack_clip(key, clip, directory, destination):
    paths, fingerprint = source_state(directory, clip)
    sockets = read_sockets(paths[0], clip["count"])
    columns = clip["columns"]
    rows = math.ceil(clip["count"] / columns)
    records = []
    frame_data = []
    union = [SIZE, SIZE, 0, 0]
    for index, path in enumerate(paths[1:]):
        data = path.read_bytes()
        try:
            with Image.open(io.BytesIO(data)) as source:
                if source.format != "PNG" or source.mode != "RGBA" or source.size != (SIZE, SIZE):
                    raise InvalidClip(f"frame {index:03d}: expected native 768 PNG RGBA; "
                                      f"got {source.format} {source.mode} {source.size}")
                source.load()
                alpha = source.getchannel("A")
                bounds = alpha.point(lambda value: 255 if value > ALPHA_THRESHOLD else 0).getbbox()
                if bounds is None:
                    raise InvalidClip(f"frame {index:03d}: empty effective alpha")
                all_alpha = alpha.getbbox()
                for dimension in (0, 1):
                    union[dimension] = min(union[dimension], all_alpha[dimension])
                    union[dimension + 2] = max(union[dimension + 2], all_alpha[dimension + 2])
                records.append({"index": index, "bounds": list(bounds),
                                "nonzeroAlphaBounds": list(all_alpha),
                                "sha256": hashlib.sha256(data).hexdigest()})
                frame_data.append(data)
        except (OSError, SyntaxError) as error:
            raise InvalidClip(f"frame {index:03d}: invalid native PNG: {error}") from error
    x, y = max(0, union[0] - PADDING), max(0, union[1] - PADDING)
    right, bottom = min(SIZE, union[2] + PADDING), min(SIZE, union[3] + PADDING)
    width, height = right - x, bottom - y
    crop_box = (x, y, right, bottom)
    packed_frame = {"x": x, "y": y, "width": width, "height": height}
    atlas_size = (columns * width, rows * height)
    if max(atlas_size) > 4096:
        raise InvalidClip(f"fixed clip crop {crop_box} creates atlas {atlas_size}, "
                          "exceeding 4096; no pixel resizing performed")
    atlas = Image.new("RGBA", atlas_size)
    for index, data in enumerate(frame_data):
        record = records[index]
        left, top, frame_right, frame_bottom = record["bounds"]
        margins = {"left": left - x, "top": top - y,
                   "right": right - frame_right, "bottom": bottom - frame_bottom}
        if any(value < MIN_MARGIN for value in margins.values()):
            raise InvalidClip(f"frame {index:03d}: visible pixel margin below {MIN_MARGIN}: {margins}")
        with Image.open(io.BytesIO(data)) as source:
            crop = source.crop(crop_box)
            # Plain paste retains exact straight RGBA, including transparent RGB.
            atlas.paste(crop, ((index % columns) * width, (index // columns) * height))
            record["packedPixelsSha256"] = hashlib.sha256(crop.tobytes()).hexdigest()
            record["margins"] = margins
    if source_state(directory, clip)[1] != fingerprint:
        raise PendingClip("HD source changed during packing")
    encoded = io.BytesIO()
    atlas.save(encoded, format="PNG", compress_level=6)
    atlas.close()
    atlas_bytes = encoded.getvalue()
    if not destination.exists() or destination.read_bytes() != atlas_bytes:
        atomic_bytes(destination, atlas_bytes)
    outside_reference = (union[0] < REFERENCE_BOUNDS[0] or union[1] < REFERENCE_BOUNDS[1]
                         or union[2] > REFERENCE_BOUNDS[2] or union[3] > REFERENCE_BOUNDS[3])
    return {"clip": key, "status": "valid", "sourceFingerprint": fingerprint,
            "path": clip["path"], "count": clip["count"], "frameSize": SIZE,
            "packedFrame": packed_frame, "unionAlphaBounds": union,
            "outsideReferenceBounds": outside_reference,
            "columns": columns, "rows": rows,
            "atlasSize": list(atlas_size), "bytes": len(atlas_bytes),
            "sha256": hashlib.sha256(atlas_bytes).hexdigest(), "frames": records}, sockets


def load_report():
    try:
        return json.loads(REPORT.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"clips": {}}


def scan(force=False):
    base = json.loads(BASE_MANIFEST.read_text(encoding="utf-8"))
    candidate, entries = candidate_manifest(base)
    previous = load_report()
    records, pending, errors = {}, [], {}
    packed = cached = 0
    for collection, action, direction, _ in entries:
        key = f"{action}/{direction}" if collection == "clips" else f"locomotion_stop/{action}/{direction}"
        clip = candidate[collection][action][direction]
        source = WORK / "frames" / key
        destination = (PUBLIC / clip["path"]).resolve()
        if not destination.is_relative_to((PUBLIC / TARGET_PREFIX).resolve()):
            raise InvalidClip(f"{key}: destination is outside the HD asset directory")
        try:
            paths, fingerprint = source_state(source, clip)
            sockets = read_sockets(paths[0], clip["count"])
            old = previous.get("clips", {}).get(key)
            if (not force and old and old.get("sourceFingerprint") == fingerprint
                    and destination.exists() and destination.stat().st_size == old.get("bytes")
                    and hashlib.sha256(destination.read_bytes()).hexdigest() == old.get("sha256")):
                records[key] = old
                cached += 1
            else:
                records[key], sockets = pack_clip(key, clip, source, destination)
                packed += 1
                print(f"HD_PACKED {key} {clip['count']} native frames", flush=True)
            clip["weaponFrames"] = sockets
            clip["packedFrame"] = records[key]["packedFrame"]
        except PendingClip as error:
            pending.append({"clip": key, "reason": str(error)})
        except (InvalidClip, OSError) as error:
            errors[key] = {"clip": key, "message": str(error)}
            print(f"HD_PACK_ERROR {key}: {error}", flush=True)
    frame_count = sum(record["count"] for record in records.values())
    complete = len(records) == EXPECTED_CLIPS and frame_count == EXPECTED_FRAMES and not errors
    digest = hashlib.sha256()
    for key in sorted(records):
        digest.update((key + ":" + records[key]["sha256"] + "\n").encode("utf-8"))
    stops = {key: value for key, value in records.items() if key.startswith("locomotion_stop/")}
    report = {"version": 1, "updatedAt": datetime.now(timezone.utc).isoformat(),
              "expectedClips": EXPECTED_CLIPS, "expectedFrames": EXPECTED_FRAMES,
              "validClips": len(records), "validFrames": frame_count,
              "actionClips": {"expected": 376, "valid": len(records) - len(stops)},
              "stopClips": {"expected": 32, "valid": len(stops)},
              "frameCounts": {"actions": frame_count - sum(c["count"] for c in stops.values()),
                              "locomotionStops": sum(c["count"] for c in stops.values())},
              "nativeFrameSize": SIZE, "logicalCanvas": SIZE,
              "cropMode": CROP_MODE, "cropPadding": PADDING,
              "referenceBounds": list(REFERENCE_BOUNDS),
              "outsideReferenceBounds": [key for key, record in records.items()
                                          if record.get("outsideReferenceBounds")],
              "alphaThreshold": ALPHA_THRESHOLD, "minimumMargin": MIN_MARGIN,
              "atlasColumns": {"actions": 4, "locomotionStops": 7},
              "totalAtlasBytes": sum(record["bytes"] for record in records.values()),
              "librarySha256": digest.hexdigest(), "complete": complete,
              "clips": records, "pending": pending, "errors": errors}
    if complete:
        payload = json_bytes(candidate)
        atomic_bytes(CANDIDATE, payload)
        report["candidateManifestSha256"] = hashlib.sha256(payload).hexdigest()
    atomic_bytes(REPORT, json_bytes(report))
    print(f"HD_PACK_STATUS valid={len(records)}/{EXPECTED_CLIPS} frames={frame_count} "
          f"packed={packed} cached={cached} pending={len(pending)} errors={len(errors)} "
          f"complete={complete}", flush=True)
    if complete:
        print(f"HD_PACK_COMPLETE candidate={CANDIDATE} sha256={digest.hexdigest()}", flush=True)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--available", action="store_true", help="pack completed HD clips only")
    mode.add_argument("--complete", action="store_true", help="require all native HD renders and validate every PNG")
    options = parser.parse_args()
    report = scan(force=options.complete)
    return int(bool(report["errors"] or (options.complete and not report["complete"])))


if __name__ == "__main__":
    raise SystemExit(main())

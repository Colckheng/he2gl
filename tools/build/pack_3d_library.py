"""Validate Blender frame clips and publish lossless, fixed-cell PNG atlases.

Run with the host Python/Pillow, not Blender:
  python tools/pack_3d_library.py --available
  python tools/pack_3d_library.py --watch 5
  python tools/pack_3d_library.py --complete

The watch exits once all action and locomotion-stop clips are validated. A sockets file
is the render-completion marker; partial review renders are never published.
"""
import argparse
import hashlib
import io
import json
import math
import os
from pathlib import Path
import tempfile
import time
from datetime import datetime, timezone

from PIL import Image


ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "public"
WORK = ROOT / "references/silverwolf/model3d/animation_v2"
MANIFEST = PUBLIC / "assets/data/silverwolf_3d_actions.json"
JAVASCRIPT = MANIFEST.with_suffix(".js")
REPORT = WORK / "atlas_validation.json"
EXPECTED_ACTIONS = 47
DIRECTIONS = ("right", "up_right", "up", "up_left", "left", "down_left", "down", "down_right")
STANCES = ("unarmed", "primary", "secondary", "melee")
ALPHA_THRESHOLD = 8
MIN_MARGIN = 2


class PendingClip(Exception):
    """A render has not yet produced its complete frame/socket set."""


class InvalidClip(Exception):
    """Completed render output failed an explicit publication invariant."""


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"),
                      allow_nan=False).encode("utf-8")


def atomic_bytes(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, prefix="." + path.name,
                                         suffix=".tmp", delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        if temporary is not None and temporary.exists():
            temporary.unlink()


def clip_layout(clip):
    count, size, columns = clip["count"], clip["frameSize"], clip.get("columns", 4)
    if type(count) is not int or count <= 0:
        raise InvalidClip("count must be a positive integer")
    if size != 384:
        raise InvalidClip(f"frameSize is {size}, expected the fixed 384-pixel canvas")
    if type(columns) is not int or columns not in (4, 8):
        raise InvalidClip("columns must be 4 or 8")
    return count, size, columns


def source_state(directory, clip, legacy=False):
    clip_layout(clip)
    count = clip["count"]
    paths = [directory / "sockets.json"]
    paths += [directory / f"{index:03d}.png" for index in range(count)]
    try:
        metadata = [(p.name, p.stat().st_mtime_ns, p.stat().st_size) for p in paths]
    except FileNotFoundError:
        raise PendingClip("missing frames or sockets.json") from None
    # Clip layout is part of the cache key, so a manifest change invalidates it.
    state = {
        "files": metadata, "count": count, "frameSize": clip["frameSize"],
        "path": clip["path"], "threshold": ALPHA_THRESHOLD, "margin": MIN_MARGIN,
    }
    if not legacy:
        state["columns"] = clip.get("columns", 4)
    fingerprint = hashlib.sha256(json_bytes(state)).hexdigest()
    return paths, fingerprint


def read_sockets(path, count):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, json.JSONDecodeError):
        raise PendingClip("sockets.json not yet readable") from None
    if not isinstance(data, dict):
        raise InvalidClip("sockets.json must be an object")
    if data.get("indices") != list(range(count)):
        raise PendingClip("socket indices are not the complete 0..count-1 sequence")
    frames = data.get("frames")
    if not isinstance(frames, list) or len(frames) != count:
        raise InvalidClip(f"sockets.json frames must contain {count} entries")
    if any(value is not None and not isinstance(value, dict) for value in frames):
        raise InvalidClip("socket frames must be objects or null")
    return frames


def pack_clip(action, direction, clip, directory, destination, collection="clips"):
    paths, fingerprint = source_state(directory, clip)
    count, size, columns = clip_layout(clip)
    sockets = read_sockets(paths[0], count)
    rows = math.ceil(count / columns)
    atlas = Image.new("RGBA", (columns * size, rows * size))
    frame_records = []
    for index, path in enumerate(paths[1:]):
        data = path.read_bytes()
        try:
            with Image.open(io.BytesIO(data)) as source:
                if source.format != "PNG" or source.mode != "RGBA":
                    raise InvalidClip(f"frame {index:03d}: expected PNG RGBA; "
                                      f"got {source.format} {source.mode}")
                if source.size != (size, size):
                    raise InvalidClip(f"frame {index:03d}: size {source.size}, "
                                      f"expected {(size, size)}")
                source.load()
                alpha = source.getchannel("A")
                effective = alpha.point(lambda value: 255 if value > ALPHA_THRESHOLD else 0)
                bounds = effective.getbbox()
                if bounds is None:
                    raise InvalidClip(f"frame {index:03d}: empty effective alpha")
                left, top, right, bottom = bounds
                margins = {"left": left, "top": top,
                           "right": size-right, "bottom": size-bottom}
                clipped = {edge: value for edge, value in margins.items() if value < MIN_MARGIN}
                if clipped:
                    detail = ", ".join(f"{edge}={value}px" for edge,value in clipped.items())
                    raise InvalidClip(f"frame {index:03d}: CLIPPING {detail}; "
                                      f"alpha>{ALPHA_THRESHOLD} bounds={bounds}; "
                                      f"required margin {MIN_MARGIN}px; no resizing performed")
                # No crop, trim, rescale, or alpha-mask paste: retain exact RGBA.
                atlas.paste(source, ((index % columns)*size, (index // columns)*size))
                frame_records.append({"index": index, "bounds": list(bounds),
                                      "margins": margins,
                                      "sha256": hashlib.sha256(data).hexdigest()})
        except (OSError, SyntaxError) as error:
            raise InvalidClip(f"frame {index:03d}: invalid PNG: {error}") from error
    # Do not publish an atlas assembled while a renderer was replacing a clip.
    if source_state(directory, clip)[1] != fingerprint:
        raise PendingClip("source changed during packing")
    encoded = io.BytesIO()
    atlas.save(encoded, format="PNG", compress_level=6)
    atlas.close()
    atlas_bytes = encoded.getvalue()
    # A full validation should not change an already identical published file.
    if not destination.exists() or destination.read_bytes() != atlas_bytes:
        atomic_bytes(destination, atlas_bytes)
    record = {
        "action": action, "direction": direction, "status": "valid",
        "collection": collection,
        "sourceFingerprint": fingerprint, "path": clip["path"],
        "count": count, "frameSize": size, "columns": columns, "rows": rows,
        "atlasSize": [columns*size, rows*size], "bytes": len(atlas_bytes),
        "sha256": hashlib.sha256(atlas_bytes).hexdigest(), "frames": frame_records,
    }
    return record, sockets


def publish_manifest(updates):
    # Read again at commit time, preserving unrelated fields and every previous
    # socket array; the manifest generator is intentionally never called here.
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    changed = False
    for (collection, action, direction), sockets in updates.items():
        clip = manifest[collection][action][direction]
        if clip.get("weaponFrames") != sockets:
            clip["weaponFrames"] = sockets
            changed = True
    payload = json_bytes(manifest)
    javascript = b"globalThis.SILVERWOLF_3D_ACTIONS=" + payload + b";\n"
    # Each public file is replaced in one operation, never truncated in place.
    if changed:
        atomic_bytes(MANIFEST, payload)
    if changed or not JAVASCRIPT.exists() or JAVASCRIPT.read_bytes() != javascript:
        atomic_bytes(JAVASCRIPT, javascript)


def load_report():
    try:
        return json.loads(REPORT.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"clips": {}, "errors": {}}


def manifest_entries(manifest):
    """Enumerate both collections and diagnose missing directional coverage."""
    entries, errors = [], {}

    def error(key, message):
        key = "manifest/" + key
        errors[key] = {"clip": key, "message": message}

    if set(manifest.get("directions", [])) != set(DIRECTIONS) or len(manifest.get("directions", [])) != 8:
        error("directions", "manifest directions must contain each of the 8 directions exactly once")
    actions = manifest.get("clips", {})
    stops = manifest.get("locomotionStops", {})
    if len(actions) != EXPECTED_ACTIONS:
        error("actions", f"expected {EXPECTED_ACTIONS} actions, found {len(actions)}")
    if set(stops) != set(STANCES):
        error("stances", f"locomotionStops must contain exactly {', '.join(STANCES)}")
    for collection, groups in (("clips", actions), ("locomotionStops", stops)):
        for action, directions in groups.items():
            if set(directions) != set(DIRECTIONS):
                error(f"{collection}/{action}", "must contain all 8 directions exactly once")
            for direction, clip in directions.items():
                entries.append((collection, action, direction, clip))
                columns = clip.get("columns", 4)
                if collection == "clips" and columns != 4:
                    error(f"{collection}/{action}/{direction}", "action atlas must retain 4 columns")
                if collection == "locomotionStops":
                    required = {"columns": 8, "count": 56, "framesPerVariant": 7,
                                "startingPhases": [index / 8 for index in range(8)],
                                "cycleMs": 120, "frameSize": 384}
                    wrong = {name: clip.get(name) for name, value in required.items() if clip.get(name) != value}
                    run_name = "run_unarmed" if action == "unarmed" else "run_armed_" + action
                    run = actions.get(run_name, {}).get(direction)
                    if wrong:
                        error(f"{collection}/{action}/{direction}", f"invalid stop layout/timing: {wrong}")
                    elif not run or any(clip.get(field) != run.get(field)
                                        for field in ("origin", "displayScale", "logicalSize", "frameSize")):
                        error(f"{collection}/{action}/{direction}", "stop must retain the run clip's origin and scale")
    return entries, errors


def scan(previous, force=False):
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    entries, errors = manifest_entries(manifest)
    expected_actions = EXPECTED_ACTIONS * len(DIRECTIONS)
    expected_stops = len(STANCES) * len(DIRECTIONS)
    expected_clips = expected_actions + expected_stops
    records, updates, pending = {}, {}, []
    packed = cached = 0
    previous_errors = previous.get("errors", {})
    for collection, action, direction, clip in entries:
        key = f"{action}/{direction}" if collection == "clips" else f"locomotion_stop/{action}/{direction}"
        if f"manifest/{collection}/{action}/{direction}" in errors:
            continue
        directory = WORK / "frames" / key
        destination = (PUBLIC / clip["path"]).resolve()
        if not destination.is_relative_to(PUBLIC.resolve()):
            raise InvalidClip(f"{key}: atlas destination is outside public")
        fingerprint = None
        try:
            paths, fingerprint = source_state(directory, clip)
            sockets = read_sockets(paths[0], clip["count"])
            old = previous.get("clips", {}).get(key)
            # Upgrade the old 4-column cache without rewriting unchanged atlases.
            if (not force and old and previous.get("version", 1) < 2
                    and collection == "clips" and clip.get("columns", 4) == old.get("columns") == 4
                    and old.get("sourceFingerprint") == source_state(directory, clip, legacy=True)[1]):
                old = {**old, "sourceFingerprint": fingerprint, "collection": collection}
            if (not force and old and old.get("sourceFingerprint") == fingerprint
                    and destination.exists() and destination.stat().st_size == old.get("bytes")):
                records[key] = old
                updates[(collection, action, direction)] = sockets
                cached += 1
                continue
            failure = previous_errors.get(key)
            if not force and failure and failure.get("sourceFingerprint") == fingerprint:
                errors[key] = failure
                continue
            record, sockets = pack_clip(action, direction, clip, directory, destination, collection)
            records[key] = record
            updates[(collection, action, direction)] = sockets
            packed += 1
            print(f"PACKED {key} {clip['count']} frames", flush=True)
        except PendingClip as error:
            pending.append({"clip": key, "reason": str(error)})
        except (InvalidClip, OSError) as error:
            failure = {"clip": key, "sourceFingerprint": fingerprint, "message": str(error)}
            errors[key] = failure
            if failure != previous_errors.get(key):
                print(f"PACK_ERROR {key}: {error}", flush=True)
    if updates:
        publish_manifest(updates)
    digest = hashlib.sha256()
    for key in sorted(records):
        digest.update((key + ":" + records[key]["sha256"] + "\n").encode("utf-8"))
    action_records = [record for key, record in records.items() if not key.startswith("locomotion_stop/")]
    stop_records = [record for key, record in records.items() if key.startswith("locomotion_stop/")]
    complete = len(entries) == expected_clips and len(records) == expected_clips and not errors
    report = {
        "version": 2, "expectedClips": expected_clips, "manifestClips": len(entries),
        "validClips": len(records), "validFrames": sum(r["count"] for r in records.values()),
        "actionClips": {"expected": expected_actions, "valid": len(action_records)},
        "stopClips": {"expected": expected_stops, "valid": len(stop_records)},
        "frameCounts": {"actions": sum(r["count"] for r in action_records),
                        "locomotionStops": sum(r["count"] for r in stop_records)},
        "complete": complete, "alphaThreshold": ALPHA_THRESHOLD,
        "minimumMargin": MIN_MARGIN, "atlasColumns": {"actions": 4, "locomotionStops": 8},
        "totalAtlasBytes": sum(r["bytes"] for r in records.values()),
        "librarySha256": digest.hexdigest(), "clips": records,
        "pending": pending, "errors": errors,
    }
    comparison = {k:v for k,v in previous.items() if k != "updatedAt"}
    if report != comparison:
        report["updatedAt"] = datetime.now(timezone.utc).isoformat()
        atomic_bytes(REPORT, json_bytes(report))
    else:
        report = previous
    signature = (len(records), len(pending), len(errors), len(entries))
    old_signature = (previous.get("validClips"), len(previous.get("pending", [])),
                     len(previous_errors), previous.get("manifestClips"))
    if packed or signature != old_signature:
        print(f"PACK_STATUS valid={len(records)}/{expected_clips} "
              f"packed={packed} cached={cached} pending={len(pending)} "
              f"errors={len(errors)} complete={complete}", flush=True)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--available", action="store_true", help="pack completed clips, skip unfinished ones")
    mode.add_argument("--complete", action="store_true", help="require all action and stop clips and revalidate every PNG")
    parser.add_argument("--watch", nargs="?", const=5.0, type=float, metavar="SECONDS",
                        help="poll at this interval (default 5), exiting when all clips pass")
    options = parser.parse_args()
    if options.watch is not None and options.watch <= 0:
        parser.error("watch interval must be positive")
    previous = load_report()
    while True:
        report = scan(previous, force=options.complete and options.watch is None)
        previous = report
        if report["complete"]:
            print(f"PACK_COMPLETE {report['validClips']} clips {report['validFrames']} frames "
                  f"sha256={report['librarySha256']}", flush=True)
            return 0
        if options.watch is None:
            if report["errors"] or options.complete:
                print(f"PACK_INCOMPLETE valid={report['validClips']} "
                      f"pending={len(report['pending'])} errors={len(report['errors'])}", flush=True)
                return 1
            return 0
        time.sleep(options.watch)


if __name__ == "__main__":
    raise SystemExit(main())

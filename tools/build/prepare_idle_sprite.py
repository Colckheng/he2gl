"""User-authorized low-alpha noise cleanup + whole-square-canvas downsampling only."""
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from inspect_sprite_alpha import inspect


def prepare(source, size=768, core_alpha=16, edge_radius=2):
    if source.mode != "RGBA" or source.getchannel("A").getextrema()[0] != 0:
        raise ValueError("Input must already have genuine RGBA transparency; this is not background extraction")
    if source.width != source.height or source.width < size:
        raise ValueError("Only whole square canvas downsampling is supported")
    if not 1 <= core_alpha <= 32 or not 1 <= edge_radius <= 4:
        raise ValueError("Cleanup must remain limited to faint pixels outside the edge neighborhood")
    alpha = source.getchannel("A")
    core = alpha.point(lambda value: 255 if value >= core_alpha else 0)
    if not core.getbbox():
        raise ValueError("No opaque character pixels")
    neighborhood = core.filter(ImageFilter.MaxFilter(edge_radius * 2 + 1))
    cleaned_alpha = ImageChops.multiply(alpha, neighborhood)
    difference = ImageChops.subtract(alpha, cleaned_alpha)
    removed_pixels = sum(difference.histogram()[1:])
    # Only alpha outside a 2 px neighborhood of alpha>=16 may change at source resolution.
    cleaned = source.copy()
    cleaned.putalpha(cleaned_alpha)
    rendered = cleaned.convert("RGBa").resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")
    return rendered, {"source_size": list(source.size), "output_size": [size, size],
        "uniform_scale": size / source.width, "crop": None, "translation": [0, 0],
        "core_alpha": core_alpha, "edge_radius_source_px": edge_radius,
        "removed_faint_pixels": removed_pixels,
        "largest_removed_alpha": difference.getextrema()[1],
        "resampling": "whole canvas, premultiplied-alpha Lanczos",
        "scope": "No repainting, contour fitting, nonuniform scaling or RGB background extraction"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--out", required=True, type=Path, help="New output directory, never overwritten")
    args = parser.parse_args()
    with Image.open(args.source) as source:
        rendered, parameters = prepare(source)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.mkdir()
    sprite = args.out / "silverwolf_idle_down_right_00_v1.png"
    rendered.save(sprite)
    report = {"authorization": "User explicitly approved limited transparent-noise cleanup and uniform 768x768 canvas conversion",
        "source": inspect(args.source), "output": inspect(sprite), "parameters": parameters,
        "tool_sha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(), "visualAccepted": False}
    (args.out / "processing.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"out": str(args.out), **parameters}, indent=2))


if __name__ == "__main__":
    main()

from __future__ import annotations

import argparse
import json
import math
from collections import deque
from pathlib import Path

from PIL import Image


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Split a 4-core-direction character sheet.")
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--out-dir", required=True, type=Path)
    parser.add_argument("--prefix", default="silverwolf_body_core")
    parser.add_argument("--canvas", default=768, type=int)
    parser.add_argument("--baseline", default=724, type=int)
    return parser.parse_args()


def color_distance(color: tuple[int, int, int, int], bg: tuple[int, int, int]) -> float:
    return math.sqrt(sum((color[i] - bg[i]) ** 2 for i in range(3)))


def remove_border_background(cell: Image.Image, bg: tuple[int, int, int]) -> Image.Image:
    """Remove only border-connected light background so white costume details survive."""
    cell = cell.convert("RGBA")
    width, height = cell.size
    src = cell.load()
    visited = bytearray(width * height)
    transparent = bytearray(width * height)
    queue: deque[tuple[int, int]] = deque()
    threshold = 34

    for x in range(width):
        queue.append((x, 0))
        queue.append((x, height - 1))
    for y in range(height):
        queue.append((0, y))
        queue.append((width - 1, y))

    while queue:
        x, y = queue.popleft()
        if x < 0 or x >= width or y < 0 or y >= height:
            continue
        idx = y * width + x
        if visited[idx]:
            continue
        visited[idx] = 1
        pixel = src[x, y]
        if pixel[3] == 0 or color_distance(pixel, bg) <= threshold:
            transparent[idx] = 1
            queue.append((x + 1, y))
            queue.append((x - 1, y))
            queue.append((x, y + 1))
            queue.append((x, y - 1))

    out = Image.new("RGBA", cell.size, (0, 0, 0, 0))
    dst = out.load()
    for y in range(height):
        for x in range(width):
            idx = y * width + x
            r, g, b, a = src[x, y]
            dst[x, y] = (r, g, b, 0 if transparent[idx] else a)
    return out


def main() -> None:
    args = parse_args()
    args.out_dir.mkdir(parents=True, exist_ok=True)

    sheet = Image.open(args.input).convert("RGBA")
    width, height = sheet.size
    corners = [
        sheet.getpixel((0, 0)),
        sheet.getpixel((width - 1, 0)),
        sheet.getpixel((0, height - 1)),
        sheet.getpixel((width - 1, height - 1)),
    ]
    bg = tuple(round(sum(color[i] for color in corners) / len(corners)) for i in range(3))

    xs = [round(i * width / 4) for i in range(5)]
    directions = [
        ("down", "front view / facing down toward camera"),
        ("right", "exact right side profile"),
        ("up", "back view / facing up away from camera"),
        ("left", "exact left side profile"),
    ]

    metadata: dict[str, object] = {
        "source": str(args.input),
        "sheet_size": [width, height],
        "background_sample_rgb": bg,
        "canvas_size": [args.canvas, args.canvas],
        "directions": [],
    }

    for i, (slug, description) in enumerate(directions):
        cell = sheet.crop((xs[i], 0, xs[i + 1], height))
        alpha_cell = remove_border_background(cell, bg)
        bbox = alpha_cell.getchannel("A").getbbox()
        if bbox is None:
            raise RuntimeError(f"No foreground detected for {slug}")

        pad = 18
        left = max(0, bbox[0] - pad)
        top = max(0, bbox[1] - pad)
        right = min(alpha_cell.width, bbox[2] + pad)
        bottom = min(alpha_cell.height, bbox[3] + pad)
        character = alpha_cell.crop((left, top, right, bottom))

        canvas = Image.new("RGBA", (args.canvas, args.canvas), (0, 0, 0, 0))
        paste_x = (args.canvas - character.width) // 2
        paste_y = args.baseline - character.height
        if paste_y < 0:
            scale = min((args.baseline - 4) / character.height, (args.canvas - 24) / character.width)
            new_size = (round(character.width * scale), round(character.height * scale))
            character = character.resize(new_size, Image.Resampling.LANCZOS)
            paste_x = (args.canvas - character.width) // 2
            paste_y = args.baseline - character.height

        canvas.alpha_composite(character, (paste_x, paste_y))
        filename = f"{args.prefix}_{slug}_v1.png"
        out_path = args.out_dir / filename
        canvas.save(out_path)

        metadata["directions"].append(
            {
                "direction": slug,
                "description": description,
                "file": str(out_path),
                "source_cell": [xs[i], 0, xs[i + 1], height],
                "trim_box_in_cell": [left, top, right, bottom],
                "paste_xy": [paste_x, paste_y],
                "character_size": [character.width, character.height],
            }
        )

    metadata_path = args.out_dir / "metadata.json"
    metadata_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(metadata, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

from __future__ import annotations

import json
import shutil
from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps


ROOT = Path(r"D:\github\he2gl")
RAW_DIR = ROOT / "references" / "march7th" / "generated" / "master_directions_v4_raw"
OUT_ROOT = ROOT / "references" / "march7th" / "generated" / "action_normalized_v2"
PUBLIC_ROOT = ROOT / "public" / "assets" / "sprites" / "march7th"
PREVIOUS_RUN = ROOT / "references" / "march7th" / "generated" / "action_normalized_v1" / "run"

CANVAS = 768
TARGET_HEIGHT = 650
TARGET_BOTTOM = 720
SOURCE_ROWS = 4
SOURCE_COLS = 4
COMPONENT_PADDING = 14

DIRECTIONS = [
    "right",
    "up_right",
    "up",
    "up_left",
    "left",
    "down_left",
    "down",
    "down_right",
]

MASTER_ROWS = {
    "right": 0,
    "up_right": 1,
    "up": 2,
    "down_right": 3,
}

OUTPUT_PLAN = {
    "right": {"source": "right", "mirror": False},
    "up_right": {"source": "up_right", "mirror": False},
    "up": {"source": "up", "mirror": False},
    "up_left": {"source": "up_right", "mirror": True},
    "left": {"source": "right", "mirror": True},
    "down_left": {"source": "down_right", "mirror": True},
    "down": {"source": "previous_down", "mirror": False},
    "down_right": {"source": "down_right", "mirror": False},
}


def newest_source() -> Path:
    candidates = sorted(
        [
            *RAW_DIR.glob("chatgpt_generated_option_*.png"),
            *RAW_DIR.glob("chatgpt_generated_option_*.jpg"),
            *RAW_DIR.glob("chatgpt_image_*.png"),
            *RAW_DIR.glob("chatgpt_image_*.jpg"),
        ],
        key=lambda path: path.stat().st_mtime,
        reverse=True,
    )
    if not candidates:
        raise FileNotFoundError(f"No generated master sheet found in {RAW_DIR}")
    return candidates[0]


def is_green(pixel: tuple[int, int, int, int]) -> bool:
    r, g, b, a = pixel
    if a == 0:
        return True
    return g > 110 and g > r * 1.18 and g > b * 1.18


def foreground_pixel(pixel: tuple[int, int, int, int]) -> bool:
    return not is_green(pixel)


def keep_components(image: Image.Image, min_area: int = 38, keep: int = 5) -> Image.Image:
    width, height = image.size
    alpha = image.getchannel("A")
    alpha_px = alpha.load()
    visited = bytearray(width * height)
    components: list[list[tuple[int, int]]] = []

    for y in range(height):
        for x in range(width):
            idx = y * width + x
            if visited[idx] or alpha_px[x, y] == 0:
                continue
            queue: deque[tuple[int, int]] = deque([(x, y)])
            visited[idx] = 1
            component: list[tuple[int, int]] = []
            while queue:
                cx, cy = queue.popleft()
                component.append((cx, cy))
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < width and 0 <= ny < height:
                        nidx = ny * width + nx
                        if not visited[nidx] and alpha_px[nx, ny] > 0:
                            visited[nidx] = 1
                            queue.append((nx, ny))
            if len(component) >= min_area:
                components.append(component)

    components.sort(key=len, reverse=True)
    keep_points = set(point for component in components[:keep] for point in component)
    out = Image.new("RGBA", image.size, (0, 0, 0, 0))
    src = image.load()
    dst = out.load()
    for x, y in keep_points:
        dst[x, y] = src[x, y]
    return out


def remove_green(image: Image.Image) -> Image.Image:
    image = image.convert("RGBA")
    pixels = image.load()
    out = Image.new("RGBA", image.size, (0, 0, 0, 0))
    dst = out.load()

    for y in range(image.height):
        for x in range(image.width):
            r, g, b, a = pixels[x, y]
            if is_green((r, g, b, a)):
                continue
            if g > r and g > b:
                g = min(g, max(r, b) + 10)
            dst[x, y] = (r, g, b, a)

    return keep_components(out)


def component_boxes(image: Image.Image) -> list[tuple[int, int, int, int]]:
    image = image.convert("RGBA")
    pixels = image.load()
    visited = bytearray(image.width * image.height)
    boxes: list[tuple[int, int, int, int, int]] = []

    for y in range(image.height):
        for x in range(image.width):
            idx = y * image.width + x
            if visited[idx] or not foreground_pixel(pixels[x, y]):
                continue
            queue: deque[tuple[int, int]] = deque([(x, y)])
            visited[idx] = 1
            xs: list[int] = []
            ys: list[int] = []
            while queue:
                cx, cy = queue.popleft()
                xs.append(cx)
                ys.append(cy)
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < image.width and 0 <= ny < image.height:
                        nidx = ny * image.width + nx
                        if not visited[nidx] and foreground_pixel(pixels[nx, ny]):
                            visited[nidx] = 1
                            queue.append((nx, ny))
            area = len(xs)
            if area < 3000:
                continue
            boxes.append(
                (
                    area,
                    max(0, min(xs) - COMPONENT_PADDING),
                    max(0, min(ys) - COMPONENT_PADDING),
                    min(image.width, max(xs) + 1 + COMPONENT_PADDING),
                    min(image.height, max(ys) + 1 + COMPONENT_PADDING),
                )
            )

    boxes.sort(key=lambda box: (box[2], box[1]))
    expected = SOURCE_ROWS * SOURCE_COLS
    if len(boxes) < expected:
        raise RuntimeError(f"Expected at least {expected} components, found {len(boxes)}")
    boxes = boxes[:expected]
    rows = []
    for row in range(SOURCE_ROWS):
        row_boxes = boxes[row * SOURCE_COLS : (row + 1) * SOURCE_COLS]
        rows.extend(sorted(row_boxes, key=lambda box: box[1]))
    return [(left, top, right, bottom) for _, left, top, right, bottom in rows]


def normalize_sprite(sprite: Image.Image, mirror: bool = False) -> tuple[Image.Image, tuple[int, int, int, int] | None]:
    clean = remove_green(sprite)
    if mirror:
        clean = ImageOps.mirror(clean)
    bbox = clean.getchannel("A").getbbox()
    if bbox is None:
        return Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0)), None

    crop = clean.crop(bbox)
    scale = min(TARGET_HEIGHT / crop.height, 610 / crop.width)
    resized = crop.resize(
        (max(1, round(crop.width * scale)), max(1, round(crop.height * scale))),
        Image.Resampling.LANCZOS,
    )

    frame = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    frame.alpha_composite(resized, ((CANVAS - resized.width) // 2, TARGET_BOTTOM - resized.height))
    return frame, frame.getchannel("A").getbbox()


def render_contact() -> None:
    demo = OUT_ROOT / "demo"
    demo.mkdir(parents=True, exist_ok=True)
    try:
        font = ImageFont.truetype("arial.ttf", 14)
    except OSError:
        font = ImageFont.load_default()

    cell_w = 160
    row_h = 160
    label_w = 92
    sheet = Image.new("RGBA", (label_w + cell_w * 4, row_h * len(DIRECTIONS)), (246, 248, 252, 255))
    draw = ImageDraw.Draw(sheet)
    for x in range(0, sheet.width, 24):
        draw.line((x, 0, x, sheet.height), fill=(224, 229, 238))
    for y in range(0, sheet.height, 24):
        draw.line((0, y, sheet.width, y), fill=(224, 229, 238))
    for col in range(4):
        draw.text((label_w + col * cell_w + 8, 8), f"run{col:02d}", fill=(31, 35, 48), font=font)

    for row, direction in enumerate(DIRECTIONS):
        draw.text((10, row * row_h + 72), direction, fill=(31, 35, 48), font=font)
        for index in range(4):
            path = OUT_ROOT / "run" / f"march7th_run_{direction}_{index:02d}_v2.png"
            sprite = Image.open(path).convert("RGBA")
            sprite.thumbnail((132, 132), Image.Resampling.LANCZOS)
            x = label_w + index * cell_w + (cell_w - sprite.width) // 2
            y = row * row_h + 88 - sprite.height // 2
            sheet.alpha_composite(sprite, (x, y))

    sheet.convert("RGB").save(demo / "march7th_action_normalized_8dir_contact_v2.png")


def main() -> None:
    source_path = newest_source()
    source = Image.open(source_path).convert("RGBA")
    boxes = component_boxes(source)

    if OUT_ROOT.exists():
        shutil.rmtree(OUT_ROOT)
    run_out = OUT_ROOT / "run"
    public_run = PUBLIC_ROOT / "run"
    run_out.mkdir(parents=True, exist_ok=True)
    public_run.mkdir(parents=True, exist_ok=True)

    master_frames: dict[tuple[str, int], Image.Image] = {}
    master_bboxes: dict[tuple[str, int], tuple[int, int, int, int] | None] = {}
    for direction, row in MASTER_ROWS.items():
        for index in range(SOURCE_COLS):
            left, top, right, bottom = boxes[row * SOURCE_COLS + index]
            frame, bbox = normalize_sprite(source.crop((left, top, right, bottom)))
            master_frames[(direction, index)] = frame
            master_bboxes[(direction, index)] = bbox

    metadata: dict[str, object] = {
        "source": str(source_path),
        "source_grid": [SOURCE_ROWS, SOURCE_COLS],
        "canvas": [CANVAS, CANVAS],
        "target_height": TARGET_HEIGHT,
        "target_bottom": TARGET_BOTTOM,
        "output_plan": OUTPUT_PLAN,
        "frames": [],
    }
    bbox_lines: list[str] = []

    for direction in DIRECTIONS:
        plan = OUTPUT_PLAN[direction]
        source_name = str(plan["source"])
        mirror = bool(plan["mirror"])
        for index in range(4):
            if source_name == "previous_down":
                src = PREVIOUS_RUN / f"march7th_run_down_{index:02d}_v1.png"
                frame = Image.open(src).convert("RGBA")
                bbox = frame.getchannel("A").getbbox()
            else:
                frame = master_frames[(source_name, index)]
                if mirror:
                    frame = ImageOps.mirror(frame)
                bbox = frame.getchannel("A").getbbox()

            name = f"march7th_run_{direction}_{index:02d}_v2.png"
            frame.save(run_out / name)
            frame.save(public_run / name)
            bbox_lines.append(f"run {direction} {index:02d}: {bbox}")
            metadata["frames"].append(
                {
                    "direction": direction,
                    "frame": index,
                    "source": source_name,
                    "mirrored": mirror,
                    "bbox": bbox,
                    "file": str(run_out / name),
                    "public_file": str(public_run / name),
                }
            )

    render_contact()
    (OUT_ROOT / "metadata.json").write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT_ROOT / "bboxes.txt").write_text("\n".join(bbox_lines), encoding="utf-8")
    print(OUT_ROOT)


if __name__ == "__main__":
    main()

from __future__ import annotations

import json
from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps


ROOT = Path(r"D:\github\he2gl")
SRC = ROOT / "references" / "march7th" / "generated" / "run_8dir_v2_raw" / "chatgpt_generated_option_1_887x1774.png"
OUT_ROOT = ROOT / "references" / "march7th" / "generated" / "action_normalized_v1"
PUBLIC_ROOT = ROOT / "public" / "assets" / "sprites" / "march7th"

CANVAS = 768
TARGET_HEIGHT = 650
TARGET_BOTTOM = 720
SOURCE_ROWS = 7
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

ROW_PLAN = {
    "right": {"row": 0, "mirror": False},
    "up_right": {"row": 1, "mirror": False},
    "up": {"row": 2, "mirror": False},
    "up_left": {"row": 1, "mirror": True},
    "left": {"row": 0, "mirror": True},
    "down_left": {"row": 4, "mirror": True},
    "down": {"row": 6, "mirror": False},
    "down_right": {"row": 4, "mirror": False},
}


def is_green(pixel: tuple[int, int, int, int]) -> bool:
    r, g, b, a = pixel
    if a == 0:
        return True
    return g > 115 and g > r * 1.25 and g > b * 1.25


def remove_green(image: Image.Image) -> Image.Image:
    image = image.convert("RGBA")
    pixels = image.load()
    width, height = image.size
    out = Image.new("RGBA", image.size, (0, 0, 0, 0))
    dst = out.load()

    for y in range(height):
        for x in range(width):
            pixel = pixels[x, y]
            if is_green(pixel):
                continue
            r, g, b, a = pixel
            if g > r and g > b:
                g = min(g, max(r, b) + 16)
            dst[x, y] = (r, g, b, a)

    return keep_largest_components(out)


def foreground_mask_pixel(pixel: tuple[int, int, int, int]) -> bool:
    return not is_green(pixel)


def component_boxes(image: Image.Image) -> list[tuple[int, int, int, int]]:
    image = image.convert("RGBA")
    width, height = image.size
    pixels = image.load()
    visited = bytearray(width * height)
    boxes: list[tuple[int, int, int, int, int]] = []

    for y in range(height):
        for x in range(width):
            idx = y * width + x
            if visited[idx] or not foreground_mask_pixel(pixels[x, y]):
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
                    if 0 <= nx < width and 0 <= ny < height:
                        nidx = ny * width + nx
                        if not visited[nidx] and foreground_mask_pixel(pixels[nx, ny]):
                            visited[nidx] = 1
                            queue.append((nx, ny))

            area = len(xs)
            if area < 3000:
                continue
            left = max(0, min(xs) - COMPONENT_PADDING)
            top = max(0, min(ys) - COMPONENT_PADDING)
            right = min(width, max(xs) + 1 + COMPONENT_PADDING)
            bottom = min(height, max(ys) + 1 + COMPONENT_PADDING)
            boxes.append((area, left, top, right, bottom))

    boxes.sort(key=lambda box: (box[2], box[1]))
    if len(boxes) < SOURCE_ROWS * SOURCE_COLS:
        raise RuntimeError(f"Expected at least {SOURCE_ROWS * SOURCE_COLS} components, found {len(boxes)}")
    boxes = boxes[: SOURCE_ROWS * SOURCE_COLS]
    rows: list[list[tuple[int, int, int, int, int]]] = []
    for row in range(SOURCE_ROWS):
        row_boxes = boxes[row * SOURCE_COLS : (row + 1) * SOURCE_COLS]
        rows.append(sorted(row_boxes, key=lambda box: box[1]))
    return [[box[1], box[2], box[3], box[4]] for row in rows for box in row]


def keep_largest_components(image: Image.Image, min_area: int = 40) -> Image.Image:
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
    keep_points = set(point for component in components[:4] for point in component)
    out = Image.new("RGBA", image.size, (0, 0, 0, 0))
    src = image.load()
    dst = out.load()
    for x, y in keep_points:
        dst[x, y] = src[x, y]
    return out


def normalize_cell(cell: Image.Image, mirror: bool) -> tuple[Image.Image, tuple[int, int, int, int] | None]:
    clean = remove_green(cell)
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

    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    paste_x = round((CANVAS - resized.width) / 2)
    paste_y = TARGET_BOTTOM - resized.height
    canvas.alpha_composite(resized, (paste_x, paste_y))
    return canvas, canvas.getchannel("A").getbbox()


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
            path = OUT_ROOT / "run" / f"march7th_run_{direction}_{index:02d}_v1.png"
            sprite = Image.open(path).convert("RGBA")
            sprite.thumbnail((132, 132), Image.Resampling.LANCZOS)
            x = label_w + index * cell_w + (cell_w - sprite.width) // 2
            y = row * row_h + 88 - sprite.height // 2
            sheet.alpha_composite(sprite, (x, y))

    sheet.convert("RGB").save(demo / "march7th_action_normalized_8dir_contact_v1.png")


def main() -> None:
    source = Image.open(SRC).convert("RGBA")
    boxes = component_boxes(source)

    run_out = OUT_ROOT / "run"
    public_run = PUBLIC_ROOT / "run"
    run_out.mkdir(parents=True, exist_ok=True)
    public_run.mkdir(parents=True, exist_ok=True)

    metadata: dict[str, object] = {
        "source": str(SRC),
        "source_grid": [SOURCE_ROWS, SOURCE_COLS],
        "canvas": [CANVAS, CANVAS],
        "target_height": TARGET_HEIGHT,
        "target_bottom": TARGET_BOTTOM,
        "row_plan": ROW_PLAN,
        "frames": [],
    }
    bboxes: list[str] = []

    for direction in DIRECTIONS:
        plan = ROW_PLAN[direction]
        row = int(plan["row"])
        mirror = bool(plan["mirror"])
        for index in range(4):
            left, top, right, bottom = boxes[row * SOURCE_COLS + index]
            cell = source.crop((left, top, right, bottom))
            frame, bbox = normalize_cell(cell, mirror)
            name = f"march7th_run_{direction}_{index:02d}_v1.png"
            frame.save(run_out / name)
            frame.save(public_run / name)
            bboxes.append(f"run {direction} {index:02d}: {bbox}")
            metadata["frames"].append(
                {
                    "direction": direction,
                    "frame": index,
                    "source_row": row,
                    "source_col": index,
                    "mirrored": mirror,
                    "file": str(run_out / name),
                    "public_file": str(public_run / name),
                    "bbox": bbox,
                }
            )

    render_contact()
    (OUT_ROOT / "metadata.json").write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT_ROOT / "bboxes.txt").write_text("\n".join(bboxes), encoding="utf-8")
    print(OUT_ROOT)


if __name__ == "__main__":
    main()

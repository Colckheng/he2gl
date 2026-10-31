from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont


ROOT = Path(r"D:\github\he2gl")
RUN_SRC = ROOT / "references" / "silverwolf" / "generated" / "run_8dir_v2" / "frames"
SHOOT_SRC = ROOT / "references" / "silverwolf" / "generated" / "shoot_8dir_integrated_v1" / "frames"
OUT_ROOT = ROOT / "references" / "silverwolf" / "generated" / "action_normalized_v2"
PUBLIC_ROOT = ROOT / "public" / "assets" / "sprites" / "silverwolf"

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

FRAME_SIZE = 768
TARGET_BOTTOM = 720
SHOOT_SCALE = 1.14


def remove_baked_ground_shadow(image: Image.Image) -> Image.Image:
    """Remove the bright generated oval shadow found in the run frames."""
    image = image.copy()
    pixels = image.load()
    width, height = image.size

    for y in range(height):
        for x in range(width):
            r, g, b, a = pixels[x, y]
            if a == 0 or y < 580:
                continue
            high = max(r, g, b)
            low = min(r, g, b)
            saturation = 0 if high == 0 else (high - low) / high

            if saturation < 0.38 and high > 52:
                pixels[x, y] = (r, g, b, 0)

    return image


def scale_content(image: Image.Image, scale: float) -> Image.Image:
    if scale == 1:
        return image

    bbox = image.getchannel("A").getbbox()
    if not bbox:
        return image

    crop = image.crop(bbox)
    resized = crop.resize(
        (round(crop.width * scale), round(crop.height * scale)),
        Image.Resampling.LANCZOS,
    )
    center_x = (bbox[0] + bbox[2]) / 2
    out = Image.new("RGBA", (FRAME_SIZE, FRAME_SIZE), (0, 0, 0, 0))
    out.alpha_composite(resized, (round(center_x - resized.width / 2), bbox[1]))
    return out


def normalize_bottom(image: Image.Image) -> Image.Image:
    bbox = image.getchannel("A").getbbox()
    if not bbox:
        return image

    dx = 0
    dy = TARGET_BOTTOM - bbox[3]
    dy = max(dy, -bbox[1])

    out = Image.new("RGBA", (FRAME_SIZE, FRAME_SIZE), (0, 0, 0, 0))
    out.alpha_composite(image, (dx, dy))
    return out


def process_frame(
    src: Path,
    dst: Path,
    clean_shadow: bool,
    scale: float = 1,
) -> tuple[int, int, int, int] | None:
    image = Image.open(src).convert("RGBA")
    if clean_shadow:
        image = remove_baked_ground_shadow(image)
    image = scale_content(image, scale)
    image = normalize_bottom(image)
    dst.parent.mkdir(parents=True, exist_ok=True)
    image.save(dst)
    return image.getchannel("A").getbbox()


def thumb(path: Path, size: int) -> Image.Image:
    image = Image.open(path).convert("RGBA")
    image.thumbnail((size, size), Image.Resampling.LANCZOS)
    return image


def grid(size: tuple[int, int], step: int = 24) -> Image.Image:
    image = Image.new("RGB", size, (244, 246, 251))
    draw = ImageDraw.Draw(image)
    for x in range(0, size[0], step):
        draw.line((x, 0, x, size[1]), fill=(224, 228, 236))
    for y in range(0, size[1], step):
        draw.line((0, y, size[0], y), fill=(224, 228, 236))
    return image.convert("RGBA")


def place_center(bg: Image.Image, sprite: Image.Image, cx: float, cy: float) -> None:
    bg.alpha_composite(sprite, (round(cx - sprite.width / 2), round(cy - sprite.height / 2)))


def render_contact() -> None:
    demo_dir = OUT_ROOT / "demo"
    demo_dir.mkdir(parents=True, exist_ok=True)

    try:
        font = ImageFont.truetype("arial.ttf", 13)
    except Exception:
        font = ImageFont.load_default()

    cell_w = 156
    row_h = 160
    label_w = 92
    columns = ["run00", "run01", "run02", "run03", "shoot00", "shoot01", "shoot02"]
    sheet = grid((label_w + cell_w * len(columns), row_h * len(DIRECTIONS)))
    draw = ImageDraw.Draw(sheet)

    for col, name in enumerate(columns):
        draw.text((label_w + col * cell_w + 8, 8), name, fill=(31, 35, 48), font=font)

    for row, direction in enumerate(DIRECTIONS):
        y0 = row * row_h
        draw.text((10, y0 + 72), direction, fill=(31, 35, 48), font=font)

        frame_paths = [
            OUT_ROOT / "run" / f"silverwolf_run_{direction}_{index:02d}_v1.png"
            for index in range(4)
        ] + [
            OUT_ROOT / "shoot" / f"silverwolf_shoot_{direction}_{index:02d}_v1.png"
            for index in range(3)
        ]

        for col, frame_path in enumerate(frame_paths):
            sprite = thumb(frame_path, 130)
            place_center(sheet, sprite, label_w + col * cell_w + cell_w / 2, y0 + 88)

    sheet.convert("RGB").save(demo_dir / "silverwolf_action_normalized_8dir_contact_v1.png")


def main() -> None:
    bboxes: list[str] = []

    for direction in DIRECTIONS:
        for index in range(4):
            src = RUN_SRC / f"silverwolf_run_{direction}_{index:02d}_v1.png"
            dst = OUT_ROOT / "run" / src.name
            bbox = process_frame(src, dst, clean_shadow=True)
            bboxes.append(f"run {direction} {index:02d}: {bbox}")

        for index in range(3):
            src = SHOOT_SRC / f"silverwolf_shoot_{direction}_{index:02d}_v1.png"
            dst = OUT_ROOT / "shoot" / src.name
            bbox = process_frame(src, dst, clean_shadow=False, scale=SHOOT_SCALE)
            bboxes.append(f"shoot {direction} {index:02d}: {bbox}")

    render_contact()
    (OUT_ROOT / "bboxes.txt").write_text("\n".join(bboxes), encoding="utf-8")
    print(OUT_ROOT)


if __name__ == "__main__":
    main()

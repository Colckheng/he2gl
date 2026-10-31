from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from statistics import median

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(r"D:\github\he2gl")
RAW = (
    ROOT
    / "references"
    / "silverwolf"
    / "generated"
    / "action_v2_down_right_image2_raw"
    / "silverwolf_hacker_handcannon_image2_v3_option_2_2161x728.png"
)
OUT_ROOT = (
    ROOT
    / "references"
    / "silverwolf"
    / "generated"
    / "action_v2_down_right_image2_option2"
)

DIRECTION = "down_right"
FRAME_SIZE = 768
TARGET_BOTTOM = 720
TARGET_ANCHOR_X = FRAME_SIZE // 2
MAX_CONTENT_WIDTH = 720
TARGET_CONTENT_HEIGHT = 610


@dataclass
class ExtractedFrame:
    action: str
    index: int
    image: Image.Image
    bbox: tuple[int, int, int, int]
    anchor_x: float


def is_green_screen(r: int, g: int, b: int) -> bool:
    return g > 145 and g > r * 1.45 and g > b * 1.45


def chroma_key(image: Image.Image) -> Image.Image:
    image = image.convert("RGBA")
    pixels = image.load()
    width, height = image.size

    for y in range(height):
        for x in range(width):
            r, g, b, a = pixels[x, y]
            if is_green_screen(r, g, b):
                pixels[x, y] = (r, g, b, 0)
                continue

            # Soften green spill left by antialiasing against the chroma backing.
            if g > max(r, b) + 22:
                g = min(g, max(r, b) + 18)
                pixels[x, y] = (r, g, b, a)

    return image


def alpha_bbox(image: Image.Image) -> tuple[int, int, int, int]:
    bbox = image.getchannel("A").getbbox()
    if not bbox:
        raise ValueError("empty frame after chroma key")
    return bbox


def estimate_anchor_x(image: Image.Image, bbox: tuple[int, int, int, int]) -> float:
    alpha = image.getchannel("A")
    left, top, right, bottom = bbox
    cutoff = round(top + (bottom - top) * 0.62)
    xs: list[int] = []

    for y in range(cutoff, bottom):
        for x in range(left, right):
            if alpha.getpixel((x, y)) > 18:
                xs.append(x)

    if not xs:
        return (left + right) / 2

    return float(median(xs))


def split_raw_strip() -> list[ExtractedFrame]:
    raw = Image.open(RAW).convert("RGBA")

    # The generated option has a clean green separator around y=346..356.
    specs = [
        ("run", 0, 356, 6),
        ("shoot", 356, raw.height, 5),
    ]
    frames: list[ExtractedFrame] = []

    for action, y0, y1, count in specs:
        for index in range(count):
            x0 = round(index * raw.width / count)
            x1 = round((index + 1) * raw.width / count)
            cell = raw.crop((x0, y0, x1, y1))
            keyed = chroma_key(cell)
            bbox = alpha_bbox(keyed)
            anchor_x = estimate_anchor_x(keyed, bbox)
            frames.append(ExtractedFrame(action, index, keyed, bbox, anchor_x))

    return frames


def compute_shared_scale(frames: list[ExtractedFrame]) -> float:
    max_width = max(frame.bbox[2] - frame.bbox[0] for frame in frames)
    max_height = max(frame.bbox[3] - frame.bbox[1] for frame in frames)
    return min(MAX_CONTENT_WIDTH / max_width, TARGET_CONTENT_HEIGHT / max_height)


def normalize_frame(frame: ExtractedFrame, scale: float) -> tuple[Image.Image, tuple[int, int, int, int]]:
    left, top, right, bottom = frame.bbox
    crop = frame.image.crop(frame.bbox)
    new_size = (round(crop.width * scale), round(crop.height * scale))
    resized = crop.resize(new_size, Image.Resampling.LANCZOS)

    anchor_offset_x = (frame.anchor_x - left) * scale
    x = round(TARGET_ANCHOR_X - anchor_offset_x)
    y = round(TARGET_BOTTOM - resized.height)

    out = Image.new("RGBA", (FRAME_SIZE, FRAME_SIZE), (0, 0, 0, 0))
    out.alpha_composite(resized, (x, y))
    return out, alpha_bbox(out)


def checker(size: tuple[int, int], block: int = 24) -> Image.Image:
    width, height = size
    image = Image.new("RGBA", size, (236, 239, 247, 255))
    draw = ImageDraw.Draw(image)
    for y in range(0, height, block):
        for x in range(0, width, block):
            if (x // block + y // block) % 2:
                draw.rectangle((x, y, x + block - 1, y + block - 1), fill=(218, 224, 235, 255))
    return image


def make_preview_frame(path: Path, label: str) -> Image.Image:
    sprite = Image.open(path).convert("RGBA")
    bbox = alpha_bbox(sprite)
    sprite = sprite.crop(bbox)
    sprite.thumbnail((360, 360), Image.Resampling.LANCZOS)

    bg = checker((420, 420), 20)
    draw = ImageDraw.Draw(bg)
    bg.alpha_composite(sprite, (round((420 - sprite.width) / 2), 372 - sprite.height))
    draw.line((24, 372, 396, 372), fill=(84, 120, 160, 255), width=2)
    draw.text((14, 12), label, fill=(28, 36, 52, 255), font=get_font(18))
    return bg.convert("RGB")


def get_font(size: int) -> ImageFont.ImageFont:
    try:
        return ImageFont.truetype("arial.ttf", size)
    except Exception:
        return ImageFont.load_default()


def render_contact(run_paths: list[Path], shoot_paths: list[Path], out: Path) -> None:
    cell_w = 196
    cell_h = 206
    label_w = 88
    rows = [("run 6f", run_paths), ("shoot 5f", shoot_paths)]
    sheet = checker((label_w + cell_w * 6, cell_h * len(rows)), 18)
    draw = ImageDraw.Draw(sheet)
    font = get_font(16)

    for row, (label, paths) in enumerate(rows):
        y0 = row * cell_h
        draw.text((14, y0 + 92), label, fill=(26, 34, 48, 255), font=font)
        for col, path in enumerate(paths):
            sprite = Image.open(path).convert("RGBA")
            bbox = alpha_bbox(sprite)
            sprite = sprite.crop(bbox)
            sprite.thumbnail((172, 172), Image.Resampling.LANCZOS)
            x = label_w + col * cell_w + round((cell_w - sprite.width) / 2)
            y = y0 + cell_h - 22 - sprite.height
            sheet.alpha_composite(sprite, (x, y))
            draw.line(
                (label_w + col * cell_w + 18, y0 + cell_h - 22, label_w + (col + 1) * cell_w - 18, y0 + cell_h - 22),
                fill=(85, 119, 158, 255),
                width=1,
            )
            draw.text((label_w + col * cell_w + 10, y0 + 8), f"{col:02d}", fill=(26, 34, 48, 255), font=font)

    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(out)


def render_gif(paths: list[Path], out: Path, label: str, duration: int) -> None:
    frames = [make_preview_frame(path, f"{label} {index:02d}") for index, path in enumerate(paths)]
    out.parent.mkdir(parents=True, exist_ok=True)
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=duration, loop=0, optimize=False)


def main() -> None:
    frames = split_raw_strip()
    scale = compute_shared_scale(frames)

    bboxes: list[str] = [f"source={RAW}", f"shared_scale={scale:.4f}"]
    run_paths: list[Path] = []
    shoot_paths: list[Path] = []

    for frame in frames:
        normalized, bbox = normalize_frame(frame, scale)
        action_dir = OUT_ROOT / frame.action
        action_dir.mkdir(parents=True, exist_ok=True)
        out_path = action_dir / f"silverwolf_{frame.action}_{DIRECTION}_{frame.index:02d}_v2.png"
        normalized.save(out_path)

        if frame.action == "run":
            run_paths.append(out_path)
        else:
            shoot_paths.append(out_path)

        source_w = frame.bbox[2] - frame.bbox[0]
        source_h = frame.bbox[3] - frame.bbox[1]
        bboxes.append(
            f"{frame.action} {frame.index:02d}: source_bbox={frame.bbox} "
            f"source_wh=({source_w},{source_h}) anchor_x={frame.anchor_x:.1f} normalized_bbox={bbox}"
        )

    demo = OUT_ROOT / "demo"
    render_contact(run_paths, shoot_paths, demo / "down_right_action_v2_option2_contact.png")
    render_gif(run_paths, demo / "down_right_run6_v2.gif", "run", 80)
    render_gif(shoot_paths, demo / "down_right_shoot5_v2.gif", "shoot", 86)
    render_gif(run_paths + shoot_paths, demo / "down_right_run_to_shoot_v2.gif", "combo", 82)
    (OUT_ROOT / "bboxes.txt").write_text("\n".join(bboxes), encoding="utf-8")
    print(OUT_ROOT)


if __name__ == "__main__":
    main()

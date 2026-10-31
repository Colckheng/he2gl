from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(r"D:\github\he2gl")
SRC = (
    ROOT
    / "references"
    / "weapons"
    / "generated"
    / "universal_set_v1_sprite_sheet_raw"
    / "silverwolf_hacker_handcannon_image2_v3_option_1_2172x724.png"
)
OUT_ROOT = ROOT / "references" / "weapons" / "generated" / "universal_set_v1_processed"
PUBLIC_ROOT = ROOT / "public" / "assets" / "sprites" / "weapons"

WEAPONS = [
    ("primary_compact_rifle", "Primary compact rifle"),
    ("secondary_tactical_pistol", "Secondary tactical pistol"),
    ("melee_combat_knife", "Melee combat knife"),
]

NORMALIZED_CANVAS = (1024, 512)
GREEN_THRESHOLD = 145


def is_green_screen(r: int, g: int, b: int) -> bool:
    return g > GREEN_THRESHOLD and g > r * 1.45 and g > b * 1.45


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

            if g > max(r, b) + 18:
                g = min(g, max(r, b) + 14)
                pixels[x, y] = (r, g, b, a)

    return image


def foreground_bbox(image: Image.Image) -> tuple[int, int, int, int]:
    alpha = image.getchannel("A")
    bbox = alpha.getbbox()
    if not bbox:
        raise ValueError("empty foreground")
    return bbox


def find_weapon_groups(image: Image.Image) -> list[tuple[int, int]]:
    keyed = chroma_key(image)
    alpha = keyed.getchannel("A")
    width, height = keyed.size
    counts = []

    for x in range(width):
        count = 0
        for y in range(height):
            if alpha.getpixel((x, y)) > 16:
                count += 1
        counts.append(count)

    groups: list[tuple[int, int]] = []
    start: int | None = None
    for x, count in enumerate(counts):
        if count > 8 and start is None:
            start = x
        elif count <= 8 and start is not None:
            if x - start > 50:
                groups.append((start, x))
            start = None

    if start is not None and width - start > 50:
        groups.append((start, width))

    merged: list[tuple[int, int]] = []
    for group in groups:
        if merged and group[0] - merged[-1][1] < 45:
            merged[-1] = (merged[-1][0], group[1])
        else:
            merged.append(group)

    if len(merged) != 3:
        raise ValueError(f"expected 3 weapon groups, found {len(merged)}: {merged}")

    return merged


def normalize_weapon(image: Image.Image) -> Image.Image:
    bbox = foreground_bbox(image)
    crop = image.crop(bbox)
    canvas_w, canvas_h = NORMALIZED_CANVAS
    max_w = int(canvas_w * 0.88)
    max_h = int(canvas_h * 0.72)
    scale = min(max_w / crop.width, max_h / crop.height, 1.0)
    resized = crop.resize((round(crop.width * scale), round(crop.height * scale)), Image.Resampling.LANCZOS)

    out = Image.new("RGBA", NORMALIZED_CANVAS, (0, 0, 0, 0))
    x = round((canvas_w - resized.width) / 2)
    y = round((canvas_h - resized.height) / 2)
    out.alpha_composite(resized, (x, y))
    return out


def get_font(size: int) -> ImageFont.ImageFont:
    try:
        return ImageFont.truetype("arial.ttf", size)
    except Exception:
        return ImageFont.load_default()


def render_preview(paths: list[Path]) -> None:
    cell_w, cell_h = 430, 240
    sheet = Image.new("RGBA", (cell_w * len(paths), cell_h), (238, 241, 248, 255))
    draw = ImageDraw.Draw(sheet)
    font = get_font(18)

    for i, path in enumerate(paths):
        sprite = Image.open(path).convert("RGBA")
        bbox = foreground_bbox(sprite)
        crop = sprite.crop(bbox)
        crop.thumbnail((380, 154), Image.Resampling.LANCZOS)
        x0 = i * cell_w
        draw.rectangle((x0, 0, x0 + cell_w - 1, cell_h - 1), outline=(116, 128, 150), width=2)
        sheet.alpha_composite(crop, (x0 + round((cell_w - crop.width) / 2), 90 - round(crop.height / 2)))
        draw.text((x0 + 16, 190), WEAPONS[i][1], fill=(24, 32, 44, 255), font=font)

    demo_dir = OUT_ROOT / "demo"
    demo_dir.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(demo_dir / "universal_weapon_set_v1_processed_preview.png")


def main() -> None:
    image = Image.open(SRC).convert("RGBA")
    keyed = chroma_key(image)
    groups = find_weapon_groups(image)

    tight_dir = OUT_ROOT / "transparent_tight"
    normalized_dir = OUT_ROOT / "normalized_1024x512"
    public_dir = PUBLIC_ROOT / "universal_set_v1"
    tight_dir.mkdir(parents=True, exist_ok=True)
    normalized_dir.mkdir(parents=True, exist_ok=True)
    public_dir.mkdir(parents=True, exist_ok=True)

    normalized_paths: list[Path] = []
    report: list[str] = [f"source={SRC}"]

    for (slug, _label), (x0, x1) in zip(WEAPONS, groups):
        band = keyed.crop((max(0, x0 - 16), 0, min(keyed.width, x1 + 16), keyed.height))
        bbox = foreground_bbox(band)
        tight = band.crop(
            (
                max(0, bbox[0] - 24),
                max(0, bbox[1] - 24),
                min(band.width, bbox[2] + 24),
                min(band.height, bbox[3] + 24),
            )
        )
        tight_path = tight_dir / f"universal_{slug}_right_v1.png"
        tight.save(tight_path)

        normalized = normalize_weapon(tight)
        normalized_path = normalized_dir / f"universal_{slug}_right_v1.png"
        public_path = public_dir / f"universal_{slug}_right_v1.png"
        normalized.save(normalized_path)
        normalized.save(public_path)
        normalized_paths.append(normalized_path)
        report.append(f"{slug}: group=({x0},{x1}) tight={tight.size} normalized_bbox={foreground_bbox(normalized)}")

    render_preview(normalized_paths)
    (OUT_ROOT / "README.md").write_text(
        "# Universal Weapon Set V1\n\n"
        "Processed from image2 concept sprite sheet. Background removed with chroma key.\n\n"
        "Weapons:\n"
        "- primary compact rifle\n"
        "- secondary tactical pistol\n"
        "- melee combat knife\n",
        encoding="utf-8",
    )
    (OUT_ROOT / "bboxes.txt").write_text("\n".join(report), encoding="utf-8")
    print(OUT_ROOT)


if __name__ == "__main__":
    main()

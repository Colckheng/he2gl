from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build a labeled image reference sheet for image2 prompts.")
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--title", required=True)
    parser.add_argument("images", nargs="+", type=Path)
    return parser.parse_args()


def load_font(size: int) -> ImageFont.ImageFont:
    for name in ("arial.ttf", "segoeui.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def cover_thumbnail(path: Path, size: tuple[int, int]) -> Image.Image:
    image = Image.open(path).convert("RGBA")
    image.thumbnail(size, Image.Resampling.LANCZOS)
    tile = Image.new("RGBA", size, (246, 248, 252, 255))
    x = (size[0] - image.width) // 2
    y = (size[1] - image.height) // 2
    tile.alpha_composite(image, (x, y))
    return tile


def main() -> None:
    args = parse_args()
    args.out.parent.mkdir(parents=True, exist_ok=True)

    title_font = load_font(28)
    label_font = load_font(16)
    note_font = load_font(13)
    tile_w, tile_h = 420, 360
    gap = 24
    header_h = 84
    cols = 2
    rows = (len(args.images) + cols - 1) // cols
    width = cols * tile_w + (cols + 1) * gap
    height = header_h + rows * (tile_h + 54) + (rows + 1) * gap

    sheet = Image.new("RGBA", (width, height), (255, 255, 255, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((gap, 20), args.title, fill=(26, 30, 40), font=title_font)
    draw.text(
        (gap, 54),
        "Use as visual reference only: palette, hairstyle, costume motifs, camera charm, default Preservation outfit.",
        fill=(72, 82, 98),
        font=note_font,
    )

    for index, path in enumerate(args.images):
        row = index // cols
        col = index % cols
        x = gap + col * (tile_w + gap)
        y = header_h + gap + row * (tile_h + 54 + gap)
        thumb = cover_thumbnail(path, (tile_w, tile_h))
        sheet.alpha_composite(thumb, (x, y))
        draw.rectangle((x, y, x + tile_w, y + tile_h), outline=(214, 220, 232), width=2)
        draw.text((x, y + tile_h + 10), path.name, fill=(31, 35, 48), font=label_font)

    sheet.convert("RGB").save(args.out)
    print(args.out)


if __name__ == "__main__":
    main()

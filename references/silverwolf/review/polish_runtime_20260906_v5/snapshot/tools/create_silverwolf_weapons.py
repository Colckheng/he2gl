from __future__ import annotations

import json
from pathlib import Path

from PIL import Image, ImageDraw


SCALE = 4
CANVAS = (512, 256)
OUTLINE = (23, 24, 34, 255)
BLACK = (39, 40, 52, 255)
DARK = (58, 57, 74, 255)
MID = (93, 92, 119, 255)
SILVER = (204, 210, 220, 255)
WHITE = (236, 239, 247, 255)
PURPLE = (116, 82, 225, 255)
BLUE = (64, 93, 228, 255)
CYAN = (78, 225, 255, 255)
MAGENTA = (239, 84, 255, 255)


def scaled_canvas() -> tuple[Image.Image, ImageDraw.ImageDraw]:
    image = Image.new("RGBA", (CANVAS[0] * SCALE, CANVAS[1] * SCALE), (0, 0, 0, 0))
    return image, ImageDraw.Draw(image, "RGBA")


def p(points: list[tuple[int, int]]) -> list[tuple[int, int]]:
    return [(x * SCALE, y * SCALE) for x, y in points]


def box(x0: int, y0: int, x1: int, y1: int) -> tuple[int, int, int, int]:
    return (x0 * SCALE, y0 * SCALE, x1 * SCALE, y1 * SCALE)


def rounded(draw: ImageDraw.ImageDraw, xy: tuple[int, int, int, int], radius: int, fill, outline=OUTLINE, width: int = 5) -> None:
    draw.rounded_rectangle(box(*xy), radius=radius * SCALE, fill=fill, outline=outline, width=width * SCALE)


def poly(draw: ImageDraw.ImageDraw, points: list[tuple[int, int]], fill, outline=OUTLINE, width: int = 5) -> None:
    draw.polygon(p(points), fill=fill)
    draw.line(p(points + [points[0]]), fill=outline, width=width * SCALE, joint="curve")


def line(draw: ImageDraw.ImageDraw, points: list[tuple[int, int]], fill, width: int) -> None:
    draw.line(p(points), fill=fill, width=width * SCALE, joint="curve")


def ellipse(draw: ImageDraw.ImageDraw, xy: tuple[int, int, int, int], fill, outline=OUTLINE, width: int = 4) -> None:
    draw.ellipse(box(*xy), fill=fill, outline=outline, width=width * SCALE)


def finalize(image: Image.Image) -> Image.Image:
    return image.resize(CANVAS, Image.Resampling.LANCZOS)


def draw_pdw() -> Image.Image:
    image, draw = scaled_canvas()
    poly(draw, [(55, 120), (105, 92), (175, 90), (190, 118), (116, 143), (65, 145)], DARK)
    rounded(draw, (118, 73, 338, 132), 13, BLACK)
    poly(draw, [(190, 78), (307, 78), (338, 98), (315, 116), (196, 113)], SILVER)
    rounded(draw, (328, 91, 419, 115), 6, DARK)
    rounded(draw, (410, 97, 456, 109), 4, OUTLINE, outline=OUTLINE, width=3)
    poly(draw, [(188, 126), (240, 132), (224, 184), (176, 179)], BLACK)
    poly(draw, [(232, 132), (278, 136), (269, 178), (220, 178)], MID)
    rounded(draw, (127, 133, 186, 153), 5, PURPLE, width=4)
    rounded(draw, (240, 92, 290, 110), 6, PURPLE, width=4)
    line(draw, [(346, 84), (395, 84)], CYAN, 4)
    line(draw, [(342, 122), (390, 122)], MAGENTA, 3)
    for x in (305, 320, 335):
        ellipse(draw, (x, 96, x + 9, 105), SILVER, width=2)
    return finalize(image)


def draw_hand_cannon() -> Image.Image:
    image, draw = scaled_canvas()
    poly(draw, [(110, 84), (335, 70), (410, 102), (383, 144), (150, 153)], BLACK)
    poly(draw, [(140, 92), (327, 84), (368, 105), (342, 125), (152, 130)], WHITE)
    poly(draw, [(120, 136), (206, 141), (193, 213), (139, 211), (128, 174)], DARK)
    poly(draw, [(196, 145), (246, 148), (235, 194), (186, 194)], MID)
    rounded(draw, (82, 104, 151, 144), 12, DARK)
    rounded(draw, (371, 96, 450, 121), 8, OUTLINE, width=3)
    ellipse(draw, (168, 94, 210, 136), PURPLE, width=5)
    line(draw, [(176, 115), (202, 115)], CYAN, 4)
    line(draw, [(189, 102), (189, 129)], MAGENTA, 4)
    line(draw, [(240, 92), (320, 87)], PURPLE, 5)
    line(draw, [(236, 131), (338, 124)], CYAN, 4)
    for x in (302, 318, 334):
        line(draw, [(x, 103), (x + 12, 110)], MID, 3)
    return finalize(image)


def draw_pistol() -> Image.Image:
    image, draw = scaled_canvas()
    rounded(draw, (116, 90, 322, 131), 10, BLACK)
    poly(draw, [(146, 96), (286, 96), (312, 111), (284, 123), (145, 122)], SILVER)
    rounded(draw, (312, 102, 386, 116), 5, OUTLINE, width=3)
    poly(draw, [(156, 127), (213, 132), (199, 190), (153, 188), (145, 152)], BLACK)
    poly(draw, [(203, 132), (245, 136), (237, 174), (196, 174)], MID)
    rounded(draw, (105, 112, 158, 137), 8, DARK)
    rounded(draw, (226, 104, 265, 117), 4, PURPLE, width=3)
    line(draw, [(285, 91), (318, 91)], CYAN, 3)
    for x in (275, 289, 303):
        ellipse(draw, (x, 107, x + 6, 113), MID, width=1)
    return finalize(image)


def draw_knife() -> Image.Image:
    image, draw = scaled_canvas()
    poly(draw, [(94, 130), (214, 102), (420, 112), (452, 128), (417, 144), (212, 152)], SILVER)
    poly(draw, [(223, 113), (398, 118), (421, 128), (397, 136), (222, 142)], WHITE, width=3)
    line(draw, [(222, 128), (404, 128)], MID, 3)
    rounded(draw, (72, 108, 202, 152), 14, BLACK)
    rounded(draw, (98, 116, 180, 144), 9, DARK, width=3)
    rounded(draw, (179, 103, 221, 157), 8, PURPLE, width=4)
    line(draw, [(105, 120), (162, 120)], CYAN, 3)
    line(draw, [(105, 140), (162, 140)], MAGENTA, 3)
    return finalize(image)


def make_sheet(assets: dict[str, Image.Image]) -> Image.Image:
    sheet = Image.new("RGBA", (CANVAS[0] * 2, CANVAS[1] * 2), (245, 242, 238, 255))
    positions = {
        "pdw": (0, 0),
        "hack_cannon": (CANVAS[0], 0),
        "pistol": (0, CANVAS[1]),
        "knife": (CANVAS[0], CANVAS[1]),
    }
    for key, image in assets.items():
        sheet.alpha_composite(image, positions[key])
    return sheet


def main() -> None:
    out_dir = Path("references/silverwolf/generated/weapons_v1")
    out_dir.mkdir(parents=True, exist_ok=True)

    assets = {
        "pdw": draw_pdw(),
        "hack_cannon": draw_hand_cannon(),
        "pistol": draw_pistol(),
        "knife": draw_knife(),
    }
    names = {
        "pdw": "silverwolf_weapon_pdw_v1.png",
        "hack_cannon": "silverwolf_weapon_hack_cannon_v1.png",
        "pistol": "silverwolf_weapon_pistol_v1.png",
        "knife": "silverwolf_weapon_knife_v1.png",
    }
    metadata = {
        "coordinate_system": "top-left origin, pixels in 512x256 weapon PNG",
        "orientation": "all weapons point screen-right",
        "assets": {},
    }
    sockets = {
        "pdw": {"socket": [145, 140], "muzzle": [456, 103]},
        "hack_cannon": {"socket": [145, 142], "muzzle": [450, 109]},
        "pistol": {"socket": [145, 130], "muzzle": [386, 109]},
        "knife": {"socket": [120, 130], "tip": [452, 128]},
    }
    for key, image in assets.items():
        path = out_dir / names[key]
        image.save(path)
        metadata["assets"][key] = {"file": str(path), **sockets[key]}

    sheet_path = out_dir / "silverwolf_weapons_sheet_v1.png"
    make_sheet(assets).save(sheet_path)
    metadata["sheet"] = str(sheet_path)

    metadata_path = out_dir / "silverwolf_weapons_metadata_v1.json"
    metadata_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(metadata, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

from __future__ import annotations

import json
import shutil
from datetime import date
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(r"D:\github\he2gl")
OUT = ROOT / "references" / "silverwolf" / "review" / "current_silverwolf_audit"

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

FRAME_VARIANTS = {
    "default": {"count": 4, "version": "v1"},
    "down_right": {"count": 6, "version": "v2"},
}

RUN_DIR = ROOT / "public" / "assets" / "sprites" / "silverwolf" / "run"

CONTACT = (
    ROOT
    / "references"
    / "silverwolf"
    / "generated"
    / "action_normalized_v2"
    / "demo"
    / "silverwolf_action_normalized_8dir_contact_v1.png"
)

RUNTIME_SCREENSHOTS = [
    ROOT
    / "references"
    / "silverwolf"
    / "generated"
    / "action_v2_down_right_image2_option2"
    / "demo"
    / "game_down_right_v2_idle.png",
    ROOT
    / "references"
    / "silverwolf"
    / "generated"
    / "action_v2_down_right_image2_option2"
    / "demo"
    / "game_down_right_v2_run.png",
    ROOT
    / "references"
    / "silverwolf"
    / "generated"
    / "action_v2_down_right_image2_option2"
    / "demo"
    / "game_down_right_v2_shoot.png",
    ROOT
    / "references"
    / "silverwolf"
    / "generated"
    / "action_v2_down_right_image2_option2"
    / "demo"
    / "game_down_moving_shoot_runtime_fx.png",
    ROOT
    / "references"
    / "silverwolf"
    / "generated"
    / "action_v2_down_right_image2_option2"
    / "demo"
    / "game_weapon_rig_debug_overlay.png",
    ROOT
    / "references"
    / "silverwolf"
    / "generated"
    / "action_v2_down_right_image2_option2"
    / "demo"
    / "game_weapon_rig_pistol.png",
    ROOT
    / "references"
    / "silverwolf"
    / "generated"
    / "action_v2_down_right_image2_option2"
    / "demo"
    / "game_weapon_rig_knife_slash.png",
]


def reset_out() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    for folder in ["gifs", "runtime_screenshots", "contact_sheets", "frames_sample"]:
        (OUT / folder).mkdir(parents=True, exist_ok=True)


def font(size: int) -> ImageFont.ImageFont:
    for name in ["arial.ttf", "segoeui.ttf"]:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def checker(size: tuple[int, int]) -> Image.Image:
    image = Image.new("RGB", size, (246, 248, 252))
    draw = ImageDraw.Draw(image)
    step = 16
    for y in range(0, size[1], step):
        for x in range(0, size[0], step):
            color = (236, 240, 248) if (x // step + y // step) % 2 else (249, 250, 253)
            draw.rectangle((x, y, x + step - 1, y + step - 1), fill=color)
    return image


def variant(direction: str) -> dict[str, object]:
    return FRAME_VARIANTS.get(direction, FRAME_VARIANTS["default"])


def frame_paths(direction: str) -> list[Path]:
    meta = variant(direction)
    return [
        RUN_DIR / f"silverwolf_run_{direction}_{index:02d}_{meta['version']}.png"
        for index in range(int(meta["count"]))
    ]


def render_sprite(path: Path, label: str, size: tuple[int, int] = (220, 250)) -> Image.Image:
    canvas = checker(size).convert("RGBA")
    draw = ImageDraw.Draw(canvas)
    draw.text((10, 8), label, fill=(25, 31, 46), font=font(16))

    sprite = Image.open(path).convert("RGBA")
    bbox = sprite.getchannel("A").getbbox()
    if bbox:
        sprite = sprite.crop(bbox)
    sprite.thumbnail((172, 186), Image.Resampling.LANCZOS)
    canvas.alpha_composite(sprite, ((size[0] - sprite.width) // 2, size[1] - sprite.height - 18))
    return canvas.convert("P", palette=Image.Palette.ADAPTIVE)


def make_direction_gif(direction: str) -> None:
    paths = [path for path in frame_paths(direction) if path.exists()]
    frames = [render_sprite(path, f"{direction} / {index:02d}") for index, path in enumerate(paths)]
    frames[0].save(
        OUT / "gifs" / f"silverwolf_run_{direction}.gif",
        save_all=True,
        append_images=frames[1:],
        duration=88,
        loop=0,
        optimize=False,
        disposal=2,
    )


def all_direction_frame(tick: int) -> Image.Image:
    cell_w, cell_h = 220, 250
    title_h = 44
    canvas = checker((cell_w * 4, title_h + cell_h * 2)).convert("RGBA")
    draw = ImageDraw.Draw(canvas)
    draw.text((12, 10), "Silver Wolf current run directions", fill=(22, 28, 44), font=font(22))
    for index, direction in enumerate(DIRECTIONS):
        paths = [path for path in frame_paths(direction) if path.exists()]
        if not paths:
            continue
        frame = render_sprite(paths[tick % len(paths)], direction, (cell_w, cell_h)).convert("RGBA")
        canvas.alpha_composite(frame, ((index % 4) * cell_w, title_h + (index // 4) * cell_h))
    return canvas.convert("P", palette=Image.Palette.ADAPTIVE)


def make_all_direction_gif() -> None:
    frames = [all_direction_frame(tick) for tick in range(12)]
    frames[0].save(
        OUT / "gifs" / "silverwolf_run_all_directions.gif",
        save_all=True,
        append_images=frames[1:],
        duration=88,
        loop=0,
        optimize=False,
        disposal=2,
    )


def make_contact_copy() -> None:
    if CONTACT.exists():
        shutil.copy2(CONTACT, OUT / "contact_sheets" / CONTACT.name)


def copy_runtime_screenshots() -> None:
    for path in RUNTIME_SCREENSHOTS:
        if path.exists():
            shutil.copy2(path, OUT / "runtime_screenshots" / path.name)


def copy_samples() -> None:
    for direction in DIRECTIONS:
        for path in frame_paths(direction)[:2]:
            if path.exists():
                shutil.copy2(path, OUT / "frames_sample" / path.name)


def write_report_template() -> None:
    text = """# Silver Wolf Current Audit

结论：待审查。

## 审查目标

银狼是当前项目主线角色。本次审查只检查现有素材和运行效果，不引入三月七。

优先查看：

- `gifs/silverwolf_run_all_directions.gif`
- `contact_sheets/silverwolf_action_normalized_8dir_contact_v1.png`
- `runtime_screenshots/game_down_right_v2_run.png`
- `runtime_screenshots/game_down_right_v2_shoot.png`
- `runtime_screenshots/game_weapon_rig_debug_overlay.png`

## 检查项

- 8 向方向可读性。
- 每个方向脚底基线是否稳定。
- 每个方向头身比例是否稳定。
- 跑步循环是否像在跑，不像滑行。
- `down_right` 6 帧版本是否优于旧 4 帧。
- 移动射击时角色脚步是否还在动。
- 武器握点是否贴手。
- 枪口点是否贴合枪口。
- 武器层级是否正确。
- 手部遮罩是否需要美术化。

## 逐方向记录

- `right`:
- `up_right`:
- `up`:
- `up_left`:
- `left`:
- `down_left`:
- `down`:
- `down_right`:

## 武器记录

- Rifle:
- Pistol:
- Knife:

## P0 必须先修

- 待填。

## P1 接入前优化

- 待填。

## P2 后续抛光

- 待填。

## 下一步

- 从 P0 第一项开始修。
"""
    (OUT / "README.md").write_text(text, encoding="utf-8")


def write_review_board() -> None:
    gif_cards = "\n".join(
        f'<figure><img src="gifs/silverwolf_run_{direction}.gif"><figcaption>{direction}</figcaption></figure>'
        for direction in DIRECTIONS
    )
    runtime_cards = "\n".join(
        f'<figure><img src="runtime_screenshots/{path.name}"><figcaption>{path.stem}</figcaption></figure>'
        for path in RUNTIME_SCREENSHOTS
        if (OUT / "runtime_screenshots" / path.name).exists()
    )
    html = f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Silver Wolf Current Audit</title>
  <style>
    body {{ margin: 0; background: #f5f7fb; color: #151927; font-family: Inter, "Segoe UI", Arial, sans-serif; }}
    header {{ padding: 26px 34px; background: #0e1324; color: #f7fbff; }}
    header h1 {{ margin: 0 0 8px; font-size: 28px; }}
    header p {{ margin: 0; color: #c8d4f0; }}
    main {{ padding: 24px 34px 60px; }}
    h2 {{ margin: 0 0 14px; }}
    section {{ margin-bottom: 34px; }}
    .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 16px; }}
    .wide {{ grid-template-columns: repeat(auto-fit, minmax(440px, 1fr)); }}
    figure {{ margin: 0; padding: 12px; border: 1px solid #dae2f0; border-radius: 8px; background: white; }}
    img {{ width: 100%; height: auto; display: block; object-fit: contain; background: #edf2f8; }}
    figcaption {{ margin-top: 10px; font-size: 13px; color: #33405c; }}
  </style>
</head>
<body>
  <header>
    <h1>Silver Wolf Current Audit</h1>
    <p>Use this board to decide the first polish target before generating new Silver Wolf assets.</p>
  </header>
  <main>
    <section>
      <h2>All Directions</h2>
      <div class="grid wide">
        <figure><img src="gifs/silverwolf_run_all_directions.gif"><figcaption>All run directions</figcaption></figure>
      </div>
    </section>
    <section>
      <h2>Contact Sheet</h2>
      <div class="grid wide">
        <figure><img src="contact_sheets/silverwolf_action_normalized_8dir_contact_v1.png"><figcaption>Current accepted contact sheet</figcaption></figure>
      </div>
    </section>
    <section>
      <h2>Direction Loops</h2>
      <div class="grid">{gif_cards}</div>
    </section>
    <section>
      <h2>Runtime Screenshots</h2>
      <div class="grid wide">{runtime_cards}</div>
    </section>
  </main>
</body>
</html>
"""
    (OUT / "review_board.html").write_text(html, encoding="utf-8")


def main() -> None:
    reset_out()
    make_contact_copy()
    copy_runtime_screenshots()
    copy_samples()
    for direction in DIRECTIONS:
        make_direction_gif(direction)
    make_all_direction_gif()
    write_report_template()
    write_review_board()
    manifest = {
        "created": date.today().isoformat(),
        "out": str(OUT),
        "purpose": "Current Silver Wolf asset and runtime audit package.",
        "open_first": [
            "review_board.html",
            "README.md",
            "gifs/silverwolf_run_all_directions.gif",
        ],
        "directions": DIRECTIONS,
        "frame_variants": FRAME_VARIANTS,
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(OUT)


if __name__ == "__main__":
    main()

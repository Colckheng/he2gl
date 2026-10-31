from __future__ import annotations

import json
import shutil
from datetime import date
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(r"D:\github\he2gl")
DESKTOP = Path.home() / "Desktop"
PACKAGE = DESKTOP / "Gemini_Review_Package_March7_20260602"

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

SILVERWOLF_FRAME_VARIANTS = {
    "default": {"count": 4, "version": "v1"},
    "down_right": {"count": 6, "version": "v2"},
}

MARCH7_FRAME_VARIANTS = {
    "default": {"count": 4, "version": "v1"},
}

ASSETS = {
    "silverwolf_contact": ROOT
    / "references"
    / "silverwolf"
    / "generated"
    / "action_normalized_v2"
    / "demo"
    / "silverwolf_action_normalized_8dir_contact_v1.png",
    "march7_contact": ROOT
    / "references"
    / "march7th"
    / "generated"
    / "action_normalized_v1"
    / "demo"
    / "march7th_action_normalized_8dir_contact_v1.png",
    "march7_raw": ROOT
    / "references"
    / "march7th"
    / "generated"
    / "run_8dir_v2_raw"
    / "chatgpt_generated_option_1_887x1774.png",
    "march7_style": ROOT
    / "references"
    / "march7th"
    / "generated"
    / "run_8dir_v1b_raw"
    / "chatgpt_image_05_1254x1254.png",
    "march7_reference": ROOT
    / "references"
    / "march7th"
    / "source"
    / "march7th_reference_contact_sheet.jpg",
}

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
    / "game_weapon_rig_pistol.png",
    ROOT
    / "references"
    / "silverwolf"
    / "generated"
    / "action_v2_down_right_image2_option2"
    / "demo"
    / "game_weapon_rig_knife_slash.png",
]

WEAPON_FILES = [
    ROOT
    / "public"
    / "assets"
    / "sprites"
    / "weapons"
    / "universal_set_v1"
    / "universal_primary_compact_rifle_right_v1.png",
    ROOT
    / "public"
    / "assets"
    / "sprites"
    / "weapons"
    / "universal_set_v1"
    / "universal_secondary_tactical_pistol_right_v1.png",
    ROOT
    / "public"
    / "assets"
    / "sprites"
    / "weapons"
    / "universal_set_v1"
    / "universal_melee_combat_knife_right_v1.png",
    ROOT / "public" / "assets" / "data" / "weapon_rig_manifest_v1.json",
]


def ensure_clean_package() -> None:
    if PACKAGE.exists():
        shutil.rmtree(PACKAGE)
    for name in [
        "00_prompt_for_gemini",
        "01_project_standard_silverwolf",
        "02_candidate_march7th",
        "03_animation_gifs/silverwolf",
        "03_animation_gifs/march7th",
        "04_runtime_screenshots",
        "05_weapon_context",
    ]:
        (PACKAGE / name).mkdir(parents=True, exist_ok=True)


def copy_file(src: Path, dest_dir: Path, new_name: str | None = None) -> Path | None:
    if not src.exists():
        return None
    dest = dest_dir / (new_name or src.name)
    shutil.copy2(src, dest)
    return dest


def load_font(size: int) -> ImageFont.ImageFont:
    for candidate in ["arial.ttf", "segoeui.ttf"]:
        try:
            return ImageFont.truetype(candidate, size)
        except OSError:
            pass
    return ImageFont.load_default()


def checker(size: tuple[int, int]) -> Image.Image:
    width, height = size
    image = Image.new("RGB", size, (246, 248, 252))
    draw = ImageDraw.Draw(image)
    step = 16
    for y in range(0, height, step):
        for x in range(0, width, step):
            color = (235, 239, 246) if (x // step + y // step) % 2 else (248, 250, 253)
            draw.rectangle((x, y, x + step - 1, y + step - 1), fill=color)
    return image


def sprite_frame(path: Path, label: str, canvas_size: tuple[int, int] = (220, 250)) -> Image.Image:
    canvas = checker(canvas_size).convert("RGBA")
    draw = ImageDraw.Draw(canvas)
    font = load_font(16)
    draw.text((10, 8), label, fill=(27, 34, 48), font=font)

    sprite = Image.open(path).convert("RGBA")
    alpha_box = sprite.getchannel("A").getbbox()
    if alpha_box:
        sprite = sprite.crop(alpha_box)
    sprite.thumbnail((170, 185), Image.Resampling.LANCZOS)
    x = (canvas_size[0] - sprite.width) // 2
    y = canvas_size[1] - sprite.height - 18
    canvas.alpha_composite(sprite, (x, y))
    return canvas.convert("P", palette=Image.Palette.ADAPTIVE)


def frame_paths(character: str, direction: str) -> list[Path]:
    if character == "silverwolf":
        variant = SILVERWOLF_FRAME_VARIANTS.get(direction, SILVERWOLF_FRAME_VARIANTS["default"])
        base = ROOT / "public" / "assets" / "sprites" / "silverwolf" / "run"
        return [
            base / f"silverwolf_run_{direction}_{index:02d}_{variant['version']}.png"
            for index in range(int(variant["count"]))
        ]

    variant = MARCH7_FRAME_VARIANTS["default"]
    base = ROOT / "public" / "assets" / "sprites" / "march7th" / "run"
    return [
        base / f"march7th_run_{direction}_{index:02d}_{variant['version']}.png"
        for index in range(int(variant["count"]))
    ]


def make_direction_gif(character: str, direction: str, out_path: Path) -> Path | None:
    paths = [path for path in frame_paths(character, direction) if path.exists()]
    if not paths:
        return None
    frames = [sprite_frame(path, f"{character} / {direction} / {index:02d}") for index, path in enumerate(paths)]
    frames[0].save(
        out_path,
        save_all=True,
        append_images=frames[1:],
        duration=95,
        loop=0,
        optimize=False,
        disposal=2,
    )
    return out_path


def all_direction_frame(character: str, tick: int) -> Image.Image:
    cell_w, cell_h = 220, 250
    title_h = 42
    canvas = checker((cell_w * 4, title_h + cell_h * 2)).convert("RGBA")
    draw = ImageDraw.Draw(canvas)
    title_font = load_font(22)
    draw.text((12, 10), f"{character} - all run directions", fill=(20, 26, 40), font=title_font)

    for index, direction in enumerate(DIRECTIONS):
        paths = [path for path in frame_paths(character, direction) if path.exists()]
        if not paths:
            continue
        frame_path = paths[tick % len(paths)]
        frame = sprite_frame(frame_path, direction, (cell_w, cell_h)).convert("RGBA")
        x = (index % 4) * cell_w
        y = title_h + (index // 4) * cell_h
        canvas.alpha_composite(frame, (x, y))
    return canvas.convert("P", palette=Image.Palette.ADAPTIVE)


def make_all_direction_gif(character: str, out_path: Path) -> Path:
    frames = [all_direction_frame(character, tick) for tick in range(12)]
    frames[0].save(
        out_path,
        save_all=True,
        append_images=frames[1:],
        duration=95,
        loop=0,
        optimize=False,
        disposal=2,
    )
    return out_path


def make_comparison_image(out_path: Path) -> Path:
    left = Image.open(ASSETS["silverwolf_contact"]).convert("RGB")
    right = Image.open(ASSETS["march7_contact"]).convert("RGB")
    target_w = 720
    left.thumbnail((target_w, 1280), Image.Resampling.LANCZOS)
    right.thumbnail((target_w, 1280), Image.Resampling.LANCZOS)
    width = left.width + right.width + 36
    height = max(left.height, right.height) + 74
    canvas = Image.new("RGB", (width, height), (246, 248, 252))
    draw = ImageDraw.Draw(canvas)
    font = load_font(24)
    draw.text((10, 12), "Accepted baseline: Silver Wolf", fill=(22, 29, 46), font=font)
    draw.text((left.width + 28, 12), "Candidate: March 7th", fill=(22, 29, 46), font=font)
    canvas.paste(left, (10, 58))
    canvas.paste(right, (left.width + 26, 58))
    canvas.save(out_path)
    return out_path


def write_text_files() -> None:
    prompt = """# Gemini审查提示词

你现在是一个 2.5D 俯视角射击游戏的美术资产审查员。请严格审查这个文件夹里的素材，不要泛泛夸奖。

项目目标：
- 浏览器 Phaser 原型，2.5D 俯视角，视角类似 MOBA/英雄联盟的角色读图方式。
- 角色是 Q 版纸片人 sprite，不是立绘；优先游戏内可读性、方向识别和动作流畅度。
- 银狼素材是当前项目的已接受基准；三月七是候选素材，需要判断是否达到同等进度。
- 武器目前采用独立通用武器挂载方案，所以三月七手里不应该有明显武器残留。

请优先查看：
1. `review_board.html`
2. `06_comparison_contact_sheets.png`
3. `03_animation_gifs/march7th/march7th_all_directions.gif`
4. `03_animation_gifs/silverwolf/silverwolf_all_directions.gif`
5. `02_candidate_march7th/march7th_action_normalized_8dir_contact_v1.png`

审查维度：
- 角色身份：是否像三月七，是否保留粉发、蓝白粉服装、轻快少女感。
- 项目风格：是否和银狼基准属于同一套游戏素材。
- 方向可读性：8 个方向是否成立，尤其 up_right/up_left/down_left/down_right。
- 动作流畅度：每个方向 4 帧是否像奔跑循环，是否像静态重复。
- 尺寸稳定性：帧间身高、头大小、脚底基准线是否稳定。
- 技术残留：是否有背景、绿边、武器、断肢、多肢、手脚错位。
- 接入建议：能否直接接入 Phaser 预览，还是哪些方向必须重做。

请按这个格式输出：

结论：通过 / 不通过 / 可临时接入但需重做部分方向

P0 必须修：
- ...

P1 接入前建议修：
- ...

P2 后续优化：
- ...

逐项评分（1-5）：
- 角色身份：
- 项目风格一致性：
- 方向可读性：
- 动作流畅度：
- 尺寸稳定性：
- 技术干净度：

逐方向判断：
- right：
- up_right：
- up：
- up_left：
- left：
- down_left：
- down：
- down_right：

下一步建议：
- 如果通过：说明可以进入 Phaser 预览。
- 如果不通过：明确应重新生成哪些方向，并说明是否可以通过镜像/裁切/重排修复。
"""

    readme = """# Gemini Review Package - March 7th

这个文件夹是给 Gemini 做游戏美术审查用的素材包。

打开顺序：
1. `review_board.html`
2. `00_prompt_for_gemini/Gemini审查提示词.md`
3. 上传或拖给 Gemini：`06_comparison_contact_sheets.png`、两个 `all_directions.gif`、三月七 contact sheet。

关键上下文：
- 银狼是已接受基准。
- 三月七当前候选还没有放行；此前 GPT 审查认为四个主方向基本可用，但四个斜方向不够成立。
- 本包的目标是让 Gemini 独立复审，并给出重做/保留建议。

目录：
- `01_project_standard_silverwolf`: 银狼基准图。
- `02_candidate_march7th`: 三月七候选图、原始图、参考图。
- `03_animation_gifs`: 逐方向循环 GIF 和 8 向总览 GIF。
- `04_runtime_screenshots`: 银狼当前 Phaser 原型截图，说明已接受运行进度。
- `05_weapon_context`: 通用武器与挂载 manifest。
"""

    gpt_summary = """# Previous GPT Review Summary

结论：不通过。

主要问题：
- down_left / down_right 不像真正的斜下奔跑，更像普通侧跑。
- up_right / up_left 更接近正背面，斜后方向读图不够强。
- 部分方向有复用感，游戏内方向反馈会不清楚。
- 每行 4 帧有轻微腿部变化，但动作幅度偏小。

可接受点：
- 三月七身份基本稳定。
- Q 版纸片人风格接近银狼项目素材。
- 没有明显武器残留。
- right / left / up / down 四个主方向基本可读。

建议：
- 保留主方向用于测试。
- 优先重做 up_right / up_left / down_left / down_right。
- down_left / down_right 不建议只靠镜像修复，因为问题是透视角度不足。
"""

    prompt_en = """# Gemini Review Prompt

You are an art QA reviewer for a 2.5D top-down browser shooter prototype.
Please review the assets in this folder strictly. Do not give generic praise.

Project context:
- Runtime: Phaser browser prototype.
- Camera/readability target: MOBA-like 2.5D top-down character readability.
- Art target: chibi paper-cut / flat sprite character, not a polished character illustration.
- Silver Wolf is the accepted baseline.
- March 7th is the current candidate and should be judged against the Silver Wolf baseline.
- Weapons are mounted separately as universal weapon sprites, so March 7th should not have obvious weapon remnants in her hands.

Open first:
1. `review_board.html`
2. `06_comparison_contact_sheets.png`
3. `03_animation_gifs/march7th/march7th_all_directions.gif`
4. `03_animation_gifs/silverwolf/silverwolf_all_directions.gif`
5. `02_candidate_march7th/march7th_action_normalized_8dir_contact_v1.png`

Review dimensions:
- Character identity: does the candidate read as March 7th?
- Project style: does it match the accepted Silver Wolf game-sprite style?
- Direction readability: do all 8 directions read correctly, especially up_right, up_left, down_left, down_right?
- Motion quality: do the 4 frames per direction form a believable run loop?
- Scale stability: are head size, body height, and foot baseline stable across frames?
- Technical cleanliness: any background residue, green fringe, weapon residue, broken limbs, duplicated limbs, or malformed hands/feet?
- Runtime readiness: can it be brought into Phaser for preview, or which directions must be regenerated first?

Required output format:

Conclusion: Pass / Fail / Temporarily usable but requires partial regeneration

P0 Must Fix:
- ...

P1 Fix Before Runtime Preview:
- ...

P2 Later Polish:
- ...

Scores, 1-5:
- Character identity:
- Project style consistency:
- Direction readability:
- Motion smoothness:
- Scale stability:
- Technical cleanliness:

Direction-by-direction judgment:
- right:
- up_right:
- up:
- up_left:
- left:
- down_left:
- down:
- down_right:

Next step:
- If pass: say it can enter Phaser preview.
- If fail: state exactly which directions should be regenerated, and whether mirror/crop/reorder fixes are enough.
"""

    (PACKAGE / "README.md").write_text(readme, encoding="utf-8")
    (PACKAGE / "00_prompt_for_gemini" / "Gemini审查提示词.md").write_text(prompt, encoding="utf-8-sig")
    (PACKAGE / "00_prompt_for_gemini" / "gemini_review_prompt_en.md").write_text(prompt_en, encoding="utf-8")
    (PACKAGE / "02_candidate_march7th" / "previous_gpt_review_summary.md").write_text(
        gpt_summary, encoding="utf-8-sig"
    )


def html_img(src: str, title: str, note: str = "") -> str:
    return f"""
      <figure>
        <img src="{src}" alt="{title}">
        <figcaption><strong>{title}</strong>{'<br>' + note if note else ''}</figcaption>
      </figure>
    """


def write_review_board() -> None:
    march_gifs = "\n".join(
        html_img(f"03_animation_gifs/march7th/march7th_{direction}.gif", f"March 7th {direction}")
        for direction in DIRECTIONS
    )
    silver_gifs = "\n".join(
        html_img(f"03_animation_gifs/silverwolf/silverwolf_{direction}.gif", f"Silver Wolf {direction}")
        for direction in DIRECTIONS
    )
    runtime = "\n".join(
        html_img(f"04_runtime_screenshots/{path.name}", path.stem.replace("_", " "))
        for path in RUNTIME_SCREENSHOTS
        if (PACKAGE / "04_runtime_screenshots" / path.name).exists()
    )

    html = f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Gemini Review Board - March 7th</title>
  <style>
    :root {{ color-scheme: light; font-family: Inter, "Segoe UI", Arial, sans-serif; }}
    body {{ margin: 0; background: #f5f7fb; color: #161b2b; }}
    header {{ padding: 28px 34px; background: #101425; color: #f8fbff; }}
    header h1 {{ margin: 0 0 8px; font-size: 28px; }}
    header p {{ margin: 0; color: #c9d6f2; line-height: 1.6; }}
    main {{ padding: 24px 34px 60px; }}
    section {{ margin: 0 0 32px; }}
    h2 {{ margin: 0 0 14px; font-size: 22px; }}
    .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 16px; }}
    .wide {{ grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); }}
    figure {{ margin: 0; padding: 12px; background: #ffffff; border: 1px solid #dce3ef; border-radius: 8px; }}
    img {{ display: block; width: 100%; height: auto; object-fit: contain; background: #eef2f8; }}
    figcaption {{ margin-top: 10px; font-size: 13px; line-height: 1.45; color: #33405c; }}
    .note {{ max-width: 980px; padding: 14px 16px; background: #fff8dd; border: 1px solid #e4ca73; border-radius: 8px; line-height: 1.65; }}
    code {{ background: #e9edf5; padding: 2px 5px; border-radius: 4px; }}
  </style>
</head>
<body>
  <header>
    <h1>Gemini Review Board - March 7th Sprite QA</h1>
    <p>Silver Wolf is the accepted baseline. March 7th is the candidate. Please judge game readability, direction correctness, animation quality, and whether it has reached the same production stage.</p>
  </header>
  <main>
    <section>
      <h2>Review Prompt</h2>
      <div class="note">Use <code>00_prompt_for_gemini/Gemini审查提示词.md</code> as the instruction. The known risk is diagonal direction readability for March 7th.</div>
    </section>
    <section>
      <h2>Side-by-side Contact Sheet</h2>
      <div class="grid wide">
        {html_img("06_comparison_contact_sheets.png", "Silver Wolf baseline vs March 7th candidate")}
      </div>
    </section>
    <section>
      <h2>All Direction GIFs</h2>
      <div class="grid wide">
        {html_img("03_animation_gifs/silverwolf/silverwolf_all_directions.gif", "Silver Wolf accepted baseline")}
        {html_img("03_animation_gifs/march7th/march7th_all_directions.gif", "March 7th current candidate")}
      </div>
    </section>
    <section>
      <h2>March 7th Direction Loops</h2>
      <div class="grid">{march_gifs}</div>
    </section>
    <section>
      <h2>Silver Wolf Direction Loops</h2>
      <div class="grid">{silver_gifs}</div>
    </section>
    <section>
      <h2>Runtime Context</h2>
      <div class="grid wide">{runtime}</div>
    </section>
    <section>
      <h2>Source and Candidate Images</h2>
      <div class="grid wide">
        {html_img("02_candidate_march7th/march7th_reference_contact_sheet.jpg", "March 7th official/source reference")}
        {html_img("02_candidate_march7th/march7th_style_lock_image2.png", "March 7th style lock generated by image2")}
        {html_img("02_candidate_march7th/march7th_raw_run_sheet_image2.png", "March 7th raw image2 run sheet")}
        {html_img("02_candidate_march7th/march7th_action_normalized_8dir_contact_v1.png", "March 7th processed candidate")}
      </div>
    </section>
  </main>
</body>
</html>
"""
    (PACKAGE / "review_board.html").write_text(html, encoding="utf-8")


def main() -> None:
    ensure_clean_package()

    copied: dict[str, str] = {}
    copied["silverwolf_contact"] = str(
        copy_file(
            ASSETS["silverwolf_contact"],
            PACKAGE / "01_project_standard_silverwolf",
            "silverwolf_action_normalized_8dir_contact_v1.png",
        )
    )
    copied["march7_contact"] = str(
        copy_file(
            ASSETS["march7_contact"],
            PACKAGE / "02_candidate_march7th",
            "march7th_action_normalized_8dir_contact_v1.png",
        )
    )
    copy_file(ASSETS["march7_raw"], PACKAGE / "02_candidate_march7th", "march7th_raw_run_sheet_image2.png")
    copy_file(ASSETS["march7_style"], PACKAGE / "02_candidate_march7th", "march7th_style_lock_image2.png")
    copy_file(ASSETS["march7_reference"], PACKAGE / "02_candidate_march7th", "march7th_reference_contact_sheet.jpg")

    for screenshot in RUNTIME_SCREENSHOTS:
        copy_file(screenshot, PACKAGE / "04_runtime_screenshots")
    for weapon_file in WEAPON_FILES:
        copy_file(weapon_file, PACKAGE / "05_weapon_context")

    for character in ["silverwolf", "march7th"]:
        out_dir = PACKAGE / "03_animation_gifs" / character
        for direction in DIRECTIONS:
            make_direction_gif(character, direction, out_dir / f"{character}_{direction}.gif")
        make_all_direction_gif(character, out_dir / f"{character}_all_directions.gif")

    make_comparison_image(PACKAGE / "06_comparison_contact_sheets.png")
    write_text_files()
    write_review_board()

    manifest = {
        "created": date.today().isoformat(),
        "package": str(PACKAGE),
        "project_root": str(ROOT),
        "purpose": "Gemini visual QA package for March 7th sprite progress against Silver Wolf baseline.",
        "open_first": [
            "review_board.html",
            "00_prompt_for_gemini/Gemini审查提示词.md",
            "00_prompt_for_gemini/gemini_review_prompt_en.md",
            "06_comparison_contact_sheets.png",
            "03_animation_gifs/march7th/march7th_all_directions.gif",
            "03_animation_gifs/silverwolf/silverwolf_all_directions.gif",
        ],
        "known_current_issue": "Previous GPT review rejected March 7th because diagonal directions were not readable enough.",
    }
    (PACKAGE / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(PACKAGE)


if __name__ == "__main__":
    main()

"""Build a versioned asset audit. Existing outputs are never replaced."""
from __future__ import annotations
import argparse
import hashlib
import html
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
STEP_MS = 20
CELL = (230, 270)
SCALE = 0.28
TOP = 32


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def reserve_output(out):
    out.parent.mkdir(parents=True, exist_ok=True)
    out.mkdir()  # EEXIST protects old captures and manual review notes.


def font(size):
    for name in ("segoeui.ttf", "arial.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def checker(size):
    image = Image.new("RGBA", size, (246, 248, 252, 255))
    draw = ImageDraw.Draw(image)
    for y in range(0, size[1], 16):
        for x in range(0, size[0], 16):
            if (x // 16 + y // 16) % 2:
                draw.rectangle((x, y, x + 15, y + 15), fill=(233, 237, 244, 255))
    return image


def sample(weights, phase_ms, cycle_ms, blend_start):
    position = phase_ms % cycle_ms / cycle_ms * sum(weights)
    cursor = 0.0
    for frame, weight in enumerate(weights):
        if position <= cursor + weight or frame == len(weights) - 1:
            local = (position - cursor) / weight
            t = max(0.0, min(1.0, (local - blend_start) / (1.0 - blend_start)))
            return frame, (frame + 1) % len(weights), t * t * (3 - 2 * t)
        cursor += weight
    raise ValueError("Empty frame weights")


def fixed_sprite(image):
    return image.resize((round(image.width * SCALE), round(image.height * SCALE)), Image.Resampling.LANCZOS)


def cell(image, label, origin):
    canvas = checker(CELL)
    draw = ImageDraw.Draw(canvas)
    draw.text((8, 8), label, fill="#17243a", font=font(14))
    rendered = fixed_sprite(image)  # Never crop/fill an individual alpha bbox.
    x = (CELL[0] - rendered.width) // 2
    canvas.alpha_composite(rendered, (x, TOP))
    ax, ay = x + rendered.width * origin["x"], TOP + rendered.height * origin["y"]
    draw.line((ax - 5, ay, ax + 5, ay), fill="#da4265")
    draw.line((ax, ay - 5, ax, ay + 5), fill="#da4265")
    draw.text((8, CELL[1] - 18), "fixed canvas / scale / origin", fill="#495a73", font=font(11))
    return canvas


def load_sources(public, config):
    sources, manifest = {}, []
    for direction in config["directions"]:
        variants = config["frameVariants"]["run"]
        variant = variants.get(direction, variants["default"])
        frames = []
        for frame in range(variant["count"]):
            relative = Path("assets/sprites/silverwolf/run") / f"silverwolf_run_{direction}_{frame:02d}_{variant['version']}.png"
            source = public / relative
            with Image.open(source) as loaded:
                image = loaded.convert("RGBA")
            if image.size != (config["canvasSize"], config["canvasSize"]):
                raise ValueError(f"Unexpected source size: {source}: {image.size}")
            frames.append(image)
            manifest.append({"direction": direction, "index": frame, "version": variant["version"],
                             "path": relative.as_posix(), "sha256": sha256(source), "size": image.size,
                             "alpha_bbox": image.getchannel("A").getbbox()})
        sources[direction] = frames
    return sources, manifest


def sampled_cell(frames, config, direction, phase):
    weights = config["frameWeights"][str(len(frames))]
    frame, next_frame, blend = sample(weights, phase, config["runCycleMs"], config["blendStart"])
    body = frames[frame].copy()
    profile = config.get("bodyAnimationProfiles", {}).get("run_unarmed", {}).get(direction, {})
    blend_strength = profile.get("blendStrength", config["blendStrength"])
    if blend > 0.02 and blend_strength > 0:
        overlay = frames[next_frame].copy()
        strength = blend * blend_strength
        overlay.putalpha(overlay.getchannel("A").point(lambda v: round(v * strength)))
        body.alpha_composite(overlay)
    return cell(body, f"{direction} / {phase:03d}ms", config["origin"])


def write_gif(frames, destination):
    frames[0].save(destination, save_all=True, append_images=frames[1:], duration=STEP_MS,
                   loop=0, optimize=False, disposal=2)


def validate_runtime(runtime, public, sources):
    if runtime is None:
        return
    if not runtime.is_dir():
        raise ValueError(f"Runtime directory missing: {runtime}")
    snapshot = runtime.parent / "snapshot_manifest.json"
    if not snapshot.exists():
        raise ValueError("Runtime source needs snapshot_manifest.json in its parent directory")
    recorded = {item["path"]: item["sha256"] for item in json.loads(snapshot.read_text(encoding="utf-8"))}
    for entry in sources:
        if recorded.get("public/" + entry["path"]) != entry["sha256"]:
            raise ValueError(f"Runtime/asset mismatch: {entry['path']}")
    for relative in ("game.js", "assets/data/silverwolf_runtime_v1.json"):
        if recorded.get("public/" + relative) != sha256(public / relative):
            raise ValueError(f"Runtime/source mismatch: {relative}; use matching --public-dir snapshot/public")


def copy_runtime(runtime, out):
    if runtime is None:
        return {"status": "not_supplied", "files": []}
    copied = []
    for source in sorted(runtime.rglob("*")):
        relative = source.relative_to(runtime)
        if "screencast" in relative.parts or not source.is_file():
            continue
        if source.suffix.lower() not in {".png", ".jpg", ".webp", ".mp4", ".webm", ".json"}:
            continue
        target = out / "runtime" / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
        copied.append({"source": str(source.resolve()), "path": target.relative_to(out).as_posix(), "sha256": sha256(source)})
    if not copied:
        raise ValueError("No runtime evidence in supplied directory")
    return {"status": "supplied_not_automatically_accepted", "source": str(runtime.resolve()), "files": copied}


def build(out, public, runtime=None):
    config_path = public / "assets/data/silverwolf_runtime_v1.json"
    config = json.loads(config_path.read_text(encoding="utf-8"))
    if config["runCycleMs"] % STEP_MS:
        raise ValueError("This GIF sampler requires a cycle divisible by 20ms")
    sources, source_manifest = load_sources(public, config)
    validate_runtime(runtime, public, source_manifest)
    reserve_output(out)
    for directory in ("gifs", "contact_sheets"):
        (out / directory).mkdir()
    cycle = config["runCycleMs"]
    phases = list(range(0, cycle, STEP_MS))
    all_frames = [checker((CELL[0] * 4, CELL[1] * 2)) for _ in phases]
    contact = checker((CELL[0] * max(map(len, sources.values())), CELL[1] * len(sources)))
    for row, (direction, frames) in enumerate(sources.items()):
        samples = [sampled_cell(frames, config, direction, phase) for phase in phases]
        write_gif(samples, out / "gifs" / f"run_{direction}.gif")
        for tick, rendered in enumerate(samples):
            all_frames[tick].alpha_composite(rendered, ((row % 4) * CELL[0], (row // 4) * CELL[1]))
        for index, image in enumerate(frames):
            contact.alpha_composite(cell(image, f"{direction} / key {index:02d}", config["origin"]),
                                    (index * CELL[0], row * CELL[1]))
    write_gif(all_frames, out / "gifs" / "run_all_directions.gif")
    contact.convert("RGB").save(out / "contact_sheets" / "current_run_keyframes.png")
    runtime_manifest = copy_runtime(runtime, out)
    manifest = {"created": datetime.now(timezone.utc).isoformat(), "public_root": str(public.resolve()),
                "config_sha256": sha256(config_path), "game_sha256": sha256(public / "game.js"),
                "sources": source_manifest, "runtime": runtime_manifest, "visual_status": "pending_review",
                "preview": {"cycle_ms": cycle, "step_ms": STEP_MS, "sampling_fps": 1000 // STEP_MS,
                            "origin": config["origin"], "scale": SCALE,
                            "action_id": "run_unarmed",
                            "note": "Unarmed run body + direction-scoped blend profile; excludes procedural transforms/weapons/FX. GIF is not 60fps evidence."}}
    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (out / "README.md").write_text(
        "# 银狼素材审查包\n\n状态：待人工视觉审查。\n\n"
        "- 联系表来自配置指定的当前跑步帧，未混入历史融合射击素材。\n"
        f"- GIF：{cycle}ms 一循环，20ms 采样；固定完整画布、比例、原点；不是 60fps 凭证。\n"
        f"- 运行证据：{runtime_manifest['status']}。源路径和 SHA-256 见 manifest.json。\n"
        "- 工具拒绝覆盖已有目录，人工结论不会被下一轮构建删除。\n\n## 逐方向审查\n\n" +
        "\n".join(f"- {d}：待审查（方向、脚步、比例、循环、重影）。" for d in config["directions"]) + "\n", encoding="utf-8")
    cards = "".join(f'<figure><img src="gifs/run_{d}.gif"><figcaption>{d}</figcaption></figure>' for d in config["directions"])
    media = []
    for entry in runtime_manifest["files"]:
        url = html.escape(entry["path"], quote=True)
        if url.endswith((".mp4", ".webm")):
            media.append(f'<figure><video controls preload="metadata" src="{url}"></video><figcaption>{url}</figcaption></figure>')
        elif url.endswith("down_right_shoot_run.png"):
            media.append(f'<figure><img src="{url}"><figcaption>{url}</figcaption></figure>')
    page = f'''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>银狼素材审查</title><style>body{{font:16px system-ui;background:#111522;color:#edf5ff;margin:32px}}a{{color:#8edcfa}}.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px}}figure{{margin:0;background:#1d2638;padding:12px;border-radius:8px}}img,video{{display:block;max-width:100%;height:auto}}figcaption{{margin-top:8px}}section{{margin:28px 0}}.wide{{max-width:1000px}}</style>
<h1>银狼素材审查</h1><p>待人工审查 · 固定画布与原点 · {cycle}ms 循环 · GIF 20ms 采样，非 60fps 凭证</p>
<p><a href="README.md">审查记录</a> · <a href="manifest.json">来源与校验清单</a></p>
<section><img class="wide" src="gifs/run_all_directions.gif"></section><section class="grid">{cards}</section>
<section><h2>当前关键帧</h2><img src="contact_sheets/current_run_keyframes.png"></section>
<section><h2>匹配的运行证据</h2><p>{runtime_manifest['status']}</p><div class="grid">{''.join(media)}</div></section></html>'''
    (out / "review_board.html").write_text(page, encoding="utf-8")
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    parser.add_argument("--out", type=Path, default=ROOT / "references/silverwolf/review" / f"asset_audit_{stamp}")
    parser.add_argument("--public-dir", type=Path, default=ROOT / "public")
    parser.add_argument("--runtime-dir", type=Path)
    args = parser.parse_args()
    try:
        result = build(args.out.resolve(), args.public_dir.resolve(), args.runtime_dir.resolve() if args.runtime_dir else None)
    except (FileExistsError, ValueError, FileNotFoundError) as error:
        parser.exit(1, f"Audit refused: {error}\n")
    print(json.dumps({"out": str(args.out.resolve()), "source_frames": len(result["sources"]), "runtime": result["runtime"]["status"]}))


if __name__ == "__main__":
    main()

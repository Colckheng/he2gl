from __future__ import annotations

import argparse
import json
import math
import re
from pathlib import Path

try:
    from PIL import Image, ImageDraw
except ImportError as exc:  # pragma: no cover - only hit when Pillow is absent.
    raise SystemExit("Pillow is required. Install it with: python -m pip install Pillow") from exc


DIRECTIONS = (
    "down",
    "down_right",
    "right",
    "up_right",
    "up",
    "up_left",
    "left",
    "down_left",
)

BACKGROUND = (245, 247, 250, 255)
GUIDE = (174, 184, 196, 180)
SHADOW = (80, 88, 100, 44)

try:
    RESAMPLE_LANCZOS = Image.Resampling.LANCZOS
except AttributeError:  # pragma: no cover - compatibility with older Pillow.
    RESAMPLE_LANCZOS = Image.LANCZOS


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Create circular-path and 8-direction carousel GIF demos from 8-direction run frames."
    )
    parser.add_argument("--frames-dir", required=True, type=Path, help="Directory containing run frame PNG files.")
    parser.add_argument("--prefix", required=True, help="Filename prefix before the direction name.")
    parser.add_argument("--out-dir", required=True, type=Path, help="Directory for generated GIF demos.")
    parser.add_argument("--fps", default=8.0, type=float, help="GIF playback speed. Default: 8.")
    parser.add_argument("--scale", default=1.0, type=float, help="Scale applied to source frames. Default: 1.")
    args = parser.parse_args()

    if args.fps <= 0:
        parser.error("--fps must be greater than 0")
    if args.scale <= 0:
        parser.error("--scale must be greater than 0")
    return args


def scale_image(image: Image.Image, scale: float) -> Image.Image:
    if scale == 1:
        return image.copy()

    width = max(1, round(image.width * scale))
    height = max(1, round(image.height * scale))
    return image.resize((width, height), RESAMPLE_LANCZOS)


def load_frames(frames_dir: Path, prefix: str, scale: float) -> tuple[dict[str, list[Image.Image]], list[int]]:
    if not frames_dir.is_dir():
        raise RuntimeError(f"--frames-dir does not exist or is not a directory: {frames_dir}")

    direction_pattern = "|".join(re.escape(direction) for direction in DIRECTIONS)
    filename_re = re.compile(
        rf"^{re.escape(prefix)}_(?P<direction>{direction_pattern})_(?P<frame>\d{{2}})_v1\.png$"
    )
    indexed_frames: dict[str, dict[int, Image.Image]] = {direction: {} for direction in DIRECTIONS}

    for path in frames_dir.iterdir():
        if not path.is_file():
            continue
        match = filename_re.match(path.name)
        if match is None:
            continue

        direction = match.group("direction")
        frame_index = int(match.group("frame"))
        if frame_index in indexed_frames[direction]:
            raise RuntimeError(f"Duplicate frame for {direction} #{frame_index:02d}")

        with Image.open(path) as image:
            indexed_frames[direction][frame_index] = scale_image(image.convert("RGBA"), scale)

    missing_directions = [direction for direction, frames in indexed_frames.items() if not frames]
    if missing_directions:
        expected = f"{prefix}_<direction>_<frame:02d>_v1.png"
        raise RuntimeError(f"Missing frames for: {', '.join(missing_directions)}. Expected files like {expected}")

    frame_indices = sorted(indexed_frames[DIRECTIONS[0]])
    for direction in DIRECTIONS[1:]:
        direction_indices = sorted(indexed_frames[direction])
        if direction_indices != frame_indices:
            raise RuntimeError(
                f"Frame indices for {direction} do not match {DIRECTIONS[0]}: "
                f"{direction_indices} != {frame_indices}"
            )

    frames_by_direction = {
        direction: [indexed_frames[direction][frame_index] for frame_index in frame_indices]
        for direction in DIRECTIONS
    }
    return frames_by_direction, frame_indices


def get_alpha_bbox(image: Image.Image) -> tuple[int, int, int, int]:
    bbox = image.getchannel("A").getbbox()
    if bbox is None:
        raise RuntimeError("Encountered an empty transparent frame.")
    return bbox


def measure_visible_size(frames_by_direction: dict[str, list[Image.Image]]) -> tuple[int, int]:
    max_width = 1
    max_height = 1
    for frames in frames_by_direction.values():
        for frame in frames:
            left, top, right, bottom = get_alpha_bbox(frame)
            max_width = max(max_width, right - left)
            max_height = max(max_height, bottom - top)
    return max_width, max_height


def measure_anchor_extents(frames_by_direction: dict[str, list[Image.Image]]) -> tuple[int, int, int, int]:
    """Measure visible extents around the foot anchor used by composite_at_anchor."""
    left_extent = 1
    right_extent = 1
    above_extent = 1
    below_extent = 1
    for frames in frames_by_direction.values():
        for frame in frames:
            left, top, right, bottom = get_alpha_bbox(frame)
            foot_x = (left + right) / 2
            foot_y = bottom
            left_extent = max(left_extent, math.ceil(foot_x - left))
            right_extent = max(right_extent, math.ceil(right - foot_x))
            above_extent = max(above_extent, math.ceil(foot_y - top))
            below_extent = max(below_extent, math.ceil(bottom - foot_y))
    return left_extent, right_extent, above_extent, below_extent


def draw_shadow(canvas: Image.Image, anchor: tuple[float, float], visible_width: int) -> None:
    draw = ImageDraw.Draw(canvas, "RGBA")
    shadow_width = max(12, round(visible_width * 0.5))
    shadow_height = max(4, round(shadow_width * 0.18))
    x, y = anchor
    draw.ellipse(
        (
            round(x - shadow_width / 2),
            round(y - shadow_height / 2),
            round(x + shadow_width / 2),
            round(y + shadow_height / 2),
        ),
        fill=SHADOW,
    )


def composite_at_anchor(canvas: Image.Image, frame: Image.Image, anchor: tuple[float, float]) -> None:
    left, top, right, bottom = get_alpha_bbox(frame)
    foot_x = (left + right) / 2
    foot_y = bottom
    paste_xy = (round(anchor[0] - foot_x), round(anchor[1] - foot_y))
    draw_shadow(canvas, anchor, right - left)
    canvas.alpha_composite(frame, paste_xy)


def make_circle_background(size: tuple[int, int], center: tuple[float, float], radius: float) -> Image.Image:
    background = Image.new("RGBA", size, BACKGROUND)
    draw = ImageDraw.Draw(background, "RGBA")
    cx, cy = center
    draw.ellipse(
        (
            round(cx - radius),
            round(cy - radius),
            round(cx + radius),
            round(cy + radius),
        ),
        outline=GUIDE,
        width=2,
    )
    return background


def direction_for_vector(dx: float, dy: float) -> str:
    angle = math.atan2(dx, dy)
    if angle < 0:
        angle += math.tau
    segment = math.tau / len(DIRECTIONS)
    return DIRECTIONS[int(math.floor(angle / segment + 0.5)) % len(DIRECTIONS)]


def make_circle_frames(frames_by_direction: dict[str, list[Image.Image]]) -> tuple[list[Image.Image], tuple[int, int]]:
    visible_width, visible_height = measure_visible_size(frames_by_direction)
    left_extent, right_extent, above_extent, below_extent = measure_anchor_extents(frames_by_direction)
    frame_count = len(frames_by_direction[DIRECTIONS[0]])
    total_steps = len(DIRECTIONS) * frame_count
    radius = max(64, round(max(visible_width, visible_height) * 0.75))
    margin_x = max(left_extent, right_extent) + 24
    margin_top = above_extent + 24
    margin_bottom = below_extent + 36
    canvas_size = (
        max(160, 2 * (radius + margin_x)),
        max(160, margin_top + 2 * radius + margin_bottom),
    )
    center = (canvas_size[0] / 2, margin_top + radius)
    background = make_circle_background(canvas_size, center, radius)
    gif_frames: list[Image.Image] = []

    for step in range(total_steps):
        phi = -math.pi / 2 + math.tau * step / total_steps
        anchor = (
            center[0] + radius * math.cos(phi),
            center[1] + radius * math.sin(phi),
        )
        direction = direction_for_vector(-math.sin(phi), math.cos(phi))
        frame = frames_by_direction[direction][step % frame_count]

        canvas = background.copy()
        composite_at_anchor(canvas, frame, anchor)
        gif_frames.append(canvas)

    return gif_frames, canvas_size


def make_carousel_frames(frames_by_direction: dict[str, list[Image.Image]]) -> tuple[list[Image.Image], tuple[int, int]]:
    visible_width, visible_height = measure_visible_size(frames_by_direction)
    left_extent, right_extent, above_extent, below_extent = measure_anchor_extents(frames_by_direction)
    canvas_size = (
        max(160, left_extent + right_extent + 48),
        max(160, above_extent + below_extent + 60),
    )
    anchor = (canvas_size[0] / 2, canvas_size[1] - below_extent - 30)
    frame_count = len(frames_by_direction[DIRECTIONS[0]])
    gif_frames: list[Image.Image] = []

    for direction in DIRECTIONS:
        for frame_index in range(frame_count):
            canvas = Image.new("RGBA", canvas_size, BACKGROUND)
            composite_at_anchor(canvas, frames_by_direction[direction][frame_index], anchor)
            gif_frames.append(canvas)

    return gif_frames, canvas_size


def save_gif(frames: list[Image.Image], out_path: Path, fps: float) -> None:
    duration_ms = max(1, round(1000 / fps))
    rgb_frames = [frame.convert("RGB") for frame in frames]
    rgb_frames[0].save(
        out_path,
        save_all=True,
        append_images=rgb_frames[1:],
        duration=duration_ms,
        loop=0,
    )


def main() -> None:
    args = parse_args()
    args.out_dir.mkdir(parents=True, exist_ok=True)

    frames_by_direction, frame_indices = load_frames(args.frames_dir, args.prefix, args.scale)

    circle_frames, circle_size = make_circle_frames(frames_by_direction)
    carousel_frames, carousel_size = make_carousel_frames(frames_by_direction)

    circle_path = args.out_dir / f"{args.prefix}_run_circle_demo_v1.gif"
    carousel_path = args.out_dir / f"{args.prefix}_run_8dir_carousel_v1.gif"
    save_gif(circle_frames, circle_path, args.fps)
    save_gif(carousel_frames, carousel_path, args.fps)

    summary = {
        "frames_dir": str(args.frames_dir),
        "prefix": args.prefix,
        "directions": list(DIRECTIONS),
        "frame_indices": frame_indices,
        "fps": args.fps,
        "scale": args.scale,
        "circle_gif": str(circle_path),
        "circle_canvas_size": list(circle_size),
        "carousel_gif": str(carousel_path),
        "carousel_canvas_size": list(carousel_size),
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

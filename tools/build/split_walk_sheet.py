from __future__ import annotations

import argparse
import json
import math
from collections import deque
from pathlib import Path

try:
    from PIL import Image
except ImportError as exc:  # pragma: no cover - only hit when Pillow is absent.
    raise SystemExit("Pillow is required. Install it with: python -m pip install Pillow") from exc


DEFAULT_DIRECTIONS = ("down", "right", "up", "left")
GRID_ROWS = 4
GRID_COLS = 4
BACKGROUND_THRESHOLD = 34

try:
    RESAMPLE_LANCZOS = Image.Resampling.LANCZOS
except AttributeError:  # pragma: no cover - compatibility with older Pillow.
    RESAMPLE_LANCZOS = Image.LANCZOS


def parse_canvas(value: str) -> tuple[int, int]:
    normalized = value.lower().replace("*", "x")
    if "x" in normalized:
        width_text, height_text = normalized.split("x", 1)
        width = int(width_text)
        height = int(height_text)
    else:
        width = height = int(normalized)

    if width <= 0 or height <= 0:
        raise argparse.ArgumentTypeError("--canvas must be a positive integer or WIDTHxHEIGHT")
    return width, height


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Split a 4-direction x 4-frame walk sheet into PNG frames and previews."
    )
    parser.add_argument("--input", required=True, type=Path, help="Source 4-row x 4-column walk sheet.")
    parser.add_argument("--out-dir", required=True, type=Path, help="Directory for PNG frames and previews.")
    parser.add_argument("--prefix", default="silverwolf_walk", help="Filename prefix for generated assets.")
    parser.add_argument(
        "--canvas",
        default=parse_canvas("768"),
        type=parse_canvas,
        help="Output frame canvas size, either N for square or WIDTHxHEIGHT. Default: 768.",
    )
    parser.add_argument("--fps", default=8.0, type=float, help="Preview GIF playback speed. Default: 8.")
    parser.add_argument(
        "--directions",
        default=",".join(DEFAULT_DIRECTIONS),
        help=(
            "Comma-separated row direction names. Must contain 4 values. "
            "Default: down,right,up,left."
        ),
    )
    args = parser.parse_args()

    if args.fps <= 0:
        parser.error("--fps must be greater than 0")
    directions = tuple(direction.strip() for direction in args.directions.split(",") if direction.strip())
    if len(directions) != GRID_ROWS:
        parser.error(f"--directions must contain exactly {GRID_ROWS} comma-separated values")
    args.directions = directions
    return args


def color_distance(color: tuple[int, int, int, int], bg: tuple[int, int, int]) -> float:
    return math.sqrt(sum((color[i] - bg[i]) ** 2 for i in range(3)))


def sample_background(sheet: Image.Image) -> tuple[int, int, int]:
    width, height = sheet.size
    corners = [
        sheet.getpixel((0, 0)),
        sheet.getpixel((width - 1, 0)),
        sheet.getpixel((0, height - 1)),
        sheet.getpixel((width - 1, height - 1)),
    ]
    visible = [color for color in corners if color[3] > 0]
    if not visible:
        return (255, 255, 255)
    return tuple(round(sum(color[i] for color in visible) / len(visible)) for i in range(3))


def remove_border_background(cell: Image.Image, bg: tuple[int, int, int]) -> Image.Image:
    """Remove only border-connected background so light costume details survive."""
    cell = cell.convert("RGBA")
    width, height = cell.size
    src = cell.load()
    visited = bytearray(width * height)
    transparent = bytearray(width * height)
    queue: deque[tuple[int, int]] = deque()

    for x in range(width):
        queue.append((x, 0))
        queue.append((x, height - 1))
    for y in range(height):
        queue.append((0, y))
        queue.append((width - 1, y))

    while queue:
        x, y = queue.popleft()
        if x < 0 or x >= width or y < 0 or y >= height:
            continue
        idx = y * width + x
        if visited[idx]:
            continue
        visited[idx] = 1

        pixel = src[x, y]
        if pixel[3] == 0 or color_distance(pixel, bg) <= BACKGROUND_THRESHOLD:
            transparent[idx] = 1
            queue.append((x + 1, y))
            queue.append((x - 1, y))
            queue.append((x, y + 1))
            queue.append((x, y - 1))

    out = Image.new("RGBA", cell.size, (0, 0, 0, 0))
    dst = out.load()
    for y in range(height):
        for x in range(width):
            idx = y * width + x
            r, g, b, a = src[x, y]
            dst[x, y] = (r, g, b, 0 if transparent[idx] else a)
    return out


def remove_small_alpha_components(image: Image.Image, min_area: int = 5000) -> Image.Image:
    """Drop tiny disconnected alpha islands left by generated sheet overlap."""
    image = image.convert("RGBA")
    width, height = image.size
    alpha = image.getchannel("A")
    alpha_pixels = alpha.load()
    visited = bytearray(width * height)
    keep = bytearray(width * height)

    for y in range(height):
        for x in range(width):
            idx = y * width + x
            if visited[idx] or alpha_pixels[x, y] == 0:
                continue

            queue: deque[tuple[int, int]] = deque([(x, y)])
            visited[idx] = 1
            component: list[tuple[int, int]] = []
            while queue:
                cx, cy = queue.popleft()
                component.append((cx, cy))
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < width and 0 <= ny < height:
                        next_idx = ny * width + nx
                        if not visited[next_idx] and alpha_pixels[nx, ny] > 0:
                            visited[next_idx] = 1
                            queue.append((nx, ny))

            if len(component) >= min_area:
                for cx, cy in component:
                    keep[cy * width + cx] = 1

    output = Image.new("RGBA", image.size, (0, 0, 0, 0))
    src = image.load()
    dst = output.load()
    for y in range(height):
        for x in range(width):
            if keep[y * width + x]:
                dst[x, y] = src[x, y]
    return output


def fit_to_canvas(image: Image.Image, canvas_size: tuple[int, int]) -> Image.Image:
    canvas_width, canvas_height = canvas_size
    scale = min(canvas_width / image.width, canvas_height / image.height)
    resized_size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
    resized = image.resize(resized_size, RESAMPLE_LANCZOS)

    canvas = Image.new("RGBA", canvas_size, (0, 0, 0, 0))
    paste_xy = ((canvas_width - resized.width) // 2, (canvas_height - resized.height) // 2)
    canvas.alpha_composite(resized, paste_xy)
    return canvas


def make_checkerboard(size: tuple[int, int], tile: int = 32) -> Image.Image:
    width, height = size
    colors = ((238, 240, 243, 255), (218, 222, 228, 255))
    image = Image.new("RGBA", size, colors[0])
    pixels = image.load()
    for y in range(height):
        for x in range(width):
            pixels[x, y] = colors[((x // tile) + (y // tile)) % 2]
    return image


def make_preview_strip(frames: list[Image.Image], canvas_size: tuple[int, int]) -> Image.Image:
    canvas_width, canvas_height = canvas_size
    preview = make_checkerboard((canvas_width * len(frames), canvas_height))
    for index, frame in enumerate(frames):
        preview.alpha_composite(frame, (index * canvas_width, 0))
    return preview


def make_preview_gif(
    frames_by_direction: dict[str, list[Image.Image]],
    directions: tuple[str, ...],
    canvas_size: tuple[int, int],
    fps: float,
    out_path: Path,
) -> None:
    canvas_width, canvas_height = canvas_size
    duration_ms = max(1, round(1000 / fps))
    gif_frames: list[Image.Image] = []

    for frame_index in range(GRID_COLS):
        preview = make_checkerboard((canvas_width * len(directions), canvas_height))
        for direction_index, direction in enumerate(directions):
            preview.alpha_composite(frames_by_direction[direction][frame_index], (direction_index * canvas_width, 0))
        gif_frames.append(preview.convert("RGB"))

    gif_frames[0].save(
        out_path,
        save_all=True,
        append_images=gif_frames[1:],
        duration=duration_ms,
        loop=0,
    )


def main() -> None:
    args = parse_args()
    args.out_dir.mkdir(parents=True, exist_ok=True)

    sheet = Image.open(args.input).convert("RGBA")
    width, height = sheet.size
    if width < GRID_COLS or height < GRID_ROWS:
        raise RuntimeError("Input sheet is too small to split into a 4x4 grid.")

    xs = [round(i * width / GRID_COLS) for i in range(GRID_COLS + 1)]
    ys = [round(i * height / GRID_ROWS) for i in range(GRID_ROWS + 1)]
    bg = sample_background(sheet)

    directions = args.directions
    frames_by_direction: dict[str, list[Image.Image]] = {direction: [] for direction in directions}
    strip_frames: list[Image.Image] = []
    outputs: list[str] = []

    for row_index, direction in enumerate(directions):
        for frame_index in range(GRID_COLS):
            cell = sheet.crop((xs[frame_index], ys[row_index], xs[frame_index + 1], ys[row_index + 1]))
            clean_cell = remove_border_background(cell, bg)
            clean_cell = remove_small_alpha_components(clean_cell)
            frame = fit_to_canvas(clean_cell, args.canvas)

            out_path = args.out_dir / f"{args.prefix}_{direction}_{frame_index:02d}_v1.png"
            frame.save(out_path)

            frames_by_direction[direction].append(frame)
            strip_frames.append(frame)
            outputs.append(str(out_path))

    strip_path = args.out_dir / f"{args.prefix}_preview_strip_v1.png"
    gif_path = args.out_dir / f"{args.prefix}_preview_v1.gif"
    make_preview_strip(strip_frames, args.canvas).save(strip_path)
    make_preview_gif(frames_by_direction, directions, args.canvas, args.fps, gif_path)

    summary = {
        "source": str(args.input),
        "sheet_size": [width, height],
        "cell_grid": [GRID_ROWS, GRID_COLS],
        "row_order": list(directions),
        "canvas_size": list(args.canvas),
        "fps": args.fps,
        "frames": outputs,
        "preview_strip": str(strip_path),
        "preview_gif": str(gif_path),
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

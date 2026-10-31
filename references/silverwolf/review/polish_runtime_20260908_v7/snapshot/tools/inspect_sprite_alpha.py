"""Read-only PNG metadata inspection. Does not normalize, edit, or write images."""
import hashlib
import argparse
import json
from pathlib import Path
from PIL import Image


def inspect(file):
    path = Path(file)
    with Image.open(path) as source:
        alpha = source.convert("RGBA").getchannel("A")
        histogram = alpha.histogram()
        return {"path": path.as_posix(), "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                "size": list(source.size), "mode": source.mode,
                "alpha_extrema": alpha.getextrema(),
                "transparent_fraction": histogram[0] / (source.width * source.height),
                "alpha_bboxes": {str(t): alpha.point(lambda v: 255 if v >= t else 0).getbbox()
                                  for t in [1, 16, 128, 255]}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+")
    parser.add_argument("--out", type=Path, help="New metadata JSON; refuses an existing file")
    args = parser.parse_args()
    result = json.dumps([inspect(file) for file in args.files], indent=2) + "\n"
    if args.out:
        with args.out.open("x", encoding="utf-8") as output:
            output.write(result)
        print(f"Metadata saved: {args.out}")
    else:
        print(result)

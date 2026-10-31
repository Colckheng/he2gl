"""Freeze unchanged idle candidates + a local fixed-canvas review; never edit image pixels."""
import argparse
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
TEMPLATES = Path(__file__).with_name("idle_pose_review")


def read_sprite(path):
    path = Path(path)
    data = path.read_bytes()
    with Image.open(io.BytesIO(data)) as image:
        if image.format != "PNG":
            raise ValueError("Review inputs must be PNG")
        alpha = image.convert("RGBA").getchannel("A")
        histogram = alpha.histogram()
        metadata = {"source": path.resolve().as_posix(), "sha256": hashlib.sha256(data).hexdigest(),
                    "size": list(image.size), "mode": image.mode,
                    "alphaExtrema": list(alpha.getextrema()),
                    "transparentFraction": histogram[0] / (image.width * image.height)}
    return data, metadata


def gate(metadata):
    width, height = metadata["size"]
    genuine = metadata["mode"] == "RGBA" and metadata["alphaExtrema"][0] == 0
    content = metadata["alphaExtrema"][1] >= 128
    checks = {"rgbaWithTransparentPixels": genuine, "hasVisibleContent": content,
              "runtimeCanvas768": width == height == 768}
    return {"checks": checks, "technicalReady": all(checks.values()),
            "limitedPreparationEligible": genuine and content and width == height and width >= 768,
            "visualAccepted": False, "promotion": "review-only",
            "note": "Technical checks do not prove clean alpha, identity, contact stability or animation quality."}


def build(base, candidates, out, config_path=ROOT / "public/assets/data/silverwolf_runtime_v1.json"):
    if not candidates:
        raise ValueError("At least one candidate is required")
    config = json.loads(Path(config_path).read_text(encoding="utf-8"))
    # Read and validate before reserving the output; copies use these same hashed bytes.
    inputs = [read_sprite(path) for path in [base, *candidates]]
    if not gate(inputs[0][1])["technicalReady"]:
        raise ValueError("Base must already be a visible 768x768 RGBA sprite with transparent pixels")
    if len({item[1]["sha256"] for item in inputs}) != len(inputs):
        raise ValueError("Duplicate base/candidate bytes are not independent frames")
    templates = {name: (TEMPLATES / name).read_bytes() for name in ["index.html", "review.js"]}
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.mkdir()  # Refuse existing outputs, never overwrite a previous review.
    records = []
    for index, (data, metadata) in enumerate(inputs):
        name = "base.png" if index == 0 else f"candidate_{index:02}.png"
        (out / name).write_bytes(data)
        record = {**metadata, **gate(metadata), "file": name,
                  "label": "当前中性站姿" if index == 0 else f"轻吸气候选 v{index}"}
        prompt = Path(metadata["source"]).with_name("prompt.md")
        if index and prompt.is_file():
            record["prompt"] = f"prompt_{index:02}.md"
            (out / record["prompt"]).write_bytes(prompt.read_bytes())
        records.append(record)
    report = {"schemaVersion": 1, "createdAt": datetime.now(timezone.utc).isoformat(),
              "scope": "Read-only fixed whole-canvas comparison. Original PNG bytes copied unchanged. No extraction, crop, registration, scaling output or runtime integration.",
              "display": {"canvasSize": 768, "gameScale": config["playerScale"],
                          "normalization": "Canvas drawImage display only; entire source canvas maps to 768 logical units",
                          "baseSoleGuides": [[401, 724], [529, 710]],
                          "guideNote": "Manual baseline guides, not measured candidate contacts; approximate +/- 3 source px.",
                          "intendedEditRegion": [365, 386, 205, 126]},
              "base": records[0], "candidates": records[1:],
              "runtimeModified": False, "visualAccepted": False}
    encoded = json.dumps(report, ensure_ascii=False, indent=2)
    (out / "report.json").write_text(encoded + "\n", encoding="utf-8")
    # Escaping also makes embedding unusual source names safe in a script context.
    safe_json = encoded.replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    (out / "review-data.js").write_text("globalThis.IDLE_POSE_REVIEW = " + safe_json + ";\n", encoding="utf-8")
    for name, data in templates.items():
        (out / name).write_bytes(data)
    manifest = {file.name: hashlib.sha256(file.read_bytes()).hexdigest() for file in sorted(out.iterdir())}
    (out / "bundle_hashes.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", type=Path)
    parser.add_argument("candidates", nargs="+", type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    report = build(args.base, args.candidates, args.out)
    print(json.dumps({"out": args.out.as_posix(), "candidates": len(report["candidates"]),
                      "technicallyReady": sum(c["technicalReady"] for c in report["candidates"]),
                      "runtimeModified": False}, indent=2))


if __name__ == "__main__":
    main()

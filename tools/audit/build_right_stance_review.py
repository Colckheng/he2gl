"""Read-only contact sheet. Full canvases, no output sprite extraction or promotion."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from build_idle_pose_review import read_sprite, gate
from restore_character_assets import ROOT, digest


def build(out):
    config_path = ROOT/'public/assets/data/silverwolf_runtime_v1.json'
    config = json.loads(config_path.read_text())
    rows = [
        ('RUN identity reference', ROOT/'public/assets/sprites/silverwolf/run/silverwolf_run_right_00_restored_v1.png'),
        ('CURRENT standing', ROOT/'public/assets/sprites/silverwolf/idle/silverwolf_idle_right_00_restored_v1.png'),
        ('CANDIDATE v1 / RGB rejected', ROOT/'references/silverwolf/review/right_stance_20260913_v1/candidate.png'),
        ('CANDIDATE v2 / RGB rejected', ROOT/'references/silverwolf/review/right_stance_20260913_v2/candidate.png'),
    ]
    inputs = [(label, file, *read_sprite(file)) for label, file in rows]
    out = Path(out)
    out.mkdir(parents=True, exist_ok=False)
    records = []
    # Whole canvas at the same reference size. No silhouette-bound fitting.
    sheet = Image.new('RGB', (1280, 720), '#182337')
    draw = ImageDraw.Draw(sheet)
    for col, (label, file, data, metadata) in enumerate(inputs):
        name = f'source_{col}.png'
        (out/name).write_bytes(data)
        with Image.open(file) as image:
            full = image.convert('RGBA')
        record = {'label': label, **metadata, **gate(metadata), 'copy': name}
        prompt = file.with_name('prompt.md')
        if prompt.is_file():
            record['prompt'] = f'prompt_{col}.md'
            (out/record['prompt']).write_bytes(prompt.read_bytes())
        records.append(record)
        x = col*320
        draw.text((x+10, 10), label, fill='#a9e6e4')
        draw.text((x+10, 30), f'{metadata["mode"]} / {metadata["size"]}', fill='#c4d6e7')
        draw.text((x+10, 49), f'alpha-zero: {metadata["transparentFraction"]:.4%}', fill='#c4d6e7')
        scale, y = config['playerScale'], 88
        size = round(768*scale)
        preview = full.resize((size, size), Image.Resampling.LANCZOS)
        bg = Image.new('RGBA', preview.size, '#432c43')
        bg.alpha_composite(preview)
        sheet.paste(bg.convert('RGB'), (x+(320-size)//2, y))
        draw.text((x+10, y+size+10), f'whole canvas -> 768 units @ {scale}', fill='#c4d6e7')
        # Source details remain available in the copied files, without pretending RGB is alpha.
        draw.text((x+10, 390), 'Dark panel tests transparency.', fill='#c4d6e7')
        draw.text((x+10, 410), 'Checkerboard left visible = failure.', fill='#ffbf78')
        draw.text((x+10, 451), 'No runtime registration applied.', fill='#c4d6e7')
        draw.text((x+10, 471), 'Position differences are not scaled away.', fill='#c4d6e7')
    # Keep the artifact compact; this crops only empty report layout, never source pixels.
    sheet.crop((0, 0, 1280, 520)).save(out/'comparison.png')
    report = {'schemaVersion': 1, 'scope': 'Read-only whole-canvas visual inspection; no alpha changes or sprite output.',
              'configSha256': digest(config_path), 'referenceCanvas': 768, 'displayScale': config['playerScale'],
              'records': records, 'runtimeModified': False, 'visualAccepted': False,
              'observations': [
                  'Both candidates are opaque 1254-square RGB images, not genuine transparent sprites.',
                  'Candidate v1 has a planted pose and broadly larger head than the current standing base, but does not preserve every run-reference accessory detail.',
                  'The alpha-only v2 request still produced RGB and also redrew ponytail gaps and the sleeve emblem.',
                  'Do not infer anatomical equality from whole-canvas scaling or use alpha bbox for opaque RGB artwork.',
              ]}
    (out/'report.json').write_text(json.dumps(report, indent=2)+'\n')
    manifest = {file.name: digest(file) for file in sorted(out.iterdir()) if file.is_file()}
    (out/'bundle_hashes.json').write_text(json.dumps(manifest, indent=2)+'\n')
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    report = build(args.out)
    print(json.dumps({'out': str(args.out), 'candidateReady': sum(r['technicalReady'] for r in report['records'][2:]), 'runtimeModified': False}))

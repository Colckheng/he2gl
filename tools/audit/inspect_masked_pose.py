"""Inspect authorized masks without changing the source or producing runtime assets."""
import argparse
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from restore_character_assets import digest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', required=True, type=Path)
    parser.add_argument('--image', required=True, type=Path)
    parser.add_argument('--mask', required=True, type=Path)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    with Image.open(args.source) as im: source = im.convert('RGBA')
    with Image.open(args.image) as im: image = im.convert('RGBA')
    with Image.open(args.mask) as im: mask = im.convert('L')
    a, b, m = np.asarray(source), np.asarray(image), np.asarray(mask) > 0
    args.out.mkdir(parents=True, exist_ok=False)
    checks = {'sameCanvas': source.size == image.size == mask.size,
              'rgbExactlyPreserved': bool(np.array_equal(a[:, :, :3], b[:, :, :3])),
              'unmaskedRgbaExactlyPreserved': bool(np.array_equal(a[~m], b[~m])),
              'allMaskedAlphaZero': bool(np.all(b[m, 3] == 0)),
              'alphaChangesExactlyMatchMask': bool(np.array_equal(a[:, :, 3] != b[:, :, 3], m))}
    for name, color in [('dark', '#192735'), ('light', '#e8decd')]:
        bg = Image.new('RGBA', image.size, color)
        bg.alpha_composite(image)
        bg.convert('RGB').save(args.out/f'{name}.png')
        for region, box in [('hair', (330, 100, 970, 560)), ('body', (570, 460, 970, 900)), ('boots', (550, 960, 1000, 1220))]:
            detail = bg.crop(box).convert('RGB')
            pen = ImageDraw.Draw(detail)
            for x in range((box[0]//50+1)*50, box[2], 50):
                pen.line((x-box[0], 0, x-box[0], detail.height), fill='#578e8e')
                pen.text((x-box[0]+2, 1), str(x), fill='#ffb957')
            for y in range((box[1]//50+1)*50, box[3], 50):
                pen.line((0, y-box[1], detail.width, y-box[1]), fill='#578e8e')
                pen.text((1, y-box[1]+1), str(y), fill='#ffb957')
            detail.save(args.out/f'{name}_{region}_coordinates.png')
    report = {'sourceSha256': digest(args.source), 'imageSha256': digest(args.image), 'maskSha256': digest(args.mask),
              'checks': checks, 'summary': {'checks': len(checks), 'failed': [k for k,v in checks.items() if not v],
              'alphaZeroPixels': int(np.count_nonzero(b[:, :, 3] == 0)), 'visiblePixels': int(np.count_nonzero(b[:, :, 3] > 0))},
              'note': 'Pixel preservation checks do not replace visual inspection of background topology and fine character edges.'}
    (args.out/'report.json').write_text(json.dumps(report, indent=2)+'\n')
    print(json.dumps(report['summary']))
    if report['summary']['failed']: raise SystemExit(1)


if __name__ == '__main__': main()

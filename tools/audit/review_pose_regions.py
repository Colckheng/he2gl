"""Read-only coordinate crops for manual pose masking; never produces sprites."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from restore_character_assets import digest


def build(source, out):
    out.mkdir(parents=True, exist_ok=False)
    with Image.open(source) as im:
        rgb = im.convert('RGB')
    regions = {'hair': (320, 100, 970, 560), 'body': (470, 440, 990, 900),
               'boots': (390, 930, 980, 1220)}
    for name, box in regions.items():
        crop = rgb.crop(box)
        draw = ImageDraw.Draw(crop)
        for x in range((box[0] // 50 + 1) * 50, box[2], 50):
            draw.line((x-box[0], 0, x-box[0], crop.height), fill='#578e8e')
            draw.text((x-box[0]+2, 1), str(x), fill='#b23e1b')
        for y in range((box[1] // 50 + 1) * 50, box[3], 50):
            draw.line((0, y-box[1], crop.width, y-box[1]), fill='#578e8e')
            draw.text((1, y-box[1]+1), str(y), fill='#b23e1b')
        crop.save(out/f'{name}.png')
    (out/'report.json').write_text(json.dumps({'source': str(source), 'sha256': digest(source),
        'regions': regions, 'purpose': 'Coordinate review, RGB only; not an alpha or runtime preview.'}, indent=2)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    build(args.source, args.out)

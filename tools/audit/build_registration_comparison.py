"""Read-only fixed-scale before/after animation review, not a live performance capture."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from restore_character_assets import ROOT, digest


def frame_at(config, direction, phase):
    variant = config['frameVariants']['run'].get(direction, config['frameVariants']['run']['default'])
    weights = config['frameWeights'][str(variant['count'])]
    position = phase % config['runCycleMs'] / config['runCycleMs'] * sum(weights)
    cursor = 0
    for frame, weight in enumerate(weights):
        if position <= cursor + weight or frame == len(weights) - 1:
            return frame, variant
        cursor += weight


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--before-config', required=True, type=Path)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    before = json.loads(args.before_config.read_text())
    current_path = ROOT/'public/assets/data/silverwolf_runtime_v1.json'
    after = json.loads(current_path.read_text())
    args.out.mkdir(parents=True, exist_ok=False)
    cache, files, rows = {}, {}, []
    scale = after['playerScale']
    for direction in after['directions']:
        frames = []
        for time in range(0, 2000, 40):
            moving = 400 <= time < 1360
            sheet = Image.new('RGB', (600, 340), '#182337')
            draw = ImageDraw.Draw(sheet)
            draw.text((12, 9), f'{direction} | same images, scale {scale}, no procedural sway', fill='#c5d5e6')
            draw.text((12, 320), f'{time} ms | '+('RUN' if moving else 'IDLE')+' | offline body-only comparison', fill='#c5d5e6')
            for col, config in enumerate([before, after]):
                x, y = col*300+150, 232
                if moving:
                    frame, variant = frame_at(config, direction, time-400)
                    relative = f'assets/sprites/silverwolf/run/silverwolf_run_{direction}_{frame:02d}_{variant["version"]}.png'
                    registration = config.get('runBodyRegistrations', {}).get(direction)
                    origin = {'x': (registration['anchorXs'][frame]-registration['targetOffsetX'])/768,
                              'y': config['origin']['y']} if registration else config['origin']
                else:
                    pose = config['standingBodyPoses'][direction]
                    relative, origin = pose['path'], pose['origin']
                source = ROOT/'public'/relative
                if relative not in cache:
                    with Image.open(source) as image:
                        cache[relative] = image.convert('RGBA').resize((round(768*scale),)*2, Image.Resampling.LANCZOS)
                    files[relative] = digest(source)
                draw.text((col*300+20, 30), 'BEFORE' if col == 0 else 'REGISTERED', fill='#a1e2d2')
                for gx in range(x-120, x+121, 20):
                    draw.line((gx, 52, gx, 308), fill='#24384b')
                draw.ellipse((x-58, y+31, x+58, y+65), fill='#0e1623')
                sheet.paste(cache[relative], (round(x-origin['x']*768*scale), round(y-origin['y']*768*scale)), cache[relative])
                draw.line((x, 50, x, 308), fill='#66c9b4')
            frames.append(sheet)
        frames[0].save(args.out/f'{direction}.gif', save_all=True, append_images=frames[1:], duration=40, loop=0, disposal=2)
        # Three decisive same-phase pairs; no stretching, cropping or alpha changes to runtime assets.
        contact = Image.new('RGB', (600, 1020))
        for row, frame in enumerate([0, 11, 20]):
            contact.paste(frames[frame], (0, row*340))
        contact.save(args.out/f'{direction}.png')
        entry = after.get('runBodyRegistrations', {}).get(direction)
        if entry:
            old = [(x-before['origin']['x']*768)*scale for x in entry['anchorXs']]
            new = [entry['targetOffsetX']*scale for _ in old]
            rows.append({'direction': direction, 'manualWaistOffsetsBefore': old, 'manualWaistOffsetsAfter': new,
                         'manualHorizontalSpreadBefore': max(old)-min(old), 'manualHorizontalSpreadAfter': max(new)-min(new)})
    report = {'kind': 'offline-fixed-scale-body-registration', 'beforeConfigSha256': digest(args.before_config),
              'afterConfigSha256': digest(current_path), 'files': files, 'rows': rows,
              'durationMs': 2000, 'sampleStepMs': 40, 'pngSourcesWritten': 0,
              'limitations': 'Manual waist markers are not automatic skeleton truth. GIFs do not include weapons, game physics or live performance. Art proportions and contact frames remain pending.'}
    (args.out/'report.json').write_text(json.dumps(report, indent=2)+'\n')
    print(args.out)


if __name__ == '__main__':
    main()

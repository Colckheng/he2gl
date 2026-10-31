"""Offline authored-key-pose comparison, never runtime integration or interpolated art."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from build_registration_comparison import frame_at
from restore_character_assets import ROOT, digest

BASE = 'references/silverwolf/review/'
SOURCES = {
    'neutral': BASE+'right_costume_mask_20260913_v1/frames/right_costume_v1_masked.png',
    'start': BASE+'right_transition_mask_20260913_v1/frames/right_start_v1_masked.png',
    'settle': BASE+'right_transition_mask_20260913_v1/frames/right_settle_v1_masked.png',
}


def pose_at(time, authored):
    if not 0 <= time < 2000:
        raise ValueError('Review time outside 0..1999 ms')
    if authored and 400 <= time < 520:
        return 'start'
    if authored and 1360 <= time < 1480:
        return 'settle'
    return 'run' if 400 <= time < 1360 else 'neutral'


def build(out):
    config_file = ROOT/'public/assets/data/silverwolf_runtime_v1.json'
    config = json.loads(config_file.read_text())
    reg_file = Path(__file__).with_name('right_stance_review_registration_20260913.json')
    reg = json.loads(reg_file.read_text())
    scale = config['playerScale']
    # Reuse ONE neutral origin for all three full canvases. Do not hide pose drift
    # by fitting bounds, stretching anatomy or snapping each pose's feet to ground.
    origin = [sum(p[a] for p in reg['soleReferencePoints'])/len(reg['soleReferencePoints'])*768/reg['sourceSize'] for a in (0, 1)]
    origin[1] -= 48/scale
    out.mkdir(parents=True, exist_ok=False)
    (out/'sources').mkdir()
    cache, hashes, copies = {}, {}, {}

    def asset(pose, time):
        if pose == 'run':
            frame, variant = frame_at(config, 'right', time-400)
            rel = f'public/assets/sprites/silverwolf/run/silverwolf_run_right_{frame:02d}_{variant["version"]}.png'
            entry = config['runBodyRegistrations']['right']
            anchor = [entry['anchorXs'][frame]-entry['targetOffsetX'], config['origin']['y']*768]
        else:
            rel, anchor = SOURCES[pose], origin
        if rel not in cache:
            file = ROOT/rel
            with Image.open(file) as im:
                if im.width != im.height or im.mode != 'RGBA':
                    raise ValueError('Review requires square RGBA sources')
                cache[rel] = im.resize((round(768*scale),)*2, Image.Resampling.LANCZOS)
            hashes[rel] = digest(file)
            copy = 'sources/'+file.name
            if copy in copies.values():
                raise ValueError('Duplicate snapshot basename')
            (out/copy).write_bytes(file.read_bytes())
            copies[rel] = copy
        return cache[rel], rel, list(anchor)

    def panel(sheet, col, pose, time, title):
        draw = ImageDraw.Draw(sheet)
        x, y = 160+320*col, 230
        draw.text((col*320+12, 32), title, fill='#a1e2d2')
        for gx in range(x-120, x+121, 20):
            draw.line((gx, 56, gx, 308), fill='#24384b')
        draw.line((x-130, y+48, x+130, y+48), fill='#9b776a')
        draw.ellipse((x-58, y+31, x+58, y+65), fill='#0e1623')
        sprite, rel, anchor = asset(pose, time)
        sheet.paste(sprite, (round(x-anchor[0]*scale), round(y-anchor[1]*scale)), sprite)
        draw.line((x, 54, x, 306), fill='#66c9b4')
        return {'pose': pose, 'source': rel, 'originIn768Units': anchor}

    frames, trace = [], []
    for time in range(0, 2000, 40):
        sheet = Image.new('RGB', (640, 340), '#192735')
        draw = ImageDraw.Draw(sheet)
        draw.text((12, 9), 'OFFLINE candidate study / same run clock / 0.32 scale', fill='#c5d5e6')
        row = {'timeMs': time, 'columns': []}
        for col, title in enumerate(['Neutral + run hard cuts', 'Neutral + START / SETTLE + run']):
            row['columns'].append(panel(sheet, col, pose_at(time, bool(col)), time, title))
        draw.text((12, 320), f'{time} ms | '+ ' / '.join(c['pose'] for c in row['columns'])+' | NO blending', fill='#c5d5e6')
        frames.append(sheet)
        trace.append(row)
    frames[0].save(out/'transition_compare.gif', save_all=True, append_images=frames[1:], duration=40, loop=0, disposal=2)
    contact = Image.new('RGB', (640, 1360))
    for row, index in enumerate([0, 10, 13, 34]):
        contact.paste(frames[index], (0, row*340))
    contact.save(out/'transition_contact.png')
    strip = Image.new('RGB', (1280, 340), '#192735')
    ImageDraw.Draw(strip).text((12, 9), 'Neutral / start candidate / existing run / settle candidate - NOT INSTALLED', fill='#c5d5e6')
    for col, pose in enumerate(['neutral', 'start', 'run', 'settle']):
        panel(strip, col, pose, 400, pose.upper())
    strip.save(out/'pose_strip.png')
    report = {'kind': 'offline-authored-key-pose-review', 'runtimeModified': False, 'visualAccepted': False,
        'configSha256': digest(config_file), 'registrationSha256': digest(reg_file),
        'toolSha256': digest(__file__), 'sourceHashes': hashes, 'sourceCopies': copies,
        'displayScale': scale, 'displayCanvas': 768, 'candidateOriginIn768Units': origin,
        'durationMs': 2000, 'sampleStepMs': 40, 'trace': trace,
        'note': 'Same neutral origin for all new poses; whole-canvas display only, no per-pose fitting. Start replaces first 120 ms of run; settle replaces first 120 ms after stop. This is an illustrative offline schedule, not runtime movement, a validated timing rule, weapon alignment or visual acceptance.'}
    (out/'report.json').write_text(json.dumps(report, indent=2)+'\n')
    print(json.dumps({'out': str(out), 'frames': len(trace), 'sourceCount': len(hashes), 'runtimeModified': False}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True)
    build(parser.parse_args().out)

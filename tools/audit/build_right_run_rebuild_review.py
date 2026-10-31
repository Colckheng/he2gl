"""Read-only raw candidate/landmark review. Does not remove or invent alpha."""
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

PACKAGE = ROOT/'references/silverwolf/review/right_run_rebuild_20260913_v1'


def build(out):
    config_file = ROOT/'public/assets/data/silverwolf_runtime_v1.json'
    config = json.loads(config_file.read_text())
    mark_file = ROOT/'tools/right_run_landmarks_20260913_v1.json'
    marks = json.loads(mark_file.read_text())
    reg_file = ROOT/'tools/right_stance_review_registration_20260913.json'
    reg = json.loads(reg_file.read_text())
    scale = config['playerScale']
    origin = [sum(p[a] for p in reg['soleReferencePoints'])/len(reg['soleReferencePoints'])*768/reg['sourceSize'] for a in (0, 1)]
    origin[1] -= 48/scale
    out.mkdir(parents=True, exist_ok=False)
    (out/'sources').mkdir()
    rows = []
    sprites = {}
    for row in marks['rows']:
        file = ROOT/row['source']
        with Image.open(file) as im:
            full = im.convert('RGBA')
            size, mode = im.size, im.mode
        if size[0] != size[1]:
            raise ValueError('No nonuniform display scaling allowed')
        factor = 768/size[0]
        anchor = origin
        if row['group'] == 'old':
            entry = config['runBodyRegistrations']['right']
            anchor = [entry['anchorXs'][row['frame']]-entry['targetOffsetX'], config['origin']['y']*768]
        points = {k: [(p[a]*factor-anchor[a])*scale for a in (0, 1)] for k, p in row.items() if k in ['crown', 'chin', 'eye', 'waist', 'sole']}
        record = {**row, 'sourceSha256': digest(file), 'sourceMode': mode, 'sourceSize': size,
                  'originIn768Units': list(anchor), 'displayPoints': points,
                  'headHeightDisplayPx': (row['chin'][1]-row['crown'][1])*factor*scale,
                  'eyeFromWaistDisplayPx': [(row['eye'][a]-row['waist'][a])*factor*scale for a in (0, 1)]}
        rows.append(record)
        (out/'sources'/f'{row["id"]}.png').write_bytes(file.read_bytes())
        sprites[row['id']] = full.resize((round(768*scale),)*2, Image.Resampling.LANCZOS)

    def panel(sheet, record, col, top, label, guides=False):
        draw = ImageDraw.Draw(sheet)
        x, y = col*320+160, top+230
        draw.text((col*320+10, top+10), label, fill='#a1e2d2')
        draw.line((col*320+20, y+48, col*320+300, y+48), fill='#9b776a')
        anchor = record['originIn768Units']
        sprite = sprites[record['id']]
        sheet.paste(sprite, (round(x-anchor[0]*scale), round(y-anchor[1]*scale)), sprite)
        draw.line((x, top+40, x, top+310), fill='#58a39c')
        if guides:
            for key, color in [('eye','#f1ce58'), ('waist','#66bfff')]:
                dx, dy = record['displayPoints'][key]
                draw.ellipse((x+dx-3, y+dy-3, x+dx+3, y+dy+3), outline=color, width=1)
        draw.text((col*320+10, top+318), f'{record["sourceMode"]} | whole canvas @ {scale}', fill='#bac9d9')

    by_id = {r['id']: r for r in rows}
    order = ['contact_a', 'passing_a', 'contact_b', 'passing_b']
    contact = Image.new('RGB', (1280, 680), '#192735')
    for col in range(4):
        panel(contact, by_id[f'old_{col}'], col, 0, f'OLD {col} / current origin', True)
        panel(contact, by_id[order[col]], col, 340, f'NEW {order[col]} / RGB - NOT READY', True)
    contact.save(out/'raw_pose_strip.png')
    frames, trace = [], []
    for time in range(0, 2000, 40):
        moving = 400 <= time < 1360
        old_frame = frame_at(config, 'right', time-400)[0] if moving else None
        phase = (time-400) % 480 if moving else None
        old_id = f'old_{old_frame}' if moving else 'neutral'
        new_id = order[phase//120] if moving else 'neutral'
        sheet = Image.new('RGB', (640, 360), '#192735')
        panel(sheet, by_id[old_id], 0, 0, 'Same neutral + OLD run')
        panel(sheet, by_id[new_id], 1, 0, 'NEW RAW run / alpha pending')
        ImageDraw.Draw(sheet).text((12,340), f'{time} ms | NO blending / pose defects remain / OFFLINE ONLY', fill='#f1ce58')
        frames.append(sheet)
        trace.append({'timeMs': time, 'old': old_id, 'new': new_id})
    frames[0].save(out/'raw_cycle_compare.gif', save_all=True, append_images=frames[1:], duration=40, loop=0, disposal=2)
    comparison = Image.new('RGB', (640, 1080))
    for i, index in enumerate([0,10,13]):
        comparison.paste(frames[index], (0,i*360))
    comparison.save(out/'raw_cycle_contact.png')
    summary = {}
    for group in ['neutral','old','new']:
        subset = [r for r in rows if r['group'] == group]
        summary[group] = {'headHeightRangeDisplayPx': [min(r['headHeightDisplayPx'] for r in subset), max(r['headHeightDisplayPx'] for r in subset)],
                          'eyeSpreadDisplayPx': [max(r['displayPoints']['eye'][a] for r in subset)-min(r['displayPoints']['eye'][a] for r in subset) for a in (0,1)]}
    report = {'kind':'raw-read-only-running-rebuild-review','runtimeModified':False,'visualAccepted':False,
              'scriptMaskApplied':False,'configSha256':digest(config_file),'landmarksSha256':digest(mark_file),
              'registrationSha256':digest(reg_file),'toolSha256':digest(__file__),'rows':rows,'summary':summary,'trace':trace,
              'durationMs':2000,'sampleStepMs':40,'newCycleMs':480,'newFrames':4,
              'limitations':'Raw RGB checkerboards deliberately remain visible. New frames use one neutral origin, no per-frame fitting. Manual marks have stated uncertainty. Similar head position is not proof of anatomy or gait. Equal 120-ms phases are illustrative, not runtime rules. No contact/collision/weapon/live-browser acceptance.'}
    (out/'report.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf-8')
    manifest = {p.relative_to(out).as_posix(): digest(p) for p in out.rglob('*') if p.is_file()}
    (out/'bundle_hashes.json').write_text(json.dumps(manifest, indent=2)+'\n')
    print(json.dumps(summary))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True)
    build(parser.parse_args().out)

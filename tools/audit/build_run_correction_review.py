"""Freeze selected raw art, compare four phases and audit without modifying assets."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import sys
from PIL import Image, ImageDraw
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from restore_character_assets import ROOT, digest


def build(out):
    selection_file = ROOT/'tools/right_run_selected_20260914_v1.json'
    selection = json.loads(selection_file.read_text())
    config_file = ROOT/'public/assets/data/silverwolf_runtime_v1.json'
    config = json.loads(config_file.read_text())
    reg_file = ROOT/'tools/right_stance_review_registration_20260913.json'
    reg = json.loads(reg_file.read_text())
    scale = config['playerScale']
    origin = [sum(p[a] for p in reg['soleReferencePoints'])/len(reg['soleReferencePoints'])*768/reg['sourceSize'] for a in (0,1)]
    origin[1] -= 48/scale
    out.mkdir(parents=True, exist_ok=False)
    (out/'sources').mkdir()
    checks, source_hashes, cache = [], {}, {}

    def check(name, ok):
        checks.append({'id': name, 'pass': bool(ok)})

    def read_sprite(relative):
        if relative not in cache:
            source = ROOT/relative
            with Image.open(source) as im:
                size, mode = im.size, im.mode
                if size[0] != size[1]:
                    raise ValueError('Only whole square canvas normalization allowed')
                cache[relative] = im.convert('RGBA').resize((round(768*scale),)*2, Image.Resampling.LANCZOS)
            source_hashes[relative] = digest(source)
            snapshot = f'sources/{len(source_hashes):02d}_{source.parent.name}_{source.name}'
            (out/snapshot).write_bytes(source.read_bytes())
            check(snapshot+'_byte_copy', digest(out/snapshot) == source_hashes[relative])
            if relative != selection['neutral']:
                meta = json.loads(source.with_name('output_metadata.json').read_text())[0]
                check(snapshot+'_metadata', meta['sha256'] == source_hashes[relative] and tuple(meta['size']) == size and meta['mode'] == mode)
                check(snapshot+'_raw_rgb_pending', mode == 'RGB' and meta['transparent_fraction'] == 0)
        return cache[relative]

    def panel(sheet, col, top, relative, label):
        draw = ImageDraw.Draw(sheet)
        x, y = col*320+160, top+230
        draw.text((col*320+10, top+10), label, fill='#a1e2d2')
        draw.line((col*320+20, y+48, col*320+300, y+48), fill='#9b776a')
        sprite = read_sprite(relative)
        sheet.paste(sprite, (round(x-origin[0]*scale), round(y-origin[1]*scale)), sprite)
        draw.text((col*320+10, top+318), 'RAW RGB / NOT INSTALLED / scale 0.32', fill='#e0bd7c')

    strip = Image.new('RGB', (1280, 680), '#192735')
    for col, phase in enumerate(selection['phases']):
        panel(strip, col, 0, phase['before'], 'FIRST / '+phase['id'])
        panel(strip, col, 340, phase['selected'], 'SELECTED / '+phase['id'])
    strip.save(out/'correction_comparison.png')
    frames, trace = [], []
    for time in range(0, 2000, 40):
        moving = 400 <= time < 1360
        phase = selection['phases'][((time-400) % 480)//120] if moving else None
        before = phase['before'] if phase else selection['neutral']
        after = phase['selected'] if phase else selection['neutral']
        frame = Image.new('RGB', (640,360), '#192735')
        panel(frame, 0, 0, before, 'FIRST GENERATION / same clock')
        panel(frame, 1, 0, after, 'CORRECTED / same clock')
        ImageDraw.Draw(frame).text((12,340), f'{time} ms / '+(phase['id'] if phase else 'neutral')+' / hard cuts, no blending', fill='#c4d3e3')
        frames.append(frame)
        trace.append({'timeMs':time,'phase':phase['id'] if phase else 'neutral','before':before,'selected':after})
    frames[0].save(out/'corrected_cycle.gif', save_all=True, append_images=frames[1:], duration=40, loop=0, disposal=2)
    with Image.open(out/'corrected_cycle.gif') as gif:
        duration = 0
        for i in range(gif.n_frames):
            gif.seek(i)
            duration += gif.info['duration']
    check('gif_duration_2000ms', duration == 2000)
    check('four_unique_selected_sources', len({p['selected'] for p in selection['phases']}) == 4)
    check('all_selected_sources_differ_from_neutral', all(p['selected'] != selection['neutral'] for p in selection['phases']))
    check('sources_still_unchanged_after_review', all(digest(ROOT/p) == h for p,h in source_hashes.items()))
    previous = json.loads((ROOT/'references/silverwolf/review/polish_runtime_20260913_v14/snapshot_manifest.json').read_text())
    expected = {r['path']:r['sha256'] for r in previous if r['path'].startswith('public/')}
    current = {p.relative_to(ROOT).as_posix():digest(p) for p in (ROOT/'public').rglob('*') if p.is_file()}
    check('161_public_files_unchanged_from_v14', current == expected and len(current) == 161)
    check('142_public_pngs_unchanged', sum(p.endswith('.png') for p in current) == 142 and all(current.get(p) == h for p,h in expected.items() if p.endswith('.png')))

    def run(command, log):
        result = subprocess.run(command, cwd=ROOT, capture_output=True, encoding='utf-8', errors='replace', timeout=180)
        (out/log).write_text(result.stdout+result.stderr, encoding='utf-8')
        return {'command':command,'exitCode':result.returncode,'log':log,'sha256':digest(out/log)}
    node = ['node','--test']+['tools/'+n for n in ['test_runtime_rules.cjs','test_replay_rules.cjs','test_action_timeline.cjs','test_body_animation.cjs','test_lab_motion.cjs','test_input_sequence_rules.cjs']]
    with ThreadPoolExecutor(max_workers=2) as pool:
        py_future = pool.submit(run, [sys.executable,'-m','unittest','discover','-s', 'tools/test','-p','test_*.py'], 'python_tests.txt')
        node_future = pool.submit(run, node, 'node_tests.tap')
        tests = [py_future.result(), node_future.result()]
    check('python_tests_passed', tests[0]['exitCode'] == 0)
    check('node_tests_passed', tests[1]['exitCode'] == 0)
    report = {'kind':'four-selected-raw-run-corrections','runtimeModified':False,'visualAccepted':False,'scriptMaskApplied':False,
        'selectionSha256':digest(selection_file),'configSha256':digest(config_file),'registrationSha256':digest(reg_file),'toolSha256':digest(__file__),
        'sourceHashes':source_hashes,'trace':trace,'testRuns':tests,'checks':checks,
        'summary':{'checks':len(checks),'failed':[c['id'] for c in checks if not c['pass']]},
        'note':'Raw RGB checkerboards remain visible, alpha authorization pending. Same whole-canvas scale and neutral origin; only offline pose comparison. Four selected new keyframes, not four visually accepted animations. No live/browser or contact-physics acceptance.'}
    (out/'report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    manifest = {p.relative_to(out).as_posix():digest(p) for p in out.rglob('*') if p.is_file()}
    (out/'bundle_hashes.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print(json.dumps(report['summary']))
    if report['summary']['failed']:
        raise SystemExit(1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out',type=Path,required=True)
    build(parser.parse_args().out)

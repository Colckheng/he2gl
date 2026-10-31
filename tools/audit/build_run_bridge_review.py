"""Read-only partial bridge study; explicitly leaves the two missing poses blank."""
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

PACKAGE = ROOT/'references/silverwolf/review/right_run_inbetweens_20260914_v1'
MARKS = ROOT/'tools/right_run_bridge_landmarks_20260914_v1.json'
IDS = ('passing_a', 'push_off_near', 'flight_far_lead', 'contact_b')


def bridge_pose_at(time):
    """Four 400ms stills, then an explicit end card; NOT a full run cycle."""
    if not 0 <= time < 2000:
        raise ValueError('Study time outside 0..1999 ms')
    return IDS[time//400] if time < 1600 else None


def relative_point(point, origin, scale, source_size):
    return [(point[a]*768/source_size-origin[a])*scale for a in (0, 1)]


def build(out):
    out.mkdir(parents=True, exist_ok=False)
    (out/'sources').mkdir()
    marks = json.loads(MARKS.read_text())
    provenance = json.loads((PACKAGE/'generation_provenance.json').read_text())
    config_file = ROOT/'public/assets/data/silverwolf_runtime_v1.json'
    config = json.loads(config_file.read_text())
    reg_file = ROOT/'tools/right_stance_review_registration_20260913.json'
    reg = json.loads(reg_file.read_text())
    scale = config['playerScale']
    origin = [sum(p[a] for p in reg['soleReferencePoints'])/len(reg['soleReferencePoints'])*768/reg['sourceSize'] for a in (0, 1)]
    origin[1] -= 48/scale
    checks, rows, sprites, hashes, copies = [], [], {}, {}, {}

    def check(name, ok):
        checks.append({'id': name, 'pass': bool(ok)})

    def read(relative):
        if relative not in sprites:
            path = ROOT/relative
            with Image.open(path) as im:
                if im.size != (1254, 1254):
                    raise ValueError('Unexpected source canvas; no silhouette fitting')
                sprites[relative] = im.convert('RGBA').resize((round(768*scale),)*2, Image.Resampling.LANCZOS)
            hashes[relative] = digest(path)
            copy = f'sources/{len(copies):02d}_{path.parent.name}_{path.name}'
            (out/copy).write_bytes(path.read_bytes())
            copies[relative] = copy
        return sprites[relative]

    for row in marks['rows']:
        with Image.open(ROOT/row['source']) as im:
            mode = im.mode
        points = {key: relative_point(point, origin, scale, marks['sourceSize'])
                  for key, point in row.items() if key in ('eye', 'waist', 'nearSole', 'farSole', 'nearHeel')}
        clearances = {key: (marks['groundReferenceSourceY']-row[key][1])*768/marks['sourceSize']*scale for key in ('nearSole', 'farSole')}
        rows.append({**row, 'sourceMode': mode, 'sourceSha256': digest(ROOT/row['source']),
                     'originIn768Units': origin, 'displayPoints': points, 'soleClearanceDisplayPx': clearances})
        read(row['source'])
    by_id = {row['id']: row for row in rows}
    for record in provenance['records']:
        folder = PACKAGE/record['pose']
        meta = json.loads((folder/'output_metadata.json').read_text())[0]
        check(record['pose']+'_original_copy_metadata_hash', digest(folder/'candidate.png') == digest(record['originalGeneratedPath']) == meta['sha256'])
        check(record['pose']+'_raw_rgb_explicit', meta['mode'] == 'RGB' and meta['transparent_fraction'] == 0)
        check(record['pose']+'_prompt_and_inputs_saved', (folder/'prompt.md').is_file() and all((PACKAGE/p).is_file() for p in record['inputs']))
    for phase in ('contact_a', 'passing_a', 'contact_b', 'passing_b'):
        check(phase+'_input_matches_batch13', digest(PACKAGE/f'inputs/{phase}.png') == digest(ROOT/f'references/silverwolf/review/right_run_mask_20260914_v1/frames/{phase}_masked.png'))
    check('neutral_identity_copy', digest(PACKAGE/'inputs/neutral.png') == digest(ROOT/'references/silverwolf/review/right_costume_mask_20260913_v1/frames/right_costume_v1_masked.png'))
    failure = json.loads((PACKAGE/'generation_failure.json').read_text())
    check('quota_failure_retained', failure['httpStatus'] == 429 and failure['errorType'] == 'usage_limit_reached' and not failure['outputCreated'])
    check('only_two_actual_new_poses', len(provenance['records']) == provenance['actualNewPoseCount'] == 2)
    check('missing_poses_not_substituted', len(provenance['missing']) == 2 and all(not (PACKAGE/r['pose']/'candidate.png').exists() for r in provenance['missing']))

    def panel(sheet, col, top, row, title, guides=False):
        draw = ImageDraw.Draw(sheet)
        x, y = col*320+160, top+232
        draw.rectangle((col*320, top, col*320+319, top+339), fill='#192735')
        draw.text((col*320+10, top+10), title, fill='#a1e2d2')
        if row is None:
            draw.text((col*320+18, top+148), 'NOT GENERATED\nNo frame substituted\nQuota-limited / not a completed cycle', fill='#edb2a0')
            return
        sprite = read(row['source'])
        sheet.paste(sprite, (round(x-origin[0]*scale), round(y-origin[1]*scale)), sprite)
        if guides:
            draw.line((x-137, y+48, x+137, y+48), fill='#d3a275')
            for key, color in [('eye', '#f1ce58'), ('waist', '#69bfff'), ('nearSole', '#ff9090'), ('farSole', '#9aedb4')]:
                px, py = row['displayPoints'][key]
                draw.ellipse((x+px-3, y+py-3, x+px+3, y+py+3), outline=color, width=1)
        draw.text((col*320+10, top+316), ('NEW RGB / ALPHA PENDING' if row.get('newlyGenerated') else 'PRIOR RGBA REFERENCE')+' / 0.32', fill='#d6bd91')

    bridge = Image.new('RGB', (1280, 680))
    for i, row in enumerate(rows):
        panel(bridge, i, 0, row, row['id'])
        panel(bridge, i, 340, row, 'MANUAL MARKERS / '+row['id'], True)
    bridge.save(out/'one_side_bridge.png')
    layout = Image.new('RGB', (1280, 680))
    full_order = ('contact_a', 'passing_a', 'push_off_near', 'flight_far_lead', 'contact_b', 'passing_b', 'push_off_far', 'flight_near_lead')
    for i, phase in enumerate(full_order):
        row = by_id.get(phase)
        if phase in ('contact_a', 'passing_b'):
            row = {'source': (PACKAGE/f'inputs/{phase}.png').relative_to(ROOT).as_posix(), 'newlyGenerated': False}
        panel(layout, i % 4, (i//4)*340, row, phase)
    layout.save(out/'incomplete_eight_slot_layout.png')
    frames, trace = [], []
    for time in range(0, 2000, 40):
        phase = bridge_pose_at(time)
        sheet = Image.new('RGB', (640, 370), '#192735')
        if phase is not None:
            panel(sheet, 0, 0, by_id[phase], phase)
            panel(sheet, 1, 0, by_id[phase], 'MANUAL REFERENCE POINTS', True)
        else:
            ImageDraw.Draw(sheet).text((60, 135), 'END OF ONE-SIDED STUDY\nRestart is an edit cut, not a run-loop seam.\nOther side has NOT been generated.', fill='#edb2a0')
        ImageDraw.Draw(sheet).text((12, 348), f'{time} ms / 400 ms per still / no interpolation / NOT GAME TIMING', fill='#c5d5e6')
        frames.append(sheet)
        trace.append({'timeMs': time, 'pose': phase, 'source': by_id[phase]['source'] if phase else None})
    frames[0].save(out/'one_side_study.gif', save_all=True, append_images=frames[1:], duration=40, loop=0, disposal=2)
    with Image.open(out/'one_side_study.gif') as gif:
        total = 0
        for i in range(gif.n_frames):
            gif.seek(i)
            total += gif.info['duration']
    check('gif_is_2000ms_with_explicit_end_card', total == 2000 and all(t['pose'] is None for t in trace if t['timeMs'] >= 1600))
    check('one_fixed_origin_for_all_marked_poses', all(row['originIn768Units'] == origin for row in rows))
    check('source_and_copies_unchanged', all(digest(ROOT/p) == h == digest(out/copies[p]) for p, h in hashes.items()))
    previous_folder = ROOT/'references/silverwolf/review/right_run_alpha_review_20260914_v1'
    manifest = json.loads((previous_folder/'bundle_hashes.json').read_text())
    check('batch13_frozen_files_unchanged', all(digest(previous_folder/p) == h for p, h in manifest.items()))

    def run(command, log):
        completed = subprocess.run(command, cwd=ROOT, capture_output=True, encoding='utf-8', errors='replace', timeout=180)
        (out/log).write_text(completed.stdout+completed.stderr, encoding='utf-8')
        return {'command': command, 'exitCode': completed.returncode, 'log': log, 'sha256': digest(out/log)}
    node = ['node', '--test']+['tools/'+name for name in ['test_runtime_rules.cjs', 'test_replay_rules.cjs', 'test_action_timeline.cjs', 'test_body_animation.cjs', 'test_lab_motion.cjs', 'test_input_sequence_rules.cjs']]
    with ThreadPoolExecutor(max_workers=2) as pool:
        py_future = pool.submit(run, [sys.executable, '-m', 'unittest', 'discover', '-s', 'tools/test', '-p', 'test_*.py'], 'python_tests.txt')
        node_future = pool.submit(run, node, 'node_tests.tap')
        tests = [py_future.result(), node_future.result()]
    tests.append(run(['node', 'tools/build_runtime_config.cjs', '--check'], 'config_check.txt'))
    for test in tests:
        check(test['log']+'_passed', test['exitCode'] == 0)
    baseline = json.loads((ROOT/'references/silverwolf/review/polish_runtime_20260913_v14/snapshot_manifest.json').read_text())
    expected = {r['path']: r['sha256'] for r in baseline if r['path'].startswith('public/')}
    current = {p.relative_to(ROOT).as_posix(): digest(p) for p in (ROOT/'public').rglob('*') if p.is_file()}
    check('public_161_files_unchanged', current == expected and len(current) == 161)
    check('public_142_pngs_unchanged', sum(p.endswith('.png') for p in current) == 142 and all(current.get(p) == h for p, h in expected.items() if p.endswith('.png')))
    report = {'kind': 'incomplete-one-side-run-bridge-study', 'runtimeModified': False, 'visualAccepted': False, 'newCandidateScriptAlphaApplied': False,
              'newPoseCount': 2, 'plannedNewPoseCount': 4, 'availableRunPoseCount': 6, 'completeCycle': False,
              'missingPoses': provenance['missing'], 'rows': rows, 'trace': trace, 'sourceHashes': hashes, 'sourceCopies': copies,
              'documentationInputs': {p.relative_to(ROOT).as_posix(): digest(p) for p in [MARKS, PACKAGE/'generation_provenance.json', PACKAGE/'generation_failure.json', reg_file, config_file]},
              'toolSha256': digest(__file__), 'originIn768Units': origin, 'displayScale': scale,
              'uncertaintyDisplayPx': marks['uncertaintySourcePx']*768/marks['sourceSize']*scale,
              'testRuns': tests, 'checks': checks, 'summary': {'checks': len(checks), 'failed': [r['id'] for r in checks if not r['pass']]},
              'limitations': 'New candidates remain unmodified RGB. GIF is a four-pose inspection with 400ms per still and 400ms end card, not game timing or a full run cycle. Sole/eye/waist markers are manual approximations; no physics, anatomy, clothing, contact or visual acceptance follows from them. No per-frame resizing, registration fitting, extra background masks, CLI fallback or usage reset.'}
    (out/'report.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf-8')
    (out/'bundle_hashes.json').write_text(json.dumps({p.relative_to(out).as_posix(): digest(p) for p in out.rglob('*') if p.is_file()}, indent=2)+'\n')
    print(json.dumps(report['summary']))
    if report['summary']['failed']:
        raise SystemExit(1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', required=True, type=Path)
    build(parser.parse_args().out)

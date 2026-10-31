"""Offline four-keyframe alpha review. Never writes public or resamples assets."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from build_registration_comparison import frame_at
from restore_character_assets import ROOT, digest

BASE = 'references/silverwolf/review/'
MASK_BATCH = BASE+'right_run_mask_20260914_v1/'
RECIPE = 'tools/right_run_masks_20260914_v1.json'
PHASES = ('contact_a', 'passing_a', 'contact_b', 'passing_b')
STILLS = {
    'neutral': BASE+'right_costume_mask_20260913_v1/frames/right_costume_v1_masked.png',
    'start': BASE+'right_transition_mask_20260913_v1/frames/right_start_v1_masked.png',
    'settle': BASE+'right_transition_mask_20260913_v1/frames/right_settle_v1_masked.png',
}
COLORS = {'dark': '#192735', 'light': '#e8decd'}


def transition_pose_at(time):
    if not 0 <= time < 2000:
        raise ValueError('Review time outside 0..1999 ms')
    if time < 400 or time >= 1600:
        return 'neutral'
    if time < 520:
        return 'start'
    if time < 1480:
        return 'run'
    return 'settle'


def build(out):
    out.mkdir(parents=True, exist_ok=False)
    (out/'sources').mkdir()
    config_file = ROOT/'public/assets/data/silverwolf_runtime_v1.json'
    reg_file = ROOT/'tools/right_stance_review_registration_20260913.json'
    config = json.loads(config_file.read_text())
    reg = json.loads(reg_file.read_text())
    recipes = json.loads((ROOT/RECIPE).read_text())
    processing = json.loads((ROOT/MASK_BATCH/'report.json').read_text())
    scale = config['playerScale']
    origin = [sum(p[a] for p in reg['soleReferencePoints'])/len(reg['soleReferencePoints'])*768/reg['sourceSize'] for a in (0, 1)]
    origin[1] -= 48/scale
    checks, items, hashes, copies, cache = [], [], {}, {}, {}

    def check(name, ok):
        checks.append({'id': name, 'pass': bool(ok)})

    check('exact_four_selected_source_paths', [r['source'] for r in recipes] == [p['selected'] for p in json.loads((ROOT/'tools/right_run_selected_20260914_v1.json').read_text())['phases']])
    check('processing_recipe_hash', processing['recipeHash'] == digest(ROOT/RECIPE))
    check('processing_tool_hash', processing['scriptHash'] == digest(ROOT/'tools/restore_character_assets.py'))
    check('processing_item_count', len(processing['items']) == len(recipes) == 4)
    for phase, recipe, processed in zip(PHASES, recipes, processing['items']):
        source_file = ROOT/recipe['source']
        output_file = ROOT/MASK_BATCH/'frames'/recipe['name']
        mask_file = ROOT/MASK_BATCH/'masks'/recipe['name']
        with Image.open(source_file) as im:
            source_mode = im.mode
            source = np.asarray(im.convert('RGBA'))
        with Image.open(output_file) as im:
            image = im.copy()
        with Image.open(mask_file) as im:
            mask = np.asarray(im) > 0
        output = np.asarray(image)
        pixel_checks = {
            'sameCanvas': source.shape == output.shape and source.shape[:2] == mask.shape,
            'rgbExactlyPreserved': np.array_equal(source[:, :, :3], output[:, :, :3]),
            'unmaskedRgbaExactlyPreserved': np.array_equal(source[~mask], output[~mask]),
            'allMaskedAlphaZero': np.all(output[mask, 3] == 0),
            'alphaChangesExactlyMatchMask': np.array_equal(source[:, :, 3] != output[:, :, 3], mask),
        }
        for name, ok in pixel_checks.items():
            check(phase+'_'+name, ok)
        check(phase+'_hashes', digest(source_file) == recipe['sha256'] == digest(ROOT/MASK_BATCH/'sources'/recipe['name'])
              and digest(output_file) == processed['outputHash'] and digest(mask_file) == processed['maskHash'])
        check(phase+'_rgb_to_rgba_original_size', source_mode == 'RGB' and image.mode == 'RGBA' and image.size == (1254, 1254))
        check(phase+'_no_geometry_or_exterior_erase', recipe.get('scale', 1) == 1 and recipe['offset'] == [0, 0] and not recipe.get('crop') and recipe['exterior_white_band'] == 0)
        check(phase+'_reviewed_background_seeds_clear', all(output[y, x, 3] == 0 for x, y in recipe['seeds']))
        check(phase+'_character_checkpoints_preserved', all(np.array_equal(output[y, x], source[y, x]) for x, y in recipe['preserve_points']))
        check(phase+'_probe_pixels_unchanged', digest(output_file) == digest(ROOT/(BASE+'right_run_mask_20260914_probe1/frames')/recipe['name']))
        folder = out/'inspection'/phase
        folder.mkdir(parents=True)
        for theme, color in COLORS.items():
            composite = Image.new('RGBA', image.size, color)
            composite.alpha_composite(image)
            composite.convert('RGB').save(folder/f'{theme}.png')
        items.append({'id': phase, 'source': recipe['source'], 'sourceSha256': digest(source_file),
                      'imageSha256': digest(output_file), 'maskSha256': digest(mask_file),
                      'removedPixels': int(np.count_nonzero(mask)), 'characterCheckpoints': len(recipe['preserve_points']),
                      'pixelChecks': {k: bool(v) for k, v in pixel_checks.items()}})

    def read_sprite(relative):
        if relative not in cache:
            path = ROOT/relative
            with Image.open(path) as image:
                if image.mode != 'RGBA' or image.width != image.height:
                    raise ValueError('Only full square RGBA canvas previews are allowed')
                cache[relative] = image.resize((round(768*scale),)*2, Image.Resampling.LANCZOS)
            hashes[relative] = digest(path)
            copy = f'sources/{len(copies):02d}_{path.name}'
            (out/copy).write_bytes(path.read_bytes())
            copies[relative] = copy
        return cache[relative]

    def descriptor(pose, index=0, old=False):
        if pose != 'run':
            return {'pose': pose, 'source': STILLS[pose], 'originIn768Units': origin}
        if old:
            _, variant = frame_at(config, 'right', 0)
            relative = f'public/assets/sprites/silverwolf/run/silverwolf_run_right_{index:02d}_{variant["version"]}.png'
            entry = config['runBodyRegistrations']['right']
            anchor = [entry['anchorXs'][index]-entry['targetOffsetX'], config['origin']['y']*768]
        else:
            relative = MASK_BATCH+'frames/'+PHASES[index]+'_masked.png'
            anchor = origin
        return {'pose': pose, 'phaseIndex': index, 'source': relative, 'originIn768Units': list(anchor)}

    def panel(sheet, col, top, item, title, theme='dark'):
        draw = ImageDraw.Draw(sheet)
        x, y = col*320+160, top+232
        ink, grid, ground = ('#c5d5e6', '#24384b', '#9b776a') if theme == 'dark' else ('#24384b', '#d5c9b7', '#836558')
        draw.rectangle((col*320, top, col*320+319, top+339), fill=COLORS[theme])
        draw.text((col*320+12, top+12), title, fill=ink)
        for gx in range(x-120, x+121, 20):
            draw.line((gx, top+52, gx, top+305), fill=grid)
        draw.line((x-135, y+48, x+135, y+48), fill=ground)
        anchor = item['originIn768Units']
        sprite = read_sprite(item['source'])
        sheet.paste(sprite, (round(x-anchor[0]*scale), round(y-anchor[1]*scale)), sprite)
        draw.line((x, top+54, x, top+306), fill='#66a996')
        draw.text((col*320+12, top+317), '0.32 scale / body only / NOT INSTALLED', fill=ink)

    strip = Image.new('RGB', (1280, 680))
    for index, phase in enumerate(PHASES):
        panel(strip, index, 0, descriptor('run', index, True), f'OLD / index {index}')
        panel(strip, index, 340, descriptor('run', index), 'NEW / '+phase)
    strip.save(out/'run_strip.png')
    cutouts = Image.new('RGB', (1280, 680))
    for row, theme in enumerate(COLORS):
        for index, phase in enumerate(PHASES):
            panel(cutouts, index, row*340, descriptor('run', index), phase+' / '+theme, theme)
    cutouts.save(out/'cutout_strip.png')
    pose_strip = Image.new('RGB', (1280, 680), COLORS['dark'])
    poses = [descriptor('neutral'), descriptor('start')]+[descriptor('run', i) for i in range(4)]+[descriptor('settle')]
    for i, item in enumerate(poses):
        label = PHASES[item['phaseIndex']] if item['pose'] == 'run' else item['pose']
        panel(pose_strip, i % 4, (i//4)*340, item, label)
    ImageDraw.Draw(pose_strip).text((980, 470), '7 source poses, only 4 run poses.\nNo generated in-between frames.\nOne fixed neutral origin.\nGround is a reference, not physics.', fill='#c5d5e6')
    pose_strip.save(out/'pose_strip.png')

    traces, durations = {}, {}
    for mode in ['run_comparison', 'transition']:
        frames, trace = [], []
        for time in range(0, 2000, 40):
            sheet = Image.new('RGB', (640, 370), COLORS['dark'])
            if mode == 'run_comparison':
                moving = 400 <= time < 1360
                index, _ = frame_at(config, 'right', time-400 if moving else 0)
                pair = [descriptor('run' if moving else 'neutral', index, old) for old in (True, False)]
                titles = ['OLD RUN / shared new neutral', 'NEW RUN / shared new neutral']
                themes = ['dark', 'dark']
            else:
                pose = transition_pose_at(time)
                index, _ = frame_at(config, 'right', time-520 if pose == 'run' else 0)
                pair = [descriptor(pose, index), descriptor(pose, index)]
                titles = ['New stand / start / run / settle']*2
                themes = ['dark', 'light']
            for col in range(2):
                panel(sheet, col, 0, pair[col], titles[col], themes[col])
            label = PHASES[pair[1]['phaseIndex']] if pair[1]['pose'] == 'run' else pair[1]['pose']
            ImageDraw.Draw(sheet).text((12, 348), f'{time} ms / {label} / weighted 480 ms run / no blending', fill='#c5d5e6')
            frames.append(sheet)
            trace.append({'timeMs': time, 'columns': pair})
        frames[0].save(out/f'{mode}.gif', save_all=True, append_images=frames[1:], duration=40, loop=0, disposal=2)
        with Image.open(out/f'{mode}.gif') as gif:
            total = 0
            for index in range(gif.n_frames):
                gif.seek(index)
                total += gif.info['duration']
            durations[mode] = {'encodedFrames': gif.n_frames, 'durationMs': total, 'samples': len(trace)}
        check(mode+'_gif_duration', total == 2000)
        traces[mode] = trace
        if mode == 'transition':
            for time in [360, 400, 520, 720, 1000, 1440, 1480, 1600]:
                folder = out/'transition_samples'
                folder.mkdir(exist_ok=True)
                frames[time//40].save(folder/f'{time:04d}.png')

    check('all_new_poses_share_one_origin', all(col['originIn768Units'] == origin for sample in traces['transition'] for col in sample['columns']))
    check('same_run_phase_in_both_comparison_columns', all(a['columns'][0].get('phaseIndex') == a['columns'][1].get('phaseIndex') for a in traces['run_comparison']))
    check('four_unique_run_images', len({digest(ROOT/MASK_BATCH/'frames'/r['name']) for r in recipes}) == 4)
    check('all_sources_and_byte_copies_unchanged', all(digest(ROOT/p) == h == digest(out/copies[p]) for p, h in hashes.items()))

    def run(command, log):
        result = subprocess.run(command, cwd=ROOT, capture_output=True, encoding='utf-8', errors='replace', timeout=180)
        (out/log).write_text(result.stdout+result.stderr, encoding='utf-8')
        return {'command': command, 'exitCode': result.returncode, 'log': log, 'sha256': digest(out/log)}

    node = ['node', '--test']+['tools/'+name for name in ['test_runtime_rules.cjs', 'test_replay_rules.cjs', 'test_action_timeline.cjs', 'test_body_animation.cjs', 'test_lab_motion.cjs', 'test_input_sequence_rules.cjs']]
    with ThreadPoolExecutor(max_workers=2) as pool:
        py_future = pool.submit(run, [sys.executable, '-m', 'unittest', 'discover', '-s', 'tools/test', '-p', 'test_*.py'], 'python_tests.txt')
        node_future = pool.submit(run, node, 'node_tests.tap')
        tests = [py_future.result(), node_future.result()]
    tests.append(run(['node', 'tools/build_runtime_config.cjs', '--check'], 'config_check.txt'))
    for test in tests:
        check(test['log']+'_passed', test['exitCode'] == 0)
    previous = json.loads((ROOT/(BASE+'polish_runtime_20260913_v14/snapshot_manifest.json')).read_text())
    expected = {r['path']: r['sha256'] for r in previous if r['path'].startswith('public/')}
    current = {p.relative_to(ROOT).as_posix(): digest(p) for p in (ROOT/'public').rglob('*') if p.is_file()}
    check('public_all_161_files_unchanged_from_v14', current == expected and len(current) == 161)
    check('public_142_pngs_unchanged', sum(p.endswith('.png') for p in current) == 142 and all(current.get(p) == h for p, h in expected.items() if p.endswith('.png')))
    report = {'kind': 'four-masked-run-candidates-offline-review', 'runtimeModified': False, 'visualAccepted': False,
              'recipeSha256': digest(ROOT/RECIPE), 'toolSha256': digest(__file__), 'configSha256': digest(config_file), 'registrationSha256': digest(reg_file),
              'maskItems': items, 'sourceHashes': hashes, 'sourceCopies': copies,
              'candidateOriginIn768Units': origin, 'displayScale': scale, 'displayCanvas': 768,
              'uniqueRunPoses': 4, 'uniqueCandidatePosesIncludingStills': 7, 'frameWeights': config['frameWeights']['4'],
              'runCycleMs': config['runCycleMs'], 'sampleStepMs': 40, 'gifTiming': durations, 'traces': traces,
              'checks': checks, 'testRuns': tests, 'publicHashes': current,
              'summary': {'checks': len(checks), 'failed': [c['id'] for c in checks if not c['pass']]},
              'limitations': 'Full 1254x1254 RGBA sources unchanged; normalization only in preview. New poses share one prior neutral origin, not automatically registered per foot. Old run uses v14 per-frame origins; both runs use the same v14 weighted clock. Transition has 400ms neutral, 120ms start, two 480ms runs, 120ms settle, 400ms neutral. Illustrative schedule only; no live input, collision, weapon, performance or full motion acceptance. Binary background masks retain original RGB, not matte decontamination.'}
    (out/'report.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf-8')
    manifest = {p.relative_to(out).as_posix(): digest(p) for p in out.rglob('*') if p.is_file()}
    (out/'bundle_hashes.json').write_text(json.dumps(manifest, indent=2)+'\n')
    print(json.dumps(report['summary']))
    if report['summary']['failed']:
        raise SystemExit(1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', required=True, type=Path)
    build(parser.parse_args().out)

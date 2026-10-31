"""Audit batch-11 candidates and unchanged public files; preserve fresh test logs."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import subprocess
import sys
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from restore_character_assets import ROOT, digest
from build_right_transition_review import BASE


def audit(out):
    out.mkdir(parents=True, exist_ok=False)
    checks, evidence = [], {}

    def read(relative):
        file = ROOT/relative
        evidence[relative] = digest(file)
        return json.loads(file.read_text(encoding='utf-8'))

    def check(name, result):
        checks.append({'id': name, 'pass': bool(result)})

    def run(command, filename):
        proc = subprocess.run(command, cwd=ROOT, capture_output=True, encoding='utf-8', errors='replace', timeout=180)
        output = proc.stdout+proc.stderr
        (out/filename).write_text(output, encoding='utf-8')
        return proc.returncode, output, {'command': command, 'exitCode': proc.returncode, 'log': filename, 'sha256': digest(out/filename)}

    node_command = ['node', '--test'] + ['tools/'+name for name in [
        'test_runtime_rules.cjs', 'test_replay_rules.cjs', 'test_action_timeline.cjs',
        'test_body_animation.cjs', 'test_lab_motion.cjs', 'test_input_sequence_rules.cjs']]
    with ThreadPoolExecutor(max_workers=2) as pool:
        py = pool.submit(run, [sys.executable, '-m', 'unittest', 'discover', '-s', 'tools/test', '-p', 'test_*.py'], 'python_tests.txt')
        node = pool.submit(run, node_command, 'node_tests.tap')
        py_code, py_text, py_log = py.result()
        node_code, node_text, node_log = node.result()
    check('34_python_tests_passed', py_code == 0 and 'Ran 34 tests' in py_text and re.search(r'\nOK\s*$', py_text))
    check('43_node_tests_passed', node_code == 0 and re.search(r'# tests 43\r?\n', node_text) and re.search(r'# fail 0\r?\n', node_text))
    provenance = read(BASE+'right_transition_review_20260913_v1/generation_provenance.json')
    check('three_builtin_generated_candidates_not_visually_accepted', len(provenance['records']) == 3 and all(not r['visualAccepted'] for r in provenance['records']))
    for record in provenance['records']:
        candidate = record['candidate']
        metadata = read(str(Path(candidate).with_name('output_metadata.json')).replace('\\', '/'))[0]
        check(record['role']+'_source_copy_matches_metadata', digest(ROOT/candidate) == metadata['sha256'])
        check(record['role']+'_rgb_background_failure_recorded', metadata['mode'] == 'RGB' and metadata['transparent_fraction'] == 0 and not record['originalOutputTechnicalAccepted'])
        original = Path(record['originalGeneratedPath'])
        check(record['role']+'_original_generation_preserved', original.exists() and digest(original) == metadata['sha256'])
        for file in record['inputs'] + [record['prompt'], candidate]:
            evidence[file] = digest(ROOT/file)
    for recipe_file, batch in [('tools/right_costume_masks_20260913_v1.json', 'right_costume_mask_20260913_v1'),
                               ('tools/right_transition_masks_20260913_v1.json', 'right_transition_mask_20260913_v1')]:
        recipes = read(recipe_file)
        report = read(BASE+batch+'/report.json')
        check(batch+'_recipe_and_tool_unchanged', report['recipeHash'] == digest(ROOT/recipe_file) and report['scriptHash'] == digest(ROOT/'tools/restore_character_assets.py'))
        check(batch+'_no_geometry_or_global_edge_erasure', all(r['exterior_white_band'] == 0 and r.get('scale', 1) == 1 and r['offset'] == [0, 0] for r in recipes))
        for recipe in recipes:
            name = recipe['name']
            row = next(r for r in report['items'] if r['name'] == name)
            prefix = BASE+batch+'/'
            check(name+'_hashes_match', digest(ROOT/recipe['source']) == recipe['sha256'] == digest(ROOT/(prefix+'sources/'+name))
                  and digest(ROOT/(prefix+'frames/'+name)) == row['outputHash'] and digest(ROOT/(prefix+'masks/'+name)) == row['maskHash'])
            role = name.split('_')[1]
            inspection = read(BASE+f'right_{role}_inspect_20260913_v1/report.json')
            check(name+'_five_pixel_checks_match_exact_outputs', len(inspection['checks']) == 5 and all(inspection['checks'].values()) and inspection['sourceSha256'] == recipe['sha256'] and inspection['imageSha256'] == row['outputHash'] and inspection['maskSha256'] == row['maskHash'])
    review = read(BASE+'right_transition_review_20260913_v1/report.json')
    check('preview_source_and_configuration_hashes_match', all(digest(ROOT/p) == h for p, h in review['sourceHashes'].items())
          and review['configSha256'] == digest(ROOT/'public/assets/data/silverwolf_runtime_v1.json')
          and review['registrationSha256'] == digest(ROOT/'tools/right_stance_review_registration_20260913.json')
          and review['toolSha256'] == digest(ROOT/'tools/build_right_transition_review.py'))
    check('preview_is_not_runtime_or_visual_acceptance', not review['runtimeModified'] and not review['visualAccepted'] and len(review['trace']) == 50)
    snapshot = read(BASE+'polish_runtime_20260913_v14/snapshot_manifest.json')
    previous = {r['path']: r['sha256'] for r in snapshot if r['path'].startswith('public/')}
    current = {p.relative_to(ROOT).as_posix(): digest(p) for p in (ROOT/'public').rglob('*') if p.is_file()}
    check('all_161_public_files_unchanged_from_v14', current == previous and len(current) == 161)
    check('all_142_public_pngs_unchanged_from_v14', sum(p.endswith('.png') for p in current) == 142 and all(current.get(p) == h for p, h in previous.items() if p.endswith('.png')))
    result = {'createdAt': datetime.now(timezone.utc).isoformat(), 'scope': 'Candidate-only batch; no new browser or runtime version claimed.',
        'checks': checks, 'evidence': evidence, 'testRuns': [py_log, node_log],
        'summary': {'checks': len(checks), 'failed': [c['id'] for c in checks if not c['pass']], 'pythonTests': 34, 'nodeTests': 43, 'pixelChecks': 15, 'runtimeModified': False}}
    (out/'closeout.json').write_text(json.dumps(result, indent=2)+'\n', encoding='utf-8')
    print(json.dumps(result['summary']))
    if result['summary']['failed']:
        raise SystemExit(1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True)
    audit(parser.parse_args().out)

"""Isolated four-view rifle posture study; run with Blender --background --python.

The configuration and this wrapper are authoritative. Existing rig code is imported
in probe mode only. No public assets or existing Blender projects are written.
"""
import sys
import json
import hashlib
import time
import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument('--output', default='character_polish_v2')
options = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
if Path(options.output).name != options.output or options.output in ['.', '..']:
    raise ValueError('Output must be a new directory name under model3d')
OUT = ROOT / 'references/silverwolf/model3d' / options.output
if OUT.exists():
    raise FileExistsError('Use a new --output name; previous evidence is immutable: '+str(OUT))
OUT.mkdir(exist_ok=True)
sys.argv = [__file__, '--', '--mode', 'probe', '--frame-size', '768',
            '--output', str(OUT.relative_to(ROOT))]
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

import silverwolf_3d_library as rig
import bpy
from mathutils import Vector

CONFIG = {
    'idle_armed_primary': {
        'center': [0, 0, -.026], 'torso': [5, 0, -7], 'chest': [0, 0, 3],
        'head': [-2, 0, 4], 'right': [-.17, -.105, .79], 'aim': [0, -1, -.22],
    },
    'aim_hold_primary': {
        'center': [0, 0, -.034], 'torso': [7, 0, -8], 'chest': [0, 0, 4],
        'head': [-3, 0, 4], 'right': [-.17, -.10, .88], 'aim': [0, -1, 0],
    },
}
views = ['down', 'right', 'down_right', 'up']
original = rig.arm_pose

def candidate(action, phase):
    pose, kind, aim = original(action, phase)
    if action in CONFIG:
        cfg = CONFIG[action]
        for name in ['center', 'torso', 'chest', 'head']:
            pose[name] = cfg[name]
        pose['hands']['右'] = cfg['right']
        # Feet remain on the original ground plane; widen and stagger support.
        pose['feet'] = {
            '左': tuple(rig.foot_rest['左'] + Vector((.025, -.025, 0))),
            '右': tuple(rig.foot_rest['右'] + Vector((-.025, .025, 0))),
        }
        aim = Vector(cfg['aim']).normalized()
    return pose, kind, aim

original_apply = rig.apply
def apply_posture(action, phase, direction):
    sockets = original_apply(action, phase, direction)
    if rig.arm_pose is candidate:
        # Socket denotes foregrip contact, not the wrist pivot. Place the palm
        # below it and orient the hand along the fore-end before evaluating.
        support = rig.arm.matrix_world.inverted() @ Vector(sockets['support'])
        rig.hand_target('左', support + Vector((0, .018, -.035)))
        wrist = rig.arm.pose.bones['左手首']
        rig.point_bone('左手首', wrist.tail-wrist.head, Vector((0, -1, .25)))
        bpy.context.view_layer.update()
    return sockets

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

sources = [next(p for p in (ROOT/'tools'/'audit'/name,ROOT/'tools'/'blender'/name,ROOT/'tools'/'build'/name) if p.exists()) for name in [
    'probe_character_polish.py', 'silverwolf_3d_library.py',
    'silverwolf_3d_gestures.py', 'silverwolf_3d_props.py', 'build_3d_manifest.py']]
sources += [ROOT / 'references/silverwolf/model3d/proportion_comparison_v1/silverwolf_chibi.blend']
protected = list((ROOT / 'public/assets/data').glob('silverwolf*'))
protected += [ROOT / 'public/game.js', ROOT / 'public/character-3d.js']
before = {str(p.relative_to(ROOT)): digest(p) for p in protected}
report = {'scope': 'Static phase-zero posture study, not animation or full mesh collision approval',
          'configuration': CONFIG, 'views': views, 'blender': bpy.app.version_string,
          'sources': {str(p.relative_to(ROOT)): digest(p) for p in sources}, 'renders': []}
start = time.monotonic()
for version in ['baseline', 'candidate']:
    rig.arm_pose = original if version == 'baseline' else candidate
    for action in CONFIG:
        for direction in views:
            folder = OUT / 'probes' / version / action
            folder.mkdir(parents=True, exist_ok=True)
            sockets = apply_posture(action, 0, direction)
            support = Vector(sockets['support'])
            wrist = rig.arm.matrix_world @ rig.arm.pose.bones['左手首'].head
            image = folder / (direction + '.png')
            rig.scene.render.filepath = str(image)
            bpy.ops.render.render(write_still=True)
            report['renders'].append({'version': version, 'action': action, 'direction': direction,
                'path': str(image.relative_to(ROOT)), 'sha256': digest(image),
                'sockets': rig.socket_pixels(sockets),
                'supportWristDistance': (support-wrist).length})
            print('POSE_OK', version, action, direction, flush=True)
    if version == 'candidate':
        apply_posture('aim_hold_primary', 0, 'down_right')
        rig.scene['character_polish_config'] = json.dumps(CONFIG)
        rig.scene['authoritative_source'] = 'tools/probe_character_polish.py; static candidate only'
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'silverwolf_rifle_posture_candidate.blend'))
report['seconds'] = time.monotonic()-start
report['protectedFilesUnchanged'] = before == {str(p.relative_to(ROOT)): digest(p) for p in protected}
report['protectedHashes'] = before
(OUT / 'posture_report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
assert report['protectedFilesUnchanged']
print('POSTURE_STUDY_DONE', report['seconds'], flush=True)

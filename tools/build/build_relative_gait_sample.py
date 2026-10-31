"""Author four rifle gaits at one facing without replacing the playable library.

Blender --background --python tools/build_relative_gait_sample.py -- --mode all
The shared rig is used in probe mode; only this sample directory is written.
"""
import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

ROOT = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument('--mode', choices=['probe', 'render', 'build', 'all'], default='all')
parser.add_argument('--output', default='references/silverwolf/model3d/relative_gait_v1')
parser.add_argument('--resume', action='store_true')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
OUT = ROOT / args.output
OUT.mkdir(parents=True, exist_ok=True)
sys.argv = [__file__, '--', '--mode', 'probe', '--frame-size', '768', '--output', args.output]
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

import silverwolf_3d_library as rig

SIZE = 768
SCALE = rig.DISPLAY_SCALE / 2 if hasattr(rig, 'DISPLAY_SCALE') else rig.manifest['clips']['run_armed_primary']['right']['displayScale'] / 2
SPEED = 315
COUNT = 24
GAITS = {
    'forward': {'movement': [1, 0], 'halfStep': rig.RUN_HALF_STEP, 'contact': rig.RUN_CONTACT,
                'lift': .19, 'lean': 10, 'sideLean': 0, 'stagger': 0, 'crouch': -.095},
    'backward': {'movement': [-1, 0], 'halfStep': .245, 'contact': .42,
                 'lift': .125, 'lean': 10, 'sideLean': 0, 'stagger': 0, 'crouch': -.095},
    'strafe_left': {'movement': [0, -1], 'halfStep': .27, 'contact': .36,
                    'lift': .18, 'lean': 10, 'sideLean': 0, 'stagger': .07, 'crouch': -.095},
    'strafe_right': {'movement': [0, 1], 'halfStep': .27, 'contact': .36,
                     'lift': .18, 'lean': 10, 'sideLean': 0, 'stagger': -.07, 'crouch': -.095},
}


def motion(config):
    x, y = config['movement']
    pixel_scale = SIZE * SCALE / rig.ORTHO
    ground = Vector(((x - 2 * y) / math.sqrt(2), (-x - 2 * y) / math.sqrt(2), 0)) / pixel_scale
    yaw = math.radians(rig.DIRECTIONS['right'])
    local = Vector((math.cos(yaw) * ground.x + math.sin(yaw) * ground.y,
                    -math.sin(yaw) * ground.x + math.cos(yaw) * ground.y, 0))
    cycle = 2 * config['halfStep'] / (config['contact'] * ground.length * SPEED)
    return {'backAxis': list(-local.normalized()), 'cycleMs': cycle * 1000,
            'stridePixels': cycle * SPEED, 'groundMetresPerSecond': ground.length * SPEED}


for config in GAITS.values():
    config.update(motion(config))

current_gait = 'forward'


def relative_pose(action, phase):
    config = GAITS[current_gait]
    feet = {}
    # The support trajectory is authored in movement space. Backward motion is
    # a new contact/swing cycle, not forward footage played in reverse.
    for side, offset in [('左', 0), ('右', .5)]:
        u = (phase + offset) % 1
        duty, half = config['contact'], config['halfStep']
        target = rig.foot_rest[side].copy()
        if u < duty:
            travel = -half + 2 * half * u / duty
        else:
            t = (u - duty) / (1 - duty)
            tangent = 2 * half * (1 - duty) / duty
            travel = ((2*t**3-3*t*t+1)*half + (t**3-2*t*t+t)*tangent
                      + (-2*t**3+3*t*t)*(-half) + (t**3-t*t)*tangent)
            target.z += config['lift'] * math.sin(math.pi*t)**2
        target.x += config['backAxis'][0] * travel
        target.y = rig.hip_rest[side].y + config['backAxis'][1] * travel
        # Fast side travel uses a staggered crossover: one foot passes in
        # front, the other behind, with clearance during the swing phase.
        target.y += config['stagger'] * (1 if side == '左' else -1)
        feet[side] = target
    return {'feet': feet,
            'center': (0, 0, config['crouch'] - .012*math.sin(4*math.pi*phase)),
            'torso': (config['lean'], config['sideLean'], -4)}


original_gesture = rig.gesture
rig.gesture = relative_pose


def pose(gait, phase):
    global current_gait
    current_gait = gait
    return rig.apply('run_armed_primary', phase, 'right')


def project(point):
    p = world_to_camera_view(rig.scene, rig.scene.camera, point)
    return Vector((p.x, 1 - p.y)) * SIZE * SCALE


def probe(gait, baseline=False):
    config = dict(GAITS[gait])
    if baseline:
        config.update(cycleMs=rig.manifest['clips']['run_armed_primary']['right']['cycleMs'], contact=rig.RUN_CONTACT)
    rows = []
    lengths = {name: [] for name in ['左足', '右足', '左ひざ', '右ひざ']}
    grip_errors, support_errors, foot_gaps, contact_heights = [], [], [], []
    for index in range(121):
        phase = index / 120
        rig.gesture = original_gesture if baseline else relative_pose
        sockets = pose(gait, phase)
        feet = {}
        for side, offset in [('左', 0), ('右', .5)]:
            point = rig.arm.matrix_world @ rig.arm.pose.bones[side+'足首D'].head
            supporting = (phase + offset) % 1 < config['contact']
            feet[side] = {'screen': project(point), 'world': point, 'support': supporting}
            if supporting:
                contact_heights.append(point.z)
        foot_gaps.append((feet['左']['world'] - feet['右']['world']).length)
        for name in lengths:
            bone = rig.arm.pose.bones[name]
            lengths[name].append((bone.tail - bone.head).length)
        right = rig.arm.matrix_world @ rig.arm.pose.bones['右手首'].head
        left = rig.arm.matrix_world @ rig.arm.pose.bones['左手首'].head
        grip_errors.append((right - Vector(sockets['grip'])).length)
        support_errors.append((left - Vector(sockets['support'])).length)
        rows.append(feet)
    dt = config['cycleMs'] / 1000 / 120
    movement = Vector(config['movement']) * SPEED
    slips = []
    for a, b in zip(rows, rows[1:]):
        for side in ('左', '右'):
            if a[side]['support'] and b[side]['support']:
                slips.append(((b[side]['screen']-a[side]['screen'])/dt+movement).length)
    loop_error = max((rows[0][s]['world'] - rows[-1][s]['world']).length for s in ('左', '右'))
    result = {'samples': len(slips), 'meanSupportSlipPxPerSecond': sum(slips)/len(slips),
              'maxSupportSlipPxPerSecond': max(slips), 'loopAnkleErrorMetres': loop_error,
              'maxBoneLengthVariationMetres': max(max(v)-min(v) for v in lengths.values()),
              'minAnkleSeparationMetres': min(foot_gaps),
              'supportAnkleHeightRangeMetres': max(contact_heights)-min(contact_heights),
              'maxGripErrorMetres': max(grip_errors), 'maxSupportHandErrorMetres': max(support_errors)}
    rig.gesture = relative_pose
    print('GAIT_PROBE', 'baseline' if baseline else 'sample', gait, json.dumps(result), flush=True)
    return result


def save_actions():
    library = {}
    for gait, config in GAITS.items():
        channels = [(rig.arm, 'body'), (rig.keys, 'face'), (rig.model, 'root'), (rig.props.root, 'weapon')]
        saved = {}
        for obj, label in channels:
            action = bpy.data.actions.new(f'relative_{gait}__{label}')
            action.use_fake_user = True
            saved[label] = action
        for index in range(COUNT+1):
            phase = index/COUNT
            pose(gait, phase)
            frame = 1 + phase * config['cycleMs']/20
            for obj, label in channels:
                obj.animation_data_create()
                obj.animation_data.action = saved[label]
            for name in rig.controls:
                bone = rig.arm.pose.bones[name]
                bone.keyframe_insert('location', frame=frame, group=name)
                bone.keyframe_insert('rotation_quaternion', frame=frame, group=name)
            rig.blink.keyframe_insert('value', frame=frame)
            for obj in [rig.model, rig.props.root]:
                for field in ['location', 'rotation_quaternion']:
                    obj.keyframe_insert(field, frame=frame)
        for action in saved.values():
            for layer in action.layers:
                for strip in layer.strips:
                    for slot in action.slots:
                        bag = strip.channelbag(slot, ensure=False)
                        if bag:
                            for curve in bag.fcurves:
                                for key in curve.keyframe_points:
                                    key.interpolation = 'LINEAR'
                                curve.modifiers.new('CYCLES')
        library[gait] = {label: action.name for label, action in saved.items()}
    pose('forward', 0)
    for obj, label in channels:
        obj.animation_data_create()
        obj.animation_data.action = bpy.data.actions[library['forward'][label]]
    constraint = rig.props.root.constraints.new('COPY_LOCATION')
    constraint.name = 'SW Follow Right Wrist'
    constraint.target = rig.arm
    constraint.subtarget = '右手首'
    constraint.owner_space = constraint.target_space = 'WORLD'
    rig.scene['relative_gait_library'] = json.dumps(library, ensure_ascii=False)
    rig.scene['relative_gait_configs'] = json.dumps(GAITS)
    rig.scene['relative_gait_note'] = 'Select the same gait for body, face, root and weapon action channels; fixed right facing, 315 screen px/s.'
    rig.scene.frame_start = 1
    rig.scene.frame_end = round(1 + GAITS['forward']['cycleMs']/20)
    rig.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'silverwolf_relative_gaits.blend'))
    return library


def audit_saved(library):
    # Compare the saved actions against procedural poses at authored keys.
    # Fractional frames additionally verify constant scale and wrist binding.
    expected = {}
    muzzle_local = rig.props.local_points['primary']['muzzle'].copy()
    for gait in GAITS:
        expected[gait] = []
        for index in [0, 6, 12, 18, 24]:
            sockets = pose(gait, index/COUNT)
            expected[gait].append({
                'index': index,
                'feet': {side: list(rig.arm.matrix_world @ rig.arm.pose.bones[side+'足首D'].head)
                         for side in ('左', '右')},
                'muzzle': list(sockets['muzzle'])})
    bpy.ops.wm.open_mainfile(filepath=str(OUT/'silverwolf_relative_gaits.blend'))
    scene = bpy.context.scene
    arm = next(o for o in scene.objects if o.type == 'ARMATURE')
    mesh = next(o for o in scene.objects if o.type == 'MESH')
    model = arm.parent
    weapon = next(o for o in scene.objects if any(c.name == 'SW Follow Right Wrist' for c in o.constraints))
    rows = []
    for gait, config in GAITS.items():
        for obj, label in [(arm, 'body'), (mesh.data.shape_keys, 'face'), (model, 'root'), (weapon, 'weapon')]:
            obj.animation_data_create()
            obj.animation_data.action = bpy.data.actions[library[gait][label]]
        for record in expected[gait]:
            frame = 1 + record['index']/COUNT * config['cycleMs']/20
            scene.frame_set(math.floor(frame), subframe=frame % 1)
            error = max((arm.matrix_world @ arm.pose.bones[side+'足首D'].head - Vector(record['feet'][side])).length
                        for side in ('左', '右'))
            muzzle_error = (weapon.matrix_world @ muzzle_local - Vector(record['muzzle'])).length
            rows.append({'gait': gait, 'index': record['index'], 'ankleErrorMetres': error,
                         'muzzleErrorMetres': muzzle_error})
            assert error < .0002, (gait, record['index'], error)
            assert muzzle_error < .0002, (gait, record['index'], muzzle_error)
        for index in [2.5, 9.5, 17.5, 23.5]:
            frame = 1 + index/COUNT * config['cycleMs']/20
            scene.frame_set(math.floor(frame), subframe=frame % 1)
            assert max(abs(v-1) for obj in (model, arm) for v in obj.scale) < 1e-6
            wrist = arm.matrix_world @ arm.pose.bones['右手首'].head
            assert (weapon.matrix_world.translation-wrist).length < .00001
    result = {'keyChecks': len(rows), 'fractionalBindingChecks': 16,
              'maxAnkleKeyErrorMetres': max(r['ankleErrorMetres'] for r in rows),
              'maxMuzzleKeyErrorMetres': max(r['muzzleErrorMetres'] for r in rows), 'rows': rows,
              'scope': 'Saved .blend reopened: ankle positions at authored keys; root scale and wrist binding between keys. Not a full mesh collision or interpolated sole-contact proof.'}
    (OUT/'saved_action_validation.json').write_text(json.dumps(result, indent=2), encoding='utf8')
    print('SAVED_ACTIONS_VERIFIED', result['keyChecks'], result['fractionalBindingChecks'], flush=True)


config_data = {'frameSize': SIZE, 'displayScale': SCALE, 'origin': dict(rig.ORIGIN),
               'speed': SPEED, 'count': COUNT, 'facing': 'right', 'gaits': GAITS}
fingerprint = hashlib.sha256((json.dumps(config_data, sort_keys=True) + Path(__file__).read_text(encoding='utf8')).encode()).hexdigest()
contract_path = OUT/'authoring_contract.json'
if args.resume and contract_path.exists():
    previous = json.loads(contract_path.read_text(encoding='utf8'))
    if previous['fingerprint'] != fingerprint:
        raise RuntimeError('Authoring changed: use a fresh output directory instead of mixing frames.')
contract_path.write_text(json.dumps({**config_data, 'fingerprint': fingerprint}, indent=2), encoding='utf8')

if args.mode in ['probe', 'all']:
    result = {'scope': 'Continuous evaluated support ankle motion, nominal 315 screen-world px/s. Not full shoe contact, browser discrete frame, collision, or all 64 movement/aim combinations.',
              'metrics': {gait: probe(gait) for gait in GAITS},
              'baselineMetrics': {gait: probe(gait, baseline=True) for gait in GAITS}}
    (OUT/'support_motion.json').write_text(json.dumps(result, indent=2), encoding='utf8')
if args.mode in ['render', 'all']:
    for gait in GAITS:
        directory = OUT/'frames'/gait
        directory.mkdir(parents=True, exist_ok=True)
        sockets = []
        for index in range(COUNT):
            socket = pose(gait, index/COUNT)
            sockets.append(rig.socket_pixels(socket))
            target = directory/f'{index:03d}.png'
            if not args.resume or not target.exists():
                rig.scene.render.filepath = str(target)
                bpy.ops.render.render(write_still=True)
        (directory/'sockets.json').write_text(json.dumps({'indices': list(range(COUNT)), 'frames': sockets}), encoding='utf8')
        print('GAIT_RENDERED', gait, COUNT, flush=True)
if args.mode in ['build', 'all']:
    library = save_actions()
    (OUT/'action_library.json').write_text(json.dumps(library, indent=2), encoding='utf8')
    audit_saved(library)
print('RELATIVE_GAIT_DONE', args.mode, OUT, flush=True)

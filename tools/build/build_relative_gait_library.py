"""Render only rifle relative locomotion, retaining the existing public library.

Blender --background --python tools/build_relative_gait_library.py -- --mode probe
Use --mode all after the probe passes; --resume checks source fingerprints.
"""
import argparse
import hashlib
import json
import math
import shutil
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

ROOT = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument('--mode', choices=['probe', 'render', 'stops', 'build', 'audit', 'all'], default='probe')
parser.add_argument('--bodies', default='')
parser.add_argument('--resume', action='store_true')
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
OUT = ROOT/'references/silverwolf/model3d/relative_gait_v2'
OUT.mkdir(parents=True, exist_ok=True)
sys.argv = [__file__, '--', '--mode', 'probe', '--frame-size', '768',
            '--output', 'references/silverwolf/model3d/relative_gait_v2']
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

import silverwolf_3d_library as rig
import relative_gait_contract as contract

manifest = contract.manifest()
bodies = args.bodies.split(',') if args.bodies else manifest['directions']
active_motion = None
original_gesture = rig.gesture


def relative_pose(action, phase):
    if active_motion is None or action not in contract.ACTIONS.values():
        return original_gesture(action, phase)
    m = active_motion
    lx, ly = m['localMove']
    half, duty = m['halfStep'], m['contactDuty']
    feet = {}
    for side, offset, sign in [('左', 0, 1), ('右', .5, -1)]:
        u = (phase+offset) % 1
        target = rig.foot_rest[side].copy()
        if u < duty:
            travel = -half + 2*half*u/duty
        else:
            t = (u-duty)/(1-duty)
            tangent = 2*half*(1-duty)/duty
            travel = ((2*t**3-3*t*t+1)*half + (t**3-2*t*t+t)*tangent
                      + (-2*t**3+3*t*t)*(-half) + (t**3-t*t)*tangent)
            target.z += (.15 + .04*max(0, -ly))*math.sin(math.pi*t)**2
        # Constant offset perpendicular to travel: feet pass on opposite sides,
        # while a planted foot retains exactly the ground-cancelling velocity.
        stagger = .07*abs(lx)*sign
        target.x += m['backAxis'][0]*travel - ly*stagger
        target.y = rig.hip_rest[side].y + m['backAxis'][1]*travel + lx*stagger
        feet[side] = target
    return {'feet': feet}


rig.gesture = relative_pose


def pose(kind, body, movement, phase):
    global active_motion
    active_motion = contract.motion(body, movement)
    return rig.apply(contract.ACTIONS[kind], phase, body)


def idle(body):
    global active_motion
    active_motion = None
    return rig.apply('idle_armed_primary', 0, body)


def screen(point):
    p = world_to_camera_view(rig.scene, rig.scene.camera, point)
    return Vector((p.x, 1-p.y))*contract.FRAME_SIZE*contract.SCALE


def probe():
    report_path = OUT/'support_motion.json'
    rows = json.loads(report_path.read_text())['rows'] if args.resume and report_path.exists() else []
    completed = {(r['kind'],r['body'],r['movement']) for r in rows}
    for body in bodies:
        for movement in manifest['directions']:
            for kind in contract.ACTIONS:
                if (kind,body,movement) in completed: continue
                m = contract.motion(body, movement)
                frames = []
                grip_errors, hand_errors, gaps, heights = [], [], [], []
                for i in range(37):
                    phase = i/36
                    sockets = pose(kind, body, movement, phase)
                    feet = {}
                    for side, offset in [('左', 0), ('右', .5)]:
                        point = rig.arm.matrix_world @ rig.arm.pose.bones[side+'足首D'].head
                        support = (phase+offset) % 1 < m['contactDuty']
                        feet[side] = {'world': point, 'point': screen(point), 'support': support}
                        if support: heights.append(point.z)
                    frames.append(feet)
                    gaps.append((feet['左']['world']-feet['右']['world']).length)
                    grip_errors.append((rig.arm.matrix_world @ rig.arm.pose.bones['右手首'].head-Vector(sockets['grip'])).length)
                    hand_errors.append((rig.arm.matrix_world @ rig.arm.pose.bones['左手首'].head-Vector(sockets['support'])).length)
                dt = m['cycleMs']/1000/36
                velocity = Vector(m['screenMove'])*contract.SPEED
                slips = [((b[s]['point']-a[s]['point'])/dt+velocity).length
                         for a, b in zip(frames, frames[1:]) for s in ('左', '右') if a[s]['support'] and b[s]['support']]
                rows.append({'kind': kind, 'body': body, 'movement': movement, 'gait': m['gait'],
                             'cycleMs': m['cycleMs'], 'meanSlip': sum(slips)/len(slips), 'maxSlip': max(slips),
                             'minAnkleGap': min(gaps), 'maxGripError': max(grip_errors), 'maxHandError': max(hand_errors),
                             'supportHeightRange': max(heights)-min(heights),
                             'loopError': max((frames[0][s]['world']-frames[-1][s]['world']).length for s in ('左','右'))})
                report_path.write_text(json.dumps({'scope': '36 intervals/cycle; continuous support ankle, nominal movement; partial until complete=true.',
                                                   'complete': False, 'rows': rows}, indent=2), encoding='utf8')
        print('RELATIVE_PROBED', body, len(rows), flush=True)
    result = {'scope': '36 intervals/cycle; continuous support ankle, nominal actual movement. Not complete shoe/mesh collisions or browser discrete-frame proof.',
              'complete': len(rows)==128,
              'rows': rows, 'summary': {'pairs': len(rows), 'maxMeanSlip': max(r['meanSlip'] for r in rows),
                                       'maxSlip': max(r['maxSlip'] for r in rows), 'maxHandError': max(r['maxHandError'] for r in rows)}}
    (OUT/'support_motion.json').write_text(json.dumps(result, indent=2), encoding='utf8')
    print('RELATIVE_PROBE_DONE', json.dumps(result['summary']), flush=True)
    assert max(r['meanSlip'] for r in rows) < 4 and max(r['maxSlip'] for r in rows) < 15, 'Foot reach/contact failed'
    assert max(r['maxHandError'] for r in rows) < .001, 'Support hand leaves rifle'


def render():
    for body in bodies:
        for movement in manifest['directions']:
            for kind in contract.ACTIONS:
                directory = OUT/'frames'/kind/body/movement
                directory.mkdir(parents=True, exist_ok=True)
                sockets = []
                for i in range(contract.COUNT):
                    value = pose(kind, body, movement, i/contract.COUNT)
                    sockets.append(rig.socket_pixels(value))
                    target = directory/f'{i:03d}.png'
                    if not args.resume or not target.exists():
                        rig.scene.render.filepath = str(target)
                        bpy.ops.render.render(write_still=True)
                (directory/'sockets.json').write_text(json.dumps({'indices': list(range(contract.COUNT)), 'frames': sockets}), encoding='utf8')
                print('RELATIVE_CLIP_DONE', kind, body, movement, flush=True)


def stops():
    for body in bodies:
        for movement in manifest['directions']:
            c = manifest['stops'][body][movement]
            directory = OUT/'frames'/'stop'/body/movement
            directory.mkdir(parents=True, exist_ok=True)
            sockets = []
            for variant, phase in enumerate(c['startingPhases']):
                pose('run', body, movement, phase)
                start = rig.capture_pose()
                idle(body)
                end = rig.capture_pose()
                for step in range(c['framesPerVariant']):
                    index = variant*c['framesPerVariant']+step
                    value = rig.apply_stop_pose(start, end, step/(c['framesPerVariant']-1), 'primary')
                    sockets.append(rig.socket_pixels(value))
                    target = directory/f'{index:03d}.png'
                    if not args.resume or not target.exists():
                        source = (OUT/'frames'/'run'/body/movement/f'{round(phase*contract.COUNT):03d}.png') if step == 0 else (
                            ROOT/'references/silverwolf/model3d/animation_hd_v1/frames/idle_armed_primary'/body/'000.png' if step == 6 else None)
                        if source and source.exists(): shutil.copyfile(source, target)
                        else:
                            rig.scene.render.filepath = str(target)
                            bpy.ops.render.render(write_still=True)
            (directory/'sockets.json').write_text(json.dumps({'indices': list(range(c['count'])), 'frames': sockets}), encoding='utf8')
            print('RELATIVE_STOP_DONE', body, movement, flush=True)


def save_library():
    # Bake one editable source for every run/shoot pair. Settle poses are
    # deterministic interpolation between these actions and the base idle.
    mapping = {}
    for body in bodies:
        for movement in manifest['directions']:
            for kind in contract.ACTIONS:
                channels = [(rig.arm,'body'), (rig.keys,'face'), (rig.model,'root'), (rig.props.root,'weapon')]
                saved = {}
                for obj, label in channels:
                    a = bpy.data.actions.new(f'{kind}_{body}_{movement}__{label}')
                    a.use_fake_user = True
                    saved[label] = a
                c = contract.clip(kind, body, movement)
                for i in range(contract.COUNT+1):
                    pose(kind, body, movement, i/contract.COUNT)
                    frame = 1+i/contract.COUNT*c['cycleMs']/20
                    for obj, label in channels:
                        obj.animation_data_create(); obj.animation_data.action = saved[label]
                    for name in rig.controls:
                        p = rig.arm.pose.bones[name]
                        p.keyframe_insert('location', frame=frame, group=name)
                        p.keyframe_insert('rotation_quaternion', frame=frame, group=name)
                    rig.blink.keyframe_insert('value', frame=frame)
                    for obj in (rig.model,rig.props.root):
                        for field in ('location','rotation_quaternion'): obj.keyframe_insert(field, frame=frame)
                for a in saved.values():
                    for layer in a.layers:
                        for strip in layer.strips:
                            for slot in a.slots:
                                bag = strip.channelbag(slot, ensure=False)
                                if bag:
                                    for curve in bag.fcurves:
                                        for key in curve.keyframe_points: key.interpolation = 'LINEAR'
                                        curve.modifiers.new('CYCLES')
                mapping[f'{kind}/{body}/{movement}'] = {label: a.name for label,a in saved.items()}
        print('RELATIVE_ACTIONS_SAVED', body, flush=True)
    first = f'run/{bodies[0]}/right'
    pose('run', bodies[0], 'right', 0)
    for obj,label in channels:
        obj.animation_data_create(); obj.animation_data.action = bpy.data.actions[mapping[first][label]]
    follow = rig.props.root.constraints.new('COPY_LOCATION')
    follow.name = 'SW Follow Right Wrist'; follow.target = rig.arm; follow.subtarget = '右手首'
    follow.owner_space = follow.target_space = 'WORLD'
    rig.scene['relative_gait_library'] = json.dumps(mapping)
    rig.scene['relative_gait_contract'] = json.dumps(manifest)
    rig.scene.frame_start = 1
    rig.scene.frame_end = round(1+contract.motion(bodies[0],'right')['cycleMs']/20)
    rig.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'silverwolf_relative_gaits.blend'))
    (OUT/'action_library.json').write_text(json.dumps(mapping, indent=2), encoding='utf8')


def audit_saved():
    mapping = json.loads((OUT/'action_library.json').read_text())
    reference = []
    muzzle_local = rig.props.local_points['primary']['muzzle'].copy()
    for key in mapping:
        kind,body,movement = key.split('/')
        for phase in (0, .5, 1):
            sockets = pose(kind,body,movement,phase)
            reference.append({'key': key, 'phase': phase,
                              'feet': {s:list(rig.arm.matrix_world@rig.arm.pose.bones[s+'足首D'].head) for s in ('左','右')},
                              'muzzle': list(sockets['muzzle'])})
    bpy.ops.wm.open_mainfile(filepath=str(OUT/'silverwolf_relative_gaits.blend'))
    scene = bpy.context.scene
    arm = next(o for o in scene.objects if o.type=='ARMATURE')
    mesh = next(o for o in scene.objects if o.type=='MESH')
    model = arm.parent
    weapon = next(o for o in scene.objects if any(c.name=='SW Follow Right Wrist' for c in o.constraints))
    rows = []
    for expected in reference:
        kind,body,movement = expected['key'].split('/')
        for obj,label in [(arm,'body'),(mesh.data.shape_keys,'face'),(model,'root'),(weapon,'weapon')]:
            obj.animation_data_create();obj.animation_data.action=bpy.data.actions[mapping[expected['key']][label]]
        frame = 1+expected['phase']*contract.motion(body,movement)['cycleMs']/20
        scene.frame_set(math.floor(frame),subframe=frame%1)
        ankle_error = max((arm.matrix_world@arm.pose.bones[s+'足首D'].head-Vector(expected['feet'][s])).length for s in ('左','右'))
        muzzle_error = (weapon.matrix_world@muzzle_local-Vector(expected['muzzle'])).length
        assert ankle_error < .0002 and muzzle_error < .0002, (expected['key'],expected['phase'],ankle_error,muzzle_error)
        rows.append({'key':expected['key'],'phase':expected['phase'],'ankleError':ankle_error,'muzzleError':muzzle_error})
    (OUT/'saved_action_validation.json').write_text(json.dumps({'checks':len(rows),'rows':rows},indent=2),encoding='utf8')
    print('RELATIVE_SAVED_VERIFIED',len(rows),flush=True)


sources = ['tools/build_relative_gait_library.py', 'tools/relative_gait_contract.py',
           'tools/silverwolf_3d_library.py', 'tools/silverwolf_3d_props.py', 'tools/silverwolf_3d_gestures.py',
           'references/silverwolf/model3d/proportion_comparison_v1/silverwolf_chibi.blend']
fingerprint = {name: hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in sources}
provenance = OUT/'authoring_sources.json'
if args.resume and provenance.exists():
    assert json.loads(provenance.read_text()) == fingerprint, 'Source changed: do not resume incompatible frames'
provenance.write_text(json.dumps(fingerprint, indent=2), encoding='utf8')
(OUT/'manifest_base.json').write_text(json.dumps(manifest, separators=(',',':')), encoding='utf8')
if args.mode == 'probe': probe()
if args.mode in ('render','all'): render()
if args.mode in ('stops','all'): stops()
if args.mode in ('build','all'): save_library()
if args.mode in ('audit','all'): audit_saved()
print('RELATIVE_LIBRARY_DONE', args.mode, flush=True)

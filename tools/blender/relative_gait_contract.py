"""Shared authoring contract for the rifle's 64 movement/facing pairs."""
import math
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from build_3d_manifest import DIRECTION_YAWS, SCREEN_VECTORS, ORTHO, DISPLAY_SCALE

HALF_STEP = .27
CONTACT = .28
SPEED = 315
FRAME_SIZE = 768
COUNT = 24
SCALE = DISPLAY_SCALE / 2
ORIGIN = {'x': .5, 'y': .7}
ACTIONS = {'run': 'run_armed_primary', 'shoot': 'shoot_run_primary'}


def motion(body, movement):
    x, y = SCREEN_VECTORS[movement]
    length = math.hypot(x, y)
    x, y = x/length, y/length
    pixels = FRAME_SIZE*SCALE/ORTHO
    gx, gy = (x-2*y)/math.sqrt(2)/pixels, (-x-2*y)/math.sqrt(2)/pixels
    ground_length = math.hypot(gx, gy)
    yaw = math.radians(DIRECTION_YAWS[body])
    lx = (math.cos(yaw)*gx + math.sin(yaw)*gy)/ground_length
    ly = (-math.sin(yaw)*gx + math.cos(yaw)*gy)/ground_length
    cycle = 2*HALF_STEP/(CONTACT*ground_length*SPEED)
    names = ['forward', 'forward_left', 'strafe_left', 'backward_left',
             'backward', 'backward_right', 'strafe_right', 'forward_right']
    label = names[math.floor(math.atan2(lx, -ly)/(math.pi/4)+.5) % 8]
    return {'stridePixels': cycle*SPEED, 'cycleMs': cycle*1000, 'referenceSpeed': SPEED,
            'contactDuty': CONTACT, 'halfStep': HALF_STEP, 'backAxis': [-lx, -ly],
            'localMove': [lx, ly], 'screenMove': [x, y], 'gait': label}


def clip(kind, body, movement):
    m = motion(body, movement)
    c = {'texture': f'swrel_{kind}_{body}_{movement}',
         'path': f'assets/sprites/silverwolf/relative_v2/{kind}/{body}/{movement}.png',
         'count': COUNT, 'columns': 4, 'cycleMs': m['cycleMs'], 'loop': True,
         'frameSize': FRAME_SIZE, 'logicalSize': FRAME_SIZE, 'displayScale': SCALE,
         'origin': dict(ORIGIN), 'bakedWeapon': True, 'weaponKind': 'primary',
         'weaponFrames': [], 'bodyDirection': body, 'movementDirection': movement,
         'gait': m['gait'], 'locomotion': m}
    if kind == 'stop':
        c.update(count=56, columns=7, framesPerVariant=7, startingPhases=[i/8 for i in range(8)],
                 cycleMs=120, loop=False, sourceAction='run_armed_primary')
    return c


def manifest():
    dirs = list(DIRECTION_YAWS)
    return {'version': 1, 'speed': SPEED, 'directions': dirs,
            'clips': {action: {body: {move: clip(kind, body, move) for move in dirs} for body in dirs}
                      for kind, action in ACTIONS.items()},
            'stops': {body: {move: clip('stop', body, move) for move in dirs} for body in dirs}}

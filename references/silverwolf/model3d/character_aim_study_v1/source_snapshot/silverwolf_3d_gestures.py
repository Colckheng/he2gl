"""Reusable poses for the Silver Wolf 3D-to-sprite action library.

No Blender dependency: ``gesture(action, phase)`` returns a complete pose, or
None for actions owned by the main animation builder. Positions use armature
model space (+X left, -Y forward, +Z up); rotations are degrees. Hands and feet
are IK targets. Center is a translation, while rootTilt/rootLift/rootShift act
on the whole character and never alter its scale.

Action intent:
    hit_light: quick shoulder recoil with a short protective hand gesture.
    hit_heavy: deep knee compression, head recoil, and a slow recovery.
    knockback: backward body displacement, defensive arms, then regain stance.
    skill_cast_short: aim the left palm, snap a right-hand activation, release.
    skill_cast_long: gather both hands low, raise energy, then push both palms.
    hack_interact: alternating finger taps on a chest-height virtual keyboard.
    interact: reach forward with one hand and return to the neutral stance.
    pickup: squat and reach down beside the leading foot, then stand up.
    stop_skid: brace a forward foot with backward torso lean and counterarms.
    turn_in_place: glance first, shift weight, pivot the feet, and settle.
    stun_loop: sagging shoulders and a slow unsteady head/body circle.
    downed: collapse onto the back and hold a still, low-energy resting pose.
    death: stronger recoil and a final open-arm fall, ending in the downed pose.
    revive: rise from the exact downed pose through seated/crouched positions.
    ultimate_start: collect at the waist, then open into a raised-hand charge.
    ultimate_loop: sustain that charge with subtle, cyclic upper-body motion.
    ultimate_end: release forward, follow through, and recover to neutral.
    taunt: cock a hip and repeatedly beckon with the right hand.
    victory: compact fist pump, then an asymmetric raised-arm victory pose.
    open_chest: squat to a low handle and lift it with both hands.
    use_terminal: reach a high panel, tap twice, and withdraw.
    dash: low forward compression, extended trailing arm, and planted recovery.

One-shot phases clamp to [0, 1]. Loop endpoints agree exactly. The three
ultimate phases have identical shared boundary poses. All poses are authored
as smooth keyframes; interpolation has zero velocity at each authored key.
"""

from copy import deepcopy
import math


ACTIONS = frozenset({
    'hit_light', 'hit_heavy', 'knockback', 'skill_cast_short',
    'skill_cast_long', 'hack_interact', 'interact', 'pickup', 'stop_skid',
    'turn_in_place', 'stun_loop', 'downed', 'death', 'revive',
    'ultimate_start', 'ultimate_loop', 'ultimate_end', 'taunt', 'victory',
    'open_chest', 'use_terminal', 'dash',
})

_NEUTRAL = {
    'center': (0.0, 0.0, -0.008),
    'torso': (0.0, 0.0, 0.0),
    'chest': (0.0, 0.0, 0.0),
    'head': (0.0, 0.0, 0.0),
    'hands': {'左': (0.26, -0.035, 0.64), '右': (-0.26, -0.035, 0.64)},
    'feet': {'左': (0.075, 0.024, 0.077), '右': (-0.075, 0.024, 0.077)},
    'fist': 0.18,
    'blink': 0.0,
    'rootTilt': (0.0, 0.0, 0.0),
    'rootLift': 0.0,
    'rootShift': (0.0, 0.0, 0.0),
}


def _pose(**changes):
    pose = deepcopy(_NEUTRAL)
    for key, value in changes.items():
        if isinstance(value, dict):
            pose[key].update(value)
        else:
            pose[key] = value
    return pose


def _mix(a, b, amount):
    if isinstance(a, dict):
        return {key: _mix(a[key], b[key], amount) for key in a}
    if isinstance(a, (tuple, list)):
        return tuple(_mix(x, y, amount) for x, y in zip(a, b))
    return a + (b - a) * amount


def _track(phase, keys):
    if phase <= keys[0][0]:
        return deepcopy(keys[0][1])
    for (start, a), (end, b) in zip(keys, keys[1:]):
        if phase <= end:
            t = (phase - start) / (end - start)
            return _mix(a, b, t * t * (3.0 - 2.0 * t))
    return deepcopy(keys[-1][1])


_REST = _pose()
_FALLEN = _pose(
    rootTilt=(-90, 0, 0), rootLift=0.24, rootShift=(0, -0.59, 0),
    center=(0, 0, -0.025), torso=(3, 0, -3), head=(-8, 0, 5),
    hands={'左': (0.36, -0.01, 0.71), '右': (-0.35, 0.02, 0.70)},
    feet={'左': (0.105, 0.025, 0.08), '右': (-0.095, 0.06, 0.08)},
    fist=0.03, blink=1.0,
)
_CHARGE = _pose(
    center=(0, 0, -0.04), torso=(3, 0, 0), chest=(-3, 0, 0),
    head=(-8, 0, 0),
    hands={'左': (0.32, -0.11, 1.14), '右': (-0.32, -0.11, 1.14)},
    feet={'左': (0.10, 0.024, 0.077), '右': (-0.10, 0.024, 0.077)},
    fist=0.0,
)


def gesture(action, phase):
    """Return a fresh, finite pose dictionary for an authored action."""
    if action not in ACTIONS:
        return None
    p = max(0.0, min(1.0, float(phase)))
    if not math.isfinite(float(phase)):
        raise ValueError('Gesture phase must be finite')

    if action == 'hit_light':
        return _track(p, [(0, _REST), (.17, _pose(
            center=(.012, .018, -.04), torso=(-9, 0, -8), head=(7, 0, 11),
            hands={'左': (.24, -.16, .84), '右': (-.24, -.07, .72)},
            fist=.55, blink=.9)), (.43, _pose(
            torso=(4, 0, 4), head=(-3, 0, -3), fist=.35)), (1, _REST)])

    if action == 'hit_heavy':
        return _track(p, [(0, _REST), (.20, _pose(
            center=(-.025, .035, -.13), torso=(-15, 5, 12),
            chest=(-9, 0, 0), head=(-12, 0, -8),
            hands={'左': (.28, -.17, .76), '右': (-.27, -.17, .77)},
            fist=.7, blink=1)), (.49, _pose(
            center=(0, .01, -.10), torso=(16, 0, 3), head=(8, 0, 0),
            hands={'左': (.22, -.17, .65), '右': (-.22, -.18, .64)},
            fist=.45, blink=.4)), (1, _REST)])

    if action == 'knockback':
        return _track(p, [(0, _REST), (.25, _pose(
            center=(0, .065, -.055), torso=(-17, 0, 0), head=(-11, 0, 0),
            hands={'左': (.27, -.23, .88), '右': (-.27, -.23, .88)},
            feet={'左': (.09, -.055, .11), '右': (-.085, .14, .077)},
            rootShift=(0, .075, 0), fist=.25, blink=.8)), (.57, _pose(
            center=(0, .01, -.095), torso=(10, 0, 0),
            hands={'左': (.33, -.06, .74), '右': (-.33, -.06, .74)},
            feet={'左': (.09, -.04, .077), '右': (-.09, .10, .077)},
            rootShift=(0, .04, 0))), (1, _REST)])

    if action == 'skill_cast_short':
        return _track(p, [(0, _REST), (.22, _pose(
            torso=(0, 0, -9), head=(0, 0, 5),
            hands={'左': (.19, -.22, .96), '右': (-.18, -.12, .82)}, fist=.05)),
            (.43, _pose(torso=(6, 0, 7), chest=(0, 0, 5),
                hands={'左': (.18, -.28, .95), '右': (-.13, -.30, .96)}, fist=0)),
            (.70, _pose(torso=(2, 0, 4),
                hands={'左': (.22, -.19, .85), '右': (-.23, -.13, .78)}, fist=.1)),
            (1, _REST)])

    if action == 'skill_cast_long':
        return _track(p, [(0, _REST), (.19, _pose(
            center=(0, 0, -.06), torso=(8, 0, 0), head=(9, 0, 0),
            hands={'左': (.12, -.20, .72), '右': (-.12, -.20, .72)}, fist=.15)),
            (.50, _pose(center=(0, 0, -.035), torso=(-4, 0, 0), head=(-6, 0, 0),
                hands={'左': (.17, -.15, 1.12), '右': (-.17, -.15, 1.12)}, fist=0)),
            (.73, _pose(center=(0, -.02, -.08), torso=(12, 0, 0), head=(-4, 0, 0),
                hands={'左': (.22, -.32, .92), '右': (-.22, -.32, .92)}, fist=0)),
            (1, _REST)])

    if action == 'hack_interact':
        a = math.sin(2 * math.pi * p)
        tap = math.sin(4 * math.pi * p)
        return _pose(center=(0, 0, -.02), torso=(3, 0, 0),
            head=(8 + 2*a, 0, 3*a),
            hands={'左': (.15, -.235 - .016*tap, .86 + .024*a),
                   '右': (-.15, -.235 + .016*tap, .86 - .024*a)}, fist=.08)

    if action == 'interact':
        return _track(p, [(0, _REST), (.35, _pose(
            torso=(5, 0, -7), head=(2, 0, -4),
            hands={'右': (-.12, -.30, .92)}, fist=0)),
            (.58, _pose(torso=(7, 0, -10), head=(3, 0, -5),
                hands={'右': (-.11, -.33, .91)}, fist=.25)), (1, _REST)])

    if action == 'pickup':
        return _track(p, [(0, _REST), (.23, _pose(
            center=(.02, -.04, -.13), torso=(18, 0, -5), head=(12, 0, 0),
            hands={'左': (.26, -.14, .57), '右': (-.19, -.26, .51)})),
            (.48, _pose(center=(.015, -.045, -.22), torso=(29, 0, -7),
                chest=(6, 0, 0), head=(9, 0, 0),
                hands={'左': (.26, -.18, .43), '右': (-.13, -.33, .34)}, fist=.05)),
            (.64, _pose(center=(.01, -.02, -.15), torso=(18, 0, -5),
                hands={'左': (.25, -.12, .51), '右': (-.14, -.24, .57)}, fist=.65)),
            (1, _REST)])

    if action == 'stop_skid':
        return _track(p, [(0, _pose(center=(0, 0, -.06), torso=(10, 0, 0),
            hands={'左': (.24, -.16, .78), '右': (-.25, .07, .73)}, fist=.65)),
            (.30, _pose(center=(0, .03, -.13), torso=(-15, 0, 8), head=(5, 0, -5),
                hands={'左': (.33, .035, .79), '右': (-.30, -.21, .85)},
                feet={'左': (.09, -.18, .077), '右': (-.095, .15, .077)}, fist=.7)),
            (.64, _pose(center=(0, 0, -.055), torso=(-5, 0, 3),
                feet={'左': (.085, -.07, .077), '右': (-.085, .055, .077)})),
            (1, _REST)])

    if action == 'turn_in_place':
        return _track(p, [(0, _REST), (.20, _pose(
            head=(0, 0, 28), chest=(0, 0, 9), center=(.02, 0, -.025))),
            (.49, _pose(center=(.025, 0, -.035), rootTilt=(0, 0, 22),
                torso=(0, 0, 13), head=(0, 0, 8),
                hands={'左': (.29, .02, .67), '右': (-.25, -.09, .71)},
                feet={'左': (.09, .015, .077), '右': (-.095, -.015, .13)})),
            (.75, _pose(rootTilt=(0, 0, 12), torso=(0, 0, -7), head=(0, 0, -9),
                feet={'左': (.08, .015, .105), '右': (-.08, .024, .077)})),
            (1, _REST)])

    if action == 'stun_loop':
        a = math.sin(2 * math.pi * p)
        b = math.cos(2 * math.pi * p)
        return _pose(center=(.013*a, .008*b, -.075), torso=(8+2*b, 3*a, 3*a),
            head=(12+4*b, 4*a, -7*a),
            hands={'左': (.27+.01*a, -.085, .59), '右': (-.27+.01*a, -.085, .59)},
            fist=.04, blink=.5+.2*b)

    if action in ('death', 'downed'):
        heavy = action == 'death'
        return _track(p, [(0, _REST), (.15, _pose(
            center=(0, .02, -.09), torso=(-13 if heavy else 13, 0, 4),
            head=(-12 if heavy else 15, 0, 0),
            hands={'左': (.29, -.13, .82), '右': (-.29, -.13, .82)}, blink=.8)),
            (.40, _pose(rootTilt=(-43, 0, 0), rootLift=.20, rootShift=(0, -.24, 0),
                center=(0, 0, -.08), torso=(9, 0, 0), head=(8, 0, 2),
                hands={'左': (.35, -.02, .86), '右': (-.35, -.02, .86)},
                feet={'左': (.10, -.04, .09), '右': (-.10, .04, .10)},
                fist=.06, blink=1)),
            (.68 if heavy else .76, _FALLEN), (1, _FALLEN)])

    if action == 'revive':
        return _track(p, [(0, _FALLEN), (.21, _pose(
            rootTilt=(-71, 0, 0), rootLift=.23, rootShift=(0, -.45, 0),
            center=(0, 0, -.08), torso=(17, 0, 0), head=(14, 0, 0),
            hands={'左': (.29, .01, .68), '右': (-.29, .01, .68)}, blink=.5)),
            (.52, _pose(rootTilt=(-24, 0, 0), rootLift=.10, rootShift=(0, -.13, 0),
                center=(0, -.015, -.18), torso=(22, 0, 0), head=(6, 0, 0),
                hands={'左': (.24, -.15, .45), '右': (-.24, -.15, .45)}, fist=.1)),
            (.78, _pose(center=(0, -.025, -.105), torso=(17, 0, 0),
                hands={'左': (.26, -.15, .59), '右': (-.26, -.15, .59)})),
            (1, _REST)])

    if action == 'ultimate_start':
        return _track(p, [(0, _REST), (.28, _pose(
            center=(0, 0, -.10), torso=(9, 0, 0), head=(10, 0, 0),
            hands={'左': (.10, -.19, .74), '右': (-.10, -.19, .74)}, fist=.6)),
            (.64, _pose(center=(0, 0, -.065), torso=(-3, 0, 0), head=(-3, 0, 0),
                hands={'左': (.21, -.16, 1.02), '右': (-.21, -.16, 1.02)}, fist=.1)),
            (1, _CHARGE)])

    if action == 'ultimate_loop':
        a = math.sin(2 * math.pi * p)
        pose = deepcopy(_CHARGE)
        pose['center'] = (0, 0, -.04+.005*a)
        pose['chest'] = (-3+1.1*a, 0, 1.5*a)
        pose['head'] = (-8+.8*a, 0, -1.5*a)
        pose['hands'] = {'左': (.32+.008*a, -.11, 1.14+.012*a),
                         '右': (-.32-.008*a, -.11, 1.14+.012*a)}
        return pose

    if action == 'ultimate_end':
        return _track(p, [(0, _CHARGE), (.23, _pose(
            center=(0, -.025, -.10), torso=(16, 0, 0), head=(-5, 0, 0),
            hands={'左': (.22, -.33, .92), '右': (-.22, -.33, .92)}, fist=0)),
            (.48, _pose(center=(0, 0, -.075), torso=(7, 0, 0),
                hands={'左': (.33, -.14, .82), '右': (-.33, -.14, .82)}, fist=.05)),
            (1, _REST)])

    if action == 'taunt':
        hip = _pose(center=(.025, 0, -.028), torso=(0, -4, -7), head=(-3, 0, 7),
            hands={'左': (.25, -.02, .77), '右': (-.23, -.22, 1.01)}, fist=.05)
        beckon = _pose(center=(.025, 0, -.028), torso=(0, -4, -7), head=(-3, 0, 7),
            hands={'左': (.25, -.02, .77), '右': (-.18, -.14, 1.04)}, fist=.72)
        return _track(p, [(0, _REST), (.22, hip), (.36, beckon), (.49, hip),
                          (.62, beckon), (.75, hip), (1, _REST)])

    if action == 'victory':
        pump = _pose(center=(0, 0, -.02), torso=(-3, 0, -5), head=(-5, 0, 5),
            hands={'左': (.25, -.025, .77), '右': (-.22, -.07, 1.21)}, fist=.95)
        return _track(p, [(0, _REST), (.20, _pose(center=(0, 0, -.07),
            hands={'左': (.25, -.06, .74), '右': (-.17, -.19, .95)}, fist=.95)),
            (.40, pump), (.55, _pose(center=(0, 0, -.035), torso=(0, 0, -5),
                hands={'左': (.25, -.025, .77), '右': (-.19, -.11, 1.09)}, fist=.95)),
            (.72, pump), (.83, pump), (1, _REST)])

    if action == 'open_chest':
        return _track(p, [(0, _REST), (.32, _pose(
            center=(0, -.025, -.18), torso=(24, 0, 0), head=(13, 0, 0),
            hands={'左': (.17, -.32, .44), '右': (-.17, -.32, .44)}, fist=.1)),
            (.54, _pose(center=(0, -.015, -.12), torso=(15, 0, 0), head=(4, 0, 0),
                hands={'左': (.18, -.29, .66), '右': (-.18, -.29, .66)}, fist=.65)),
            (.75, _pose(torso=(2, 0, 0), head=(-6, 0, 0),
                hands={'左': (.24, -.20, .98), '右': (-.24, -.20, .98)}, fist=.1)),
            (1, _REST)])

    if action == 'use_terminal':
        ready = _pose(torso=(3, 0, -4), head=(-2, 0, -5),
            hands={'左': (.22, -.10, .81), '右': (-.14, -.26, 1.04)}, fist=.12)
        touch = _pose(torso=(4, 0, -6), head=(-2, 0, -5),
            hands={'左': (.22, -.10, .81), '右': (-.13, -.30, 1.02)}, fist=.05)
        return _track(p, [(0, _REST), (.25, ready), (.38, touch), (.48, ready),
                          (.60, touch), (.72, ready), (1, _REST)])

    if action == 'dash':
        return _track(p, [(0, _REST), (.15, _pose(
            center=(0, -.015, -.17), torso=(19, 0, -4), head=(-8, 0, 3),
            hands={'左': (.24, -.18, .63), '右': (-.25, .06, .64)}, fist=.9)),
            (.38, _pose(center=(0, -.07, -.15), torso=(26, 0, -8), head=(-13, 0, 5),
                hands={'左': (.18, -.30, .71), '右': (-.27, .07, .64)},
                feet={'左': (.085, -.16, .095), '右': (-.085, .22, .13)}, fist=.95)),
            (.72, _pose(center=(0, -.02, -.14), torso=(12, 0, 3), head=(-4, 0, 0),
                hands={'左': (.28, -.10, .72), '右': (-.23, -.17, .73)},
                feet={'左': (.09, -.16, .077), '右': (-.09, .12, .077)}, fist=.75)),
            (1, _REST)])

    raise AssertionError('Listed gesture has no pose: ' + action)


def _numbers(value):
    if isinstance(value, dict):
        for child in value.values():
            yield from _numbers(child)
    elif isinstance(value, (tuple, list)):
        for child in value:
            yield from _numbers(child)
    else:
        yield float(value)


def validate():
    """Check coverage, finite values, and important authored transitions."""
    assert len(ACTIONS) == 22
    for action in ACTIONS:
        for frame in range(101):
            pose = gesture(action, frame / 100)
            assert set(pose) == set(_NEUTRAL), action
            assert all(math.isfinite(value) for value in _numbers(pose)), action
            assert 0 <= pose['fist'] <= 1 and 0 <= pose['blink'] <= 1, action
    assert gesture('unknown', 0) is None
    for action in ('hack_interact', 'stun_loop', 'ultimate_loop'):
        assert max(abs(a-b) for a, b in zip(_numbers(gesture(action, 0)),
                   _numbers(gesture(action, 1)))) < 1e-12, action
    assert gesture('ultimate_start', 1) == gesture('ultimate_loop', 0)
    assert max(abs(a-b) for a, b in zip(_numbers(gesture('ultimate_loop', 1)),
               _numbers(gesture('ultimate_end', 0)))) < 1e-12
    assert gesture('death', 1) == gesture('downed', 1) == gesture('revive', 0)
    return {'actions': len(ACTIONS), 'sampled_poses': len(ACTIONS) * 101,
            'finite': True, 'loop_and_transition_continuity': True}


if __name__ == '__main__':
    print(validate())

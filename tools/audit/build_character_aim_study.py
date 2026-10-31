"""Isolated grip refinement and authored idle/aim transition, never publishes assets."""
import sys, json, math, hashlib, shutil, time, argparse
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
p=argparse.ArgumentParser()
p.add_argument('--output',default='character_aim_study_v1')
p.add_argument('--probe',action='store_true')
opt=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
if Path(opt.output).name!=opt.output or opt.output in ['.','..']:raise ValueError('Use a directory name')
OUT=ROOT/'references/silverwolf/model3d'/opt.output
if OUT.exists():raise FileExistsError(OUT)
OUT.mkdir()
sys.argv=[__file__,'--','--mode','probe','--frame-size','768','--output',str(OUT.relative_to(ROOT))]
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

import silverwolf_3d_library as rig
import bpy
from mathutils import Vector, Quaternion

VIEWS=['down','right','down_right','up']
FPS=25
DURATION=1.6
# Weapon-space wrist offsets: contact surface and wrist pivot are distinct.
RIGHT_WRIST=Vector((-.045,.015,.025))
LEFT_WRIST=Vector((.08,-.159,.008))
original_pose=rig.arm_pose
original_props=rig.props.update
blend=0.0

def smooth(t):return max(0,min(1,t))**2*(3-2*max(0,min(1,t)))
def amount(t):
    if t<.24:return 0.0
    if t<.60:return smooth((t-.24)/.36)
    if t<1.0:return 1.0
    if t<1.4:return 1-smooth((t-1.0)/.4)
    return 0.0

def pose(action,phase):
    q,kind,aim=original_pose('aim_hold_primary',0)
    a=blend
    q.update(center=(0,0,-.026-.008*a),torso=(5+2*a,0,-7-a),
             chest=(0,0,3+a),head=(-2-a,0,4))
    aim=Vector((0,-1,-.22*(1-a))).normalized()
    y=-aim;x=y.cross(Vector((0,0,1))).normalized();z=x.cross(y).normalized()
    root=Vector((-.125,-.10+.005*a,.785+.09*a))
    q['hands']['右']=root+x*RIGHT_WRIST.x+y*RIGHT_WRIST.y+z*RIGHT_WRIST.z
    q['feet']={'左':tuple(rig.foot_rest['左']+Vector((.025,-.025,0))),
               '右':tuple(rig.foot_rest['右']+Vector((-.025,.025,0)))}
    return q,kind,aim

def props_update(*args,**kwargs):
    sockets=original_props(*args,**kwargs)
    matrix=rig.props.root.matrix_world.copy()
    matrix.translation-=matrix.to_3x3()@RIGHT_WRIST
    rig.props.root.matrix_world=matrix
    return {k:matrix@v if v is not None else None for k,v in rig.props.local_points['primary'].items()}|{'kind':'primary'}

rig.arm_pose=pose
rig.props.update=props_update
thumbs=[n for n in rig.arm.pose.bones.keys() if n.startswith(('左','右')) and '親指' in n]
rig.controls.update(thumbs)

def orient_hand(side,primary,across):
    wrist=rig.arm.pose.bones[side+'手首']
    middle=rig.arm.pose.bones[side+'中指１']
    rig.point_bone(side+'手首',middle.head-wrist.head,primary)
    knuckles=rig.arm.pose.bones[side+'人指１'].head-rig.arm.pose.bones[side+'小指１'].head
    axis=primary.normalized()
    a=(knuckles-axis*knuckles.dot(axis)).normalized()
    b=(across-axis*across.dot(axis)).normalized()
    angle=math.atan2(axis.dot(a.cross(b)),a.dot(b))
    matrix=Quaternion(axis,angle).to_matrix().to_4x4()@wrist.matrix
    matrix.translation=wrist.matrix.translation
    wrist.matrix=matrix
    bpy.context.view_layer.update()

def point_chain(side,finger,directions,gun_to_arm):
    for suffix,direction in zip('１２３',directions):
        bone=rig.arm.pose.bones[side+finger+suffix]
        rig.point_bone(bone.name,bone.tail-bone.head,gun_to_arm@Vector(direction))

def apply(t,direction):
    global blend
    blend=amount(t)
    sockets=rig.apply('aim_hold_primary',0,direction)
    matrix=rig.props.root.matrix_world.copy()
    inv_arm=rig.arm.matrix_world.inverted()
    local=inv_arm@matrix
    rot=local.to_3x3()
    rig.hand_target('左',local@LEFT_WRIST)
    orient_hand('左',rot@Vector((-1,0,0)),rot@Vector((0,-1,0)))
    orient_hand('右',rot@Vector((0,0,-1)),rot@Vector((0,-1,0)))
    for finger in ['中指','薬指','小指']:
        point_chain('右',finger,[(1,-.2,0),(.2,-1,0),(-1,-.2,0)],rot)
    # Resting trigger finger lies forward of the grip; this is not a firing clip.
    point_chain('右','人指',[(.1,-1,.35),(0,-1,.2),(0,-1,0)],rot)
    for finger in ['人指','中指','薬指','小指']:
        point_chain('左',finger,[(-1,0,0),(-.3,0,1),(0,0,1)],rot)
    # Thumb chains are reset by rig.apply and posed explicitly, not left splayed.
    for side,dirs in [('左',[(0,-1,0),(-1,0,.1),(-1,0,0)]),
                      ('右',[(1,0,-.2),(0,-1,0),(-1,-.2,0)])]:
        for suffix,d in zip('０１２',dirs):
            bone=rig.arm.pose.bones[side+'親指'+suffix]
            rig.point_bone(bone.name,bone.tail-bone.head,rot@Vector(d))
    bpy.context.view_layer.update()
    inv=matrix.inverted()
    bones={n: {'head':list(inv@rig.arm.matrix_world@rig.arm.pose.bones[n].head),
               'tail':list(inv@rig.arm.matrix_world@rig.arm.pose.bones[n].tail)}
           for n in ['左手首','右手首','右腕','左足ＩＫ','右足ＩＫ','右人指３','左中指３']}
    right_error=(Vector(bones['右手首']['head'])-RIGHT_WRIST).length
    left_error=(Vector(bones['左手首']['head'])-LEFT_WRIST).length
    shoulder_gap=(Vector(bones['右腕']['head'])-Vector((0,.106,.04))).length
    return {'time':t,'blend':blend,'sockets':rig.socket_pixels(sockets),'bonesWeaponSpace':bones,
            'footIKWorld':{s:list(rig.arm.matrix_world@rig.arm.pose.bones[s+'足ＩＫ'].head) for s in ['左','右']},
            'rightWristTargetError':right_error,'leftWristTargetError':left_error,
            'shoulderBoneToButtCenter':shoulder_gap}

def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
protected=list((ROOT/'public/assets/data').glob('silverwolf*'))+[ROOT/'public/game.js',ROOT/'public/character-3d.js']
hashes={str(f.relative_to(ROOT)):digest(f) for f in protected}
source_dir=OUT/'source_snapshot';source_dir.mkdir()
for name in ['build_character_aim_study.py','silverwolf_3d_library.py','silverwolf_3d_props.py','silverwolf_3d_gestures.py','build_3d_manifest.py']:
    shutil.copy2(next(p for p in (ROOT/'tools'/'audit'/name,ROOT/'tools'/'blender'/name,ROOT/'tools'/'build'/name) if p.exists()),source_dir/name)
report={'scope':'Authored grip and idle/aim preview; not gameplay or collision certification',
        'fps':FPS,'duration':DURATION,'views':{},'protectedHashes':hashes,
        'sourceHashes':{f.name:digest(f) for f in source_dir.iterdir()},
        'configuration':{'rightWrist':list(RIGHT_WRIST),'leftWrist':list(LEFT_WRIST)},
        'blender':bpy.app.version_string}
start=time.monotonic()
times=[0,.8] if opt.probe else [i/FPS for i in range(round(DURATION*FPS)+1)]
for direction in VIEWS:
    folder=OUT/'frames'/direction;folder.mkdir(parents=True)
    entries=[]
    for i,t in enumerate(times):
        state=apply(t,direction)
        rig.scene.render.filepath=str(folder/f'{i:03}.png')
        bpy.ops.render.render(write_still=True)
        entries.append(state)
    report['views'][direction]=entries
    print('AIM_VIEW_DONE',direction,flush=True)

# Bake the same solved poses to a new editable action, including hand/thumb bones.
channels=[(rig.arm,'body'),(rig.keys,'face'),(rig.model,'root'),(rig.props.root,'weapon')]
actions={label:bpy.data.actions.new('polish_idle_aim__'+label) for _,label in channels}
for action in actions.values():action.use_fake_user=True
expected={}
for i in range(round(DURATION*FPS)+1):
    apply(i/FPS,'down_right')
    if i%5==0:
        expected[i+1]={'bones':{n:list(rig.arm.matrix_world@rig.arm.pose.bones[n].head) for n in rig.controls},
                       'weapon':[list(row) for row in rig.props.root.matrix_world]}
    for obj,label in channels:obj.animation_data_create();obj.animation_data.action=actions[label]
    for name in rig.controls:
        bone=rig.arm.pose.bones[name]
        for prop in ['location','rotation_quaternion','scale']:bone.keyframe_insert(prop,frame=i+1,group=name)
    rig.blink.keyframe_insert('value',frame=i+1)
    for obj in [rig.model,rig.props.root]:
        for prop in ['location','rotation_quaternion','scale']:obj.keyframe_insert(prop,frame=i+1)
for action in actions.values():
    for layer in action.layers:
        for strip in layer.strips:
            for slot in action.slots:
                bag=strip.channelbag(slot,ensure=False)
                if bag:
                    for curve in bag.fcurves:
                        for key in curve.keyframe_points:key.interpolation='LINEAR'
for obj,label in channels:obj.animation_data_create();obj.animation_data.action=actions[label]
rig.scene.render.fps=FPS;rig.scene.frame_start=1;rig.scene.frame_end=round(DURATION*FPS)+1
rig.scene.frame_set(21)
rig.scene['authoritative_source']='source_snapshot/build_character_aim_study.py'
rig.scene['preview_only']='Idle/aim transition, no gameplay firing or timing change'
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'silverwolf_idle_aim.blend'))
bpy.ops.wm.open_mainfile(filepath=str(OUT/'silverwolf_idle_aim.blend'))
arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
weapon=bpy.data.objects['SW_Props_Grip']
checks=[]
for frame,reference in expected.items():
    bpy.context.scene.frame_set(frame)
    error=max((arm.matrix_world@arm.pose.bones[n].head-Vector(v)).length for n,v in reference['bones'].items())
    weapon_error=max(abs(weapon.matrix_world[r][c]-reference['weapon'][r][c]) for r in range(4) for c in range(4))
    checks.append({'frame':frame,'maxBoneHeadError':error,'weaponMatrixError':weapon_error})
report['reopenedBakeChecks']=checks
report['bakePassed']=all(c['maxBoneHeadError']<1e-4 and c['weaponMatrixError']<1e-4 for c in checks)
report['seconds']=time.monotonic()-start
report['protectedFilesUnchanged']=all(digest(ROOT/f)==v for f,v in hashes.items())
assert report['protectedFilesUnchanged']
(OUT/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
assert report['bakePassed'],checks
print('AIM_STUDY_DONE',report['seconds'],flush=True)

"""Complete editable Silver Wolf action library and eight-direction sprite renders.

Blender --background --python this.py -- --mode review|all|build [--actions a,b]
All directions/actions share one orthographic camera, scale, canvas and ground root.
"""
import argparse
import json
import math
import sys
import time
from pathlib import Path
import bpy
from mathutils import Vector, Quaternion, Euler, Matrix
from bpy_extras.object_utils import world_to_camera_view

ROOT=Path(__file__).resolve().parents[2]
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from build_3d_manifest import build, WORK, SIZE, ORIGIN, ORTHO, DIRECTION_YAWS, RUN_HALF_STEP, RUN_CONTACT, locomotion
from silverwolf_3d_props import create_props
from silverwolf_3d_gestures import gesture

parser=argparse.ArgumentParser()
parser.add_argument('--mode',choices=['review','all','build','probe','stops'],default='review')
parser.add_argument('--actions',default='')
parser.add_argument('--directions',default='')
parser.add_argument('--resume',action='store_true')
parser.add_argument('--frame-size',type=int,choices=[384,768],default=SIZE)
parser.add_argument('--output',default='')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
if args.output:WORK=ROOT/args.output
WORK.mkdir(exist_ok=True)
(WORK/'frames').mkdir(exist_ok=True)
(WORK/'review').mkdir(exist_ok=True)
manifest=build()
definitions=json.loads((ROOT/'public/assets/data/silverwolf_runtime_v1.json').read_text(encoding='utf-8'))['actions']
bpy.ops.wm.open_mainfile(filepath=str(WORK.parent/'proportion_comparison_v1/silverwolf_chibi.blend'))
scene=bpy.context.scene
arm=next(o for o in scene.objects if o.type=='ARMATURE')
mesh=next(o for o in scene.objects if o.type=='MESH')
model=arm.parent
base={p.name:p.matrix_basis.copy() for p in arm.pose.bones}
rest_q={p.name:p.bone.matrix_local.to_quaternion() for p in arm.pose.bones}
base_q={p.name:p.rotation_quaternion.copy() for p in arm.pose.bones}
keys=mesh.data.shape_keys
blink=keys.key_blocks.get('まばたき')
props=create_props(scene)
foot_rest={s:arm.data.bones[s+'足ＩＫ'].head_local.copy() for s in ['左','右']}
hip_rest={s:arm.data.bones[s+'足'].head_local.copy() for s in ['左','右']}
fingers=[n for n in arm.pose.bones.keys() if n[:1] in ['左','右'] and any(t in n for t in ['中指','人指','薬指','小指']) and n[-1:] in '１２３']
hair=[n for n in ['HairRA1_JNT','HairRB1_JNT','HairRC1_JNT'] if n in arm.pose.bones]
controls={'センター','上半身','上半身2','頭','左腕','右腕','左ひじ','右ひじ','左手首','右手首','左足ＩＫ','右足ＩＫ',*fingers,*hair}
for pb in arm.pose.bones:
    pb.ik_stretch=0
    for constraint in pb.constraints:
        if constraint.type=='IK':constraint.use_stretch=False
knife=bpy.data.materials.get('匕首')
if knife:
    knife.node_tree.nodes.clear()
    n=knife.node_tree.nodes.new('ShaderNodeBsdfTransparent')
    out=knife.node_tree.nodes.new('ShaderNodeOutputMaterial')
    knife.node_tree.links.new(n.outputs[0],out.inputs['Surface'])
scene.render.engine='BLENDER_EEVEE'
scene.render.resolution_x=scene.render.resolution_y=args.frame_size
scene.render.resolution_percentage=100
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.file_format='PNG'
scene.render.film_transparent=True
scene.render.fps=50
scene.render.fps_base=1
if hasattr(scene,'eevee'):
    if hasattr(scene.eevee,'taa_render_samples'):scene.eevee.taa_render_samples=16
scene.camera.data.ortho_scale=ORTHO
scene.camera.data.shift_x=scene.camera.data.shift_y=0
bpy.context.view_layer.update()
ground=world_to_camera_view(scene,scene.camera,Vector((0,0,0)))
scene.camera.data.shift_x+=ground.x-ORIGIN['x']
scene.camera.data.shift_y+=ground.y-(1-ORIGIN['y'])
bpy.context.view_layer.update()
CAMERA=scene.camera.matrix_world.copy()
DIRECTIONS=DIRECTION_YAWS

def smooth(a):
    a=max(0,min(1,a));return a*a*(3-2*a)

def mix(a,b,t):return a+(b-a)*t

def rotate(name,angles):
    q=Euler(tuple(math.radians(v) for v in angles),'XYZ').to_quaternion()
    p=arm.pose.bones[name]
    p.rotation_mode='QUATERNION'
    p.rotation_quaternion=rest_q[name].inverted()@q@rest_q[name]@base_q[name]

def translate(name,delta):
    arm.pose.bones[name].location=arm.data.bones[name].matrix_local.to_3x3().inverted()@Vector(delta)

def curl(amount):
    for name in fingers:
        p=arm.pose.bones[name]
        direction=(p.bone.tail_local-p.bone.head_local).normalized()
        axis=rest_q[name].inverted()@direction.cross(Vector((0,1,0))).normalized()
        p.rotation_mode='QUATERNION'
        p.rotation_quaternion=Quaternion(axis,math.radians({'１':35,'２':55,'３':30}[name[-1]])*amount)@base_q[name]

def point_bone(name,current,target):
    p=arm.pose.bones[name]
    rotation=Vector(current).rotation_difference(Vector(target)).to_matrix().to_4x4()
    result=rotation@p.matrix
    result.translation=p.matrix.translation
    p.matrix=result
    p.scale=(1,1,1)
    bpy.context.view_layer.update()

def hand_target(side,target):
    # Analytic two-segment arm solve preserves lengths and the source twist-bone chain.
    shoulder=arm.pose.bones[side+'腕'].head.copy()
    elbow=arm.pose.bones[side+'ひじ'].head.copy()
    wrist=arm.pose.bones[side+'手首'].head.copy()
    l1=(elbow-shoulder).length;l2=(wrist-elbow).length
    delta=Vector(target)-shoulder
    distance=max(.02,min(delta.length,l1+l2-.003))
    unit=delta.normalized()
    reach=shoulder+unit*distance
    along=(l1*l1-l2*l2+distance*distance)/(2*distance)
    height=math.sqrt(max(0,l1*l1-along*along))
    pole=Vector((.85 if side=='左' else -.85,.28,-.6))
    normal=(pole-unit*pole.dot(unit)).normalized()
    desired_elbow=shoulder+unit*along+normal*height
    point_bone(side+'腕',elbow-shoulder,desired_elbow-shoulder)
    actual_elbow=arm.pose.bones[side+'ひじ'].head.copy()
    actual_wrist=arm.pose.bones[side+'手首'].head.copy()
    point_bone(side+'ひじ',actual_wrist-actual_elbow,reach-actual_elbow)

def running(p):
    theta=2*math.pi*p
    return {'center':(0,0,-.095-.012*math.sin(2*theta)), 'torso':(8,0,0),
        'chest':(0,0,3*math.cos(theta)),'head':(-5,0,0),'fist':.85,
        'hands':{'左':(.19,-.12-.10*math.cos(theta),.76+.06*math.cos(theta)),
                 '右':(-.19,-.12+.10*math.cos(theta),.76-.06*math.cos(theta))}}

def arm_pose(action,p):
    definition=definitions[action]
    mode=definition['mode']
    moving='run' in mode
    q=running(p) if moving else {'center':(0,0,-.008+.003*math.sin(p*2*math.pi)),
        'head':(0,0,.6*math.sin(p*2*math.pi)), 'fist':.18}
    kind=definition['stance'] if definition['stance'] in ['primary','secondary','melee'] else None
    aim=Vector((0,-1,0))
    if kind in ['primary','secondary']:
        recoil=max(0,1-p/.23)**2*.035 if mode in ['shoot','shoot_run'] else 0
        if moving:recoil=max(0,math.sin(p*4*math.pi))**8*.018
        right=Vector((-.13,-.19+recoil,.87))
        if kind=='secondary':right=Vector((-.14,-.29+recoil,.87))
        left=Vector((.07,-.32+recoil,.84)) if kind=='primary' else Vector((.16,-.1,.72))
        q['fist']=.86
        q['torso']=(4 if not moving else 10,0,-4)
        q['head']=(-2,0,3)
        if mode=='idle':
            right=Vector((-.15,-.14,.77));left=Vector((.07,-.27,.74)) if kind=='primary' else Vector((.2,-.035,.62))
            aim=Vector((0,-1,-.30))
        if mode=='run':aim=Vector((0,-1,-.14))
        if mode=='reload':
            lift=math.sin(math.pi*p)
            right=Vector((-.12,-.19,.82+.06*lift))
            aim=Vector((-.22*lift,-1,.5*lift))
            # Magazine reach, insert, and charging-hand return are separate beats.
            if p<.25:left=Vector((mix(.07,.15,smooth(p/.25)),mix(-.32,-.02,smooth(p/.25)),mix(.84,.55,smooth(p/.25))))
            elif p<.60:left=Vector((mix(.15,-.04,smooth((p-.25)/.35)),mix(-.02,-.24,smooth((p-.25)/.35)),mix(.55,.79,smooth((p-.25)/.35))))
            else:left=Vector((mix(-.04,.07,smooth((p-.6)/.4)),-.28,.79+.05*smooth((p-.6)/.4)))
            q['head']=(8*lift,0,-7*lift)
        if mode=='switch':
            t=smooth(p)
            right=Vector((-.16,mix(.02,-.19,t),mix(.59,.87,t)))
            left=Vector((mix(.22,.07,t),mix(-.02,-.32,t),mix(.60,.84,t))) if kind=='primary' else left
            aim=Vector((0,-1,mix(-.8,0,t)))
        if mode=='charge':
            pulse=math.sin(p*math.pi)
            q['center']=(0,.018,-.035-.018*pulse)
            q['torso']=(-5*pulse,0,-5)
            right.z+=.015*pulse;left.z+=.015*pulse
        q['hands']={'左':tuple(left),'右':tuple(right)}
    elif kind=='melee':
        q['fist']=.95
        q['hands']={'右':(-.22,-.14,.79),'左':(.2,-.13,.81)}
        aim=Vector((-.1,-1,.2))
        if mode=='idle':q['hands']['右']=(-.24,-.02,.61);aim=Vector((0,0,-1))
        elif mode=='run':q['hands']['右']=(-.23,-.10,.75);aim=Vector((0,-1,-.3))
        elif mode=='switch':
            t=smooth(p);q['hands']['右']=(-.22,-.02-.12*t,.60+.19*t)
        elif mode=='melee_ready':
            q['torso']=(7,0,-12);q['hands']['右']=(-.2,-.15,.95)
        elif mode in ['melee','melee_dash']:
            # Anticipation before the configured melee window, slash, controlled recovery.
            strike=smooth((p-.22)/.34)
            recovery=smooth((p-.63)/.37)
            reverse=action=='melee_slash_2'
            x=mix(-.30,.28,strike) if not reverse else mix(.24,-.28,strike)
            z=mix(1.06,.66,strike) if not reverse else mix(.71,1.03,strike)
            q['hands']['右']=(mix(x,-.22,recovery),-.24-.06*math.sin(math.pi*p),mix(z,.79,recovery))
            q['hands']['左']=(.22,-.05,.81)
            q['chest']=(0,0,(-28+60*strike)*(1-recovery)*(1 if not reverse else -1))
            q['torso']=(12*math.sin(math.pi*p),0,0)
            q['center']=(0,-.04*math.sin(math.pi*p),-.045*math.sin(math.pi*p))
            aim=Vector(((1 if not reverse else -1)*math.sin(strike*math.pi),-1,.5-strike))
    if action=='holster_weapon':
        q['hands']={'右':(-.18,-.13+.18*smooth(p),.85-.27*smooth(p)),'左':(.22,-.03,.63)}
        q['head']=(0,0,-7*math.sin(math.pi*p))
    return q,kind,aim.normalized()

def apply(action,p,direction='down_right'):
    arm.animation_data_clear();keys.animation_data_clear();model.animation_data_clear()
    for n in controls:arm.pose.bones[n].matrix_basis=base[n].copy()
    for k in keys.key_blocks:k.value=0
    model.location=(0,0,0);model.rotation_euler=(0,0,0);model.scale=(1,1,1)
    bpy.context.view_layer.update()
    spec,kind,aim=arm_pose(action,p)
    custom=gesture(action,p)
    if custom:spec.update(custom)
    translate('センター',spec.get('center',(0,0,-.008)))
    for name,field in [('上半身','torso'),('上半身2','chest'),('頭','head')]:rotate(name,spec.get(field,(0,0,0)))
    curl(spec.get('fist',.18))
    blink.value=spec.get('blink',max(0,1-abs((p%1)-.70)/.06) if definitions[action]['loop'] else 0)
    moving='run' in definitions[action]['mode']
    for side,offset in [('左',0),('右',.5)]:
        target=foot_rest[side].copy()
        if moving:
            u=(p+offset)%1;duty=RUN_CONTACT;half=RUN_HALF_STEP
            if u<duty:travel=-half+2*half*u/duty
            else:
                t=(u-duty)/(1-duty)
                # Match support velocity at lift-off/touchdown (C1 loop).
                tangent=2*half*(1-duty)/duty
                travel=(2*t**3-3*t*t+1)*half+(t**3-2*t*t+t)*tangent+(-2*t**3+3*t*t)*(-half)+(t**3-t*t)*tangent
                target.z+=.19*math.sin(math.pi*t)**2
            axis=locomotion(direction)['backAxis']
            target.x+=axis[0]*travel;target.y=hip_rest[side].y+axis[1]*travel
        target=Vector(spec.get('feet',{}).get(side,target))
        translate(side+'足ＩＫ',target-foot_rest[side])
    for i,name in enumerate(hair):rotate(name,(1.2*math.sin(p*4*math.pi-.5-i*.18) if moving else .5*math.sin(p*2*math.pi),0,0))
    bpy.context.view_layer.update()
    for side,target in spec.get('hands',{}).items():hand_target(side,target)
    tilt=Euler(tuple(math.radians(v) for v in spec.get('rootTilt',(0,0,0))),'XYZ').to_quaternion()
    turn=Quaternion(Vector((0,0,1)),math.radians(DIRECTIONS[direction]))
    model.rotation_mode='QUATERNION';model.rotation_quaternion=turn@tilt
    shift=Vector(spec.get('rootShift',(0,0,0)));shift.z+=spec.get('rootLift',0)
    model.location=turn@shift
    bpy.context.view_layer.update()
    world_aim=(turn@tilt)@aim
    sockets=props.update(arm,kind,aim=world_aim,visible=kind is not None,phase=p)
    # Do not retarget reload's searching hand onto the foregrip.
    if kind=='primary' and definitions[action]['mode'] not in ['reload','switch'] and sockets.get('support') is not None:
        hand_target('左',arm.matrix_world.inverted()@Vector(sockets['support']))
    bpy.context.view_layer.update()
    assert tuple(model.scale)==(1,1,1) and tuple(arm.scale)==(1,1,1)
    assert scene.camera.matrix_world==CAMERA
    return sockets if kind is not None else None

def socket_pixels(sockets):
    if not sockets:return None
    result={}
    for name in ['grip','muzzle','support']:
        v=sockets.get(name)
        if v is None:result[name]=None;continue
        point=world_to_camera_view(scene,scene.camera,Vector(v))
        result[name]={'x':round(point.x*768,4),'y':round((1-point.y)*768,4)}
    return result

def capture_pose():
    return {'bones':{n:arm.pose.bones[n].matrix_basis.copy() for n in controls},
            'blink':blink.value,'propRotation':props.root.rotation_quaternion.copy()}

def apply_stop_pose(start,end,phase,kind):
    # Bone-space interpolation gives a short authored settle, without image crossfade.
    t=smooth(phase)
    for name in controls:
        a=start['bones'][name];b=end['bones'][name]
        p=arm.pose.bones[name]
        p.location=a.to_translation().lerp(b.to_translation(),t)
        p.rotation_mode='QUATERNION'
        p.rotation_quaternion=a.to_quaternion().slerp(b.to_quaternion(),t)
        p.scale=(1,1,1)
    blink.value=mix(start['blink'],end['blink'],t)
    bpy.context.view_layer.update()
    aim=start['propRotation'].slerp(end['propRotation'],t)@Vector((0,-1,0))
    sockets=props.update(arm,kind,aim=aim,visible=kind is not None)
    bpy.context.view_layer.update()
    return sockets if kind else None

def save_action(action):
    clip=manifest['clips'][action]['down_right']
    channels=[(arm,'body'),(keys,'face'),(model,'root'),(props.root,'weapon')]
    saved={}
    for obj,label in channels:
        obj.animation_data_create()
        a=bpy.data.actions.new(f'{action}__{label}');a.use_fake_user=True;saved[label]=a
    samples=clip['count']+1 if clip['loop'] else clip['count']
    for i in range(samples):
        p=i/clip['count'] if clip['loop'] else i/(clip['count']-1)
        apply(action,p)
        frame=1+p*clip['cycleMs']/20
        for obj,label in channels:obj.animation_data_create();obj.animation_data.action=saved[label]
        for name in controls:
            bone=arm.pose.bones[name]
            bone.keyframe_insert('location',frame=frame,group=name)
            bone.keyframe_insert('rotation_quaternion',frame=frame,group=name)
        blink.keyframe_insert('value',frame=frame)
        model.keyframe_insert('location',frame=frame)
        model.keyframe_insert('rotation_quaternion',frame=frame)
        for path in ['location','rotation_quaternion']:
            props.root.keyframe_insert(path,frame=frame)
        props.root['weapon_kind']={None:0,'primary':1,'secondary':2,'melee':3}[clip['weaponKind']]
        props.root.keyframe_insert('["weapon_kind"]',frame=frame)
    for a in saved.values():
        for layer in a.layers:
            for strip in layer.strips:
                for slot in a.slots:
                    bag=strip.channelbag(slot,ensure=False)
                    if bag:
                        for curve in bag.fcurves:
                            for key in curve.keyframe_points:key.interpolation='LINEAR'
                            if clip['loop']:curve.modifiers.new('CYCLES')
    return {k:v.name for k,v in saved.items()}

actions=args.actions.split(',') if args.actions else list(definitions)
directions=args.directions.split(',') if args.directions else list(DIRECTIONS)
if args.mode=='stops':
    stances=args.actions.split(',') if args.actions else ['unarmed','primary','secondary','melee']
    for stance in stances:
        run_action='run_unarmed' if stance=='unarmed' else 'run_armed_'+stance
        idle_action='idle_unarmed' if stance=='unarmed' else 'idle_armed_'+stance
        for direction in directions:
            clip=manifest['locomotionStops'][stance][direction]
            directory=WORK/'frames'/'locomotion_stop'/stance/direction
            directory.mkdir(parents=True,exist_ok=True)
            sockets=[]
            for variant,run_phase in enumerate(clip['startingPhases']):
                apply(run_action,run_phase,direction);start=capture_pose()
                apply(idle_action,0,direction);end=capture_pose()
                for step in range(clip['framesPerVariant']):
                    index=variant*clip['framesPerVariant']+step
                    socket=apply_stop_pose(start,end,step/(clip['framesPerVariant']-1),clip['weaponKind'])
                    sockets.append(socket_pixels(socket))
                    output=directory/f'{index:03d}.png'
                    if not args.resume or not output.exists():
                        scene.render.filepath=str(output)
                        bpy.ops.render.render(write_still=True)
            (directory/'sockets.json').write_text(json.dumps({'indices':list(range(clip['count'])),'frames':sockets}),encoding='utf8')
            print('STOP_CLIP_OK',stance,direction,flush=True)
    print('STOP_RENDER_DONE',flush=True)
elif args.mode=='build':
    library={}
    for action in actions:
        library[action]=save_action(action)
        print('ACTION_SAVED',action,flush=True)
    apply('idle_unarmed',0)
    for kind,objects in props.parts.items():
        index={'primary':1,'secondary':2,'melee':3}[kind]
        for obj in [props.groups[kind],*objects]:
            for property_name in ['hide_render','hide_viewport']:
                driver=obj.driver_add(property_name).driver
                variable=driver.variables.new();variable.name='selected'
                variable.targets[0].id=props.root;variable.targets[0].data_path='["weapon_kind"]'
                driver.expression=f'selected != {index}'
    for obj,label in [(arm,'body'),(keys,'face'),(model,'root'),(props.root,'weapon')]:
        obj.animation_data_create();obj.animation_data.action=bpy.data.actions[library['idle_unarmed'][label]]
    scene['silverwolf_action_library']=json.dumps(library,ensure_ascii=False)
    scene['render_contract']=json.dumps(manifest['camera'])
    # Keep the grip exact between baked keys and while editing the body pose.
    grip_follow=props.root.constraints.new('COPY_LOCATION')
    grip_follow.name='SW Follow Right Wrist'
    grip_follow.target=arm
    grip_follow.subtarget='右手首'
    grip_follow.head_tail=0
    grip_follow.owner_space='WORLD'
    grip_follow.target_space='WORLD'
    grip_follow.use_offset=False
    scene.frame_start=1;scene.frame_end=120
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK/'silverwolf_all_actions.blend'))
elif args.mode in ['review','all']:
    started=time.monotonic()
    for action in actions:
        for direction in (directions if args.mode=='all' else (args.directions.split(',') if args.directions else ['down_right'])):
            clip=manifest['clips'][action][direction]
            folder=WORK/'frames'/action/direction
            folder.mkdir(parents=True,exist_ok=True)
            indices=range(clip['count']) if args.mode=='all' else sorted(set([0,clip['count']//3,2*clip['count']//3,clip['count']-1]))
            sockets=[]
            for index in indices:
                p=index/clip['count'] if clip['loop'] else index/(clip['count']-1)
                socket=apply(action,p,direction)
                sockets.append(socket_pixels(socket))
                output=folder/f'{index:03d}.png'
                if not args.resume or not output.exists():
                    scene.render.filepath=str(output)
                    bpy.ops.render.render(write_still=True)
            (folder/'sockets.json').write_text(json.dumps({'indices':list(indices),'frames':sockets}),encoding='utf-8')
            print('CLIP_OK',action,direction,len(indices),round(time.monotonic()-started,1),flush=True)
    print('LIBRARY_RENDER_DONE',args.mode,flush=True)

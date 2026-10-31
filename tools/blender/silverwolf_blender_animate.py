"""Author idle/run actions on the accepted rig; render with a fixed camera."""
import argparse
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector, Quaternion
from bpy_extras.object_utils import world_to_camera_view

ROOT=Path(__file__).resolve().parents[2]
WORK=ROOT/'references/silverwolf/model3d'
OUT=WORK/'animation_v1'
ASSETS=ROOT/'public/assets/sprites/silverwolf/chibi3d_v1'
args=argparse.ArgumentParser()
args.add_argument('--render',choices=['review','all','none'],default='review')
options=args.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
OUT.mkdir(exist_ok=True)
(OUT/'review').mkdir(exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(WORK/'proportion_comparison_v1/silverwolf_chibi.blend'))
scene=bpy.context.scene
arm=next(o for o in scene.objects if o.type=='ARMATURE')
mesh=next(o for o in scene.objects if o.type=='MESH')
base={p.name:p.matrix_basis.copy() for p in arm.pose.bones}
basis={p.name:p.bone.matrix_local.to_quaternion() for p in arm.pose.bones}
base_rot={p.name:p.rotation_quaternion.copy() for p in arm.pose.bones}
camera_matrix=scene.camera.matrix_world.copy()
camera_scale=scene.camera.data.ortho_scale
scene.render.fps=50
scene.render.fps_base=1
scene.render.image_settings.color_mode='RGBA'
scene.render.film_transparent=True
scene.render.resolution_percentage=100
scene.render.resolution_x=scene.render.resolution_y=768

# Hide the supplied knife for these two unarmed actions.
knife=bpy.data.materials.get('匕首')
if knife:
    knife.node_tree.nodes.clear()
    transparent=knife.node_tree.nodes.new('ShaderNodeBsdfTransparent')
    output=knife.node_tree.nodes.new('ShaderNodeOutputMaterial')
    knife.node_tree.links.new(transparent.outputs[0],output.inputs['Surface'])

for pb in arm.pose.bones:
    pb.ik_stretch=0
    for constraint in pb.constraints:
        if constraint.type=='IK':
            constraint.use_stretch=False

keys=mesh.data.shape_keys
blink=keys.key_blocks.get('まばたき')
assert blink is not None,'Blink morph missing'
controls={'センター','上半身','上半身2','頭','左腕','右腕','左ひじ','右ひじ','左足ＩＫ','右足ＩＫ'}
secondary=[name for name in ['HairRA1_JNT','HairRB1_JNT','HairRC1_JNT'] if name in arm.pose.bones]
controls.update(secondary)
fingers=[name for name in arm.pose.bones.keys() if name[:1] in ['左','右'] and
         any(part in name for part in ['中指','人指','薬指','小指']) and name[-1:] in '１２３']
controls.update(fingers)
arm.animation_data_create()
keys.animation_data_create()

def rotate(name,axis,degrees):
    pb=arm.pose.bones[name]
    pb.rotation_mode='QUATERNION'
    pb.rotation_quaternion=basis[name].inverted()@Quaternion(Vector(axis),math.radians(degrees))@basis[name]@base_rot[name]

def translate(name,delta):
    pb=arm.pose.bones[name]
    pb.location=pb.bone.matrix_local.to_3x3().inverted()@Vector(delta)

def bend_in_world(name,degrees):
    # The elbow's twist-bone parent is already posed; rotate its evaluated basis.
    pb=arm.pose.bones[name]
    matrix=pb.matrix.copy()
    bent=Quaternion(Vector((1,0,0)),math.radians(degrees)).to_matrix().to_4x4()@matrix
    bent.translation=matrix.translation
    pb.matrix=bent

def foot_target(name,target):
    translate(name,Vector(target)-arm.data.bones[name].head_local)

def curl_fingers(strength):
    for name in fingers:
        pb=arm.pose.bones[name]
        direction=(pb.bone.tail_local-pb.bone.head_local).normalized()
        axis=direction.cross(Vector((0,1,0))).normalized()
        local_axis=basis[name].inverted()@axis
        angle={'１':35,'２':55,'３':30}[name[-1]]*strength
        pb.rotation_mode='QUATERNION'
        pb.rotation_quaternion=Quaternion(local_axis,math.radians(angle))@base_rot[name]

project0=world_to_camera_view(scene,scene.camera,Vector((0,0,0)))
project1=world_to_camera_view(scene,scene.camera,Vector((0,-1,0)))
screen_per_world=((project1.x-project0.x)**2+(project1.y-project0.y)**2)**.5*768*.32
world_speed=315/screen_per_world
cycle_seconds=.48
duty=.36
half_step=world_speed*cycle_seconds*duty/2
foot_rest={side:arm.data.bones[side+'足ＩＫ'].head_local.copy() for side in ['左','右']}
hip_rest={side:arm.data.bones[side+'足'].head_local.copy() for side in ['左','右']}

def foot_pose(side,u):
    u%=1
    rest=foot_rest[side]
    if u<duty:
        y=-half_step+world_speed*cycle_seconds*u
        z=0
    else:
        t=(u-duty)/(1-duty)
        # Continuous position and gentle reversal after toe-off / before contact.
        m=world_speed*cycle_seconds*(1-duty)*.25
        y=(2*t**3-3*t**2+1)*half_step+(t**3-2*t*t+t)*m+(-2*t**3+3*t*t)*(-half_step)+(t**3-t*t)*m
        z=.19*math.sin(math.pi*t)**2
    return Vector((rest.x,hip_rest[side].y+y,rest.z+z)),u<duty

def reset():
    for name in controls:
        arm.pose.bones[name].matrix_basis=base[name].copy()
    for key in keys.key_blocks:
        key.value=0

def apply_pose(kind,phase):
    reset()
    p=phase%1
    theta=2*math.pi*p
    targets={}
    if kind=='idle':
        curl_fingers(.18)
        breath=math.sin(theta)
        translate('センター',(0,0,-.008+.0035*breath))
        rotate('上半身2',(1,0,0),.65*breath)
        rotate('頭',(0,0,1),.8*math.sin(theta+.3))
        rotate('左腕',(1,0,0),1.0*breath)
        rotate('右腕',(1,0,0),-.8*breath)
        for side in ['左','右']:
            foot_target(side+'足ＩＫ',foot_rest[side])
            targets[side]={'target':list(foot_rest[side]),'contact':True}
        # One short blink per 2.4-second loop.
        distance=abs(p-.70)
        blink.value=max(0,1-distance/.042)**1.4
    else:
        curl_fingers(.85)
        translate('センター',(0,0,-.095-.012*math.sin(2*theta)))
        rotate('上半身',(1,0,0),8)
        rotate('上半身2',(0,0,1),3*math.cos(theta))
        rotate('頭',(1,0,0),-5)
        rotate('左腕',(1,0,0),27*math.cos(theta))
        rotate('右腕',(1,0,0),-27*math.cos(theta))
        bpy.context.view_layer.update()
        bend_in_world('左ひじ',-67+6*math.cos(theta))
        bend_in_world('右ひじ',-67-6*math.cos(theta))
        for index,name in enumerate(secondary):
            rotate(name,(1,0,0),2.2*math.sin(2*theta-.55-index*.18))
        for side,offset in [('左',0),('右',.5)]:
            target,contact=foot_pose(side,p+offset)
            foot_target(side+'足ＩＫ',target)
            targets[side]={'target':list(target),'contact':contact}
    bpy.context.view_layer.update()
    return targets

def fcurves(action):
    for layer in action.layers:
        for strip in layer.strips:
            for slot in action.slots:
                bag=strip.channelbag(slot,ensure=False)
                if bag:
                    yield from bag.fcurves

animations={}
for kind,count,seconds in [('idle',32,2.4),('run',24,.48)]:
    action=bpy.data.actions.new(f'{kind}_unarmed_down_right')
    action.use_fake_user=True
    shape_action=bpy.data.actions.new(f'{kind}_facial')
    shape_action.use_fake_user=True
    arm.animation_data.action=action
    keys.animation_data.action=shape_action
    duration_frames=seconds*50
    evidence=[]
    for index in range(count+1):
        phase=index/count
        frame=1+phase*duration_frames
        targets=apply_pose(kind,phase)
        for name in controls:
            pb=arm.pose.bones[name]
            pb.keyframe_insert('location',frame=frame,group=name)
            pb.keyframe_insert('rotation_quaternion',frame=frame,group=name)
        blink.keyframe_insert('value',frame=frame,group='Blink')
        feet={}
        for side,data in targets.items():
            actual=arm.pose.bones[side+'足首D'].head.copy()
            target=Vector(data['target'])
            feet[side]={**data,'actual':list(actual),'target_error':(actual-target).length}
        evidence.append({'index':index,'phase':phase,'feet':feet})
    for current in [action,shape_action]:
        for curve in fcurves(current):
            for key in curve.keyframe_points:
                key.interpolation='LINEAR'
            curve.modifiers.new('CYCLES')
    animations[kind]={'action':action,'shape_action':shape_action,'count':count,'seconds':seconds,
                      'duration_frames':duration_frames,'evidence':evidence}

def select_action(kind):
    item=animations[kind]
    arm.animation_data.action=item['action']
    keys.animation_data.action=item['shape_action']
    scene.frame_start=1
    scene.frame_end=round(item['duration_frames'])
    return item

select_action('idle')
scene.frame_set(1)
assert scene.camera.matrix_world==camera_matrix and scene.camera.data.ortho_scale==camera_scale
assert tuple(arm.scale)==(1,1,1) and tuple(mesh.scale)==(1,1,1)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'silverwolf_idle_run.blend'))
report={'camera_ortho_scale':camera_scale,'canvas':[768,768],'origin':[.5,690/768],
        'game_scale':.32,'game_speed':315,'run_world_speed':world_speed,'contact_duty':duty,
        'run_half_step':half_step,'global_scale_changed':False,
        'animations':{kind:{k:v for k,v in data.items() if k not in {'action','shape_action'}} for kind,data in animations.items()}}
(OUT/'motion_report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')

for kind in ['idle','run']:
    item=select_action(kind)
    if options.render=='none': continue
    indices=range(item['count']) if options.render=='all' else ([0,22] if kind=='idle' else [0,4,8,12,16,20])
    directory=ASSETS/kind if options.render=='all' else OUT/'review'
    directory.mkdir(parents=True,exist_ok=True)
    for index in indices:
        frame=1+index/item['count']*item['duration_frames']
        scene.frame_set(math.floor(frame),subframe=frame%1)
        filename=f'down_right_{index:03d}.png' if options.render=='all' else f'{kind}_{index:03d}.png'
        scene.render.filepath=str(directory/filename)
        bpy.ops.render.render(write_still=True)
        print(f'FRAME_OK {kind} {index}/{item["count"]}',flush=True)
print('ANIMATION_BUILD_OK',options.render,flush=True)

"""Export an isolated skinned GLB and baked local locomotion. Public game is untouched."""
import bpy,sys,json,math,time,hashlib
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'references/silverwolf/model3d/realtime_v1'
OUT.mkdir(exist_ok=True)
sys.argv=[__file__,'--','--mode','probe','--frame-size','768','--output',str(OUT.relative_to(ROOT))]
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

import silverwolf_3d_library as rig

start=time.monotonic()
weights=[]
for v in rig.mesh.data.vertices:
    a=sorted([g.weight for g in v.groups if rig.mesh.vertex_groups[g.group].name in rig.arm.data.bones and g.weight>1e-8],reverse=True)
    if sum(a)>0:weights.append(sum(a[4:])/sum(a))
report={'maxDiscardedWeightFraction':max(weights),'verticesOverFour':sum(w>1e-8 for w in weights),
        'source': 'proportion_comparison_v1/silverwolf_chibi.blend', 'fps':24,'clips':[]}
print('WEIGHT_AUDIT',report,flush=True)
assert report['maxDiscardedWeightFraction']<1e-5, 'Nontrivial weight reduction requires separate deformation audit'

# Author local movement independent of the final mouse yaw; direction0 faces -Y.
motion=None
def gesture(action,p):
    if motion is None:return None
    lx,ly=motion;feet={}
    for side,offset,sign in [('左',0,1),('右',.5,-1)]:
        u=(p+offset)%1;duty=.28;half=.27;target=rig.foot_rest[side].copy()
        if u<duty:travel=-half+2*half*u/duty
        else:
            t=(u-duty)/(1-duty);tan=2*half*(1-duty)/duty
            travel=(2*t**3-3*t*t+1)*half+(t**3-2*t*t+t)*tan+(-2*t**3+3*t*t)*(-half)+(t**3-t*t)*tan
            target.z+=(.15+.04*max(0,-ly))*math.sin(math.pi*t)**2
        stagger=.07*abs(lx)*sign
        target.x+=-lx*travel-ly*stagger
        target.y=rig.hip_rest[side].y-ly*travel+lx*stagger
        feet[side]=target
    return {'feet':feet}
rig.gesture=gesture
oldpose=rig.arm_pose
def pose(action,p):
    q,kind,aim=oldpose(action,p)
    # Keep an aimed upper body for a controlled baseline; movement affects legs.
    q['hands']={'右':(-.13,-.19,.87),'左':(.07,-.32,.84)}
    q['head']=(-2,0,3);q['torso']=(6,0,-4);q['chest']=(0,0,0)
    return q,kind,Vector((0,-1,0))
rig.arm_pose=pose
samples=[]
for clipidx in range(9):
    motion=None if clipidx==0 else (math.sin((clipidx-1)*math.pi/4),-math.cos((clipidx-1)*math.pi/4))
    name='idle' if clipidx==0 else f'run_{clipidx-1}'
    report['clips'].append({'name':name,'start':clipidx*25/24,'duration':1.0,'localMove':motion})
    for i in range(25):
        rig.apply('aim_hold_primary' if clipidx==0 else 'run_armed_primary',i/24,'down_right')
        samples.append({'bones':{b.name:b.matrix.copy() for b in rig.arm.pose.bones},'weapon':rig.props.root.matrix_world.copy()})
    print('CAPTURED',name,flush=True)

# Material conversion is explicit. Retain base-color images; rebuild toon shading in browser.
for mat in rig.mesh.data.materials:
    oldtex=next((n.image for n in mat.node_tree.nodes if n.type=='TEX_IMAGE' and n.image),None)
    hidden=mat.name=='匕首'
    mat.node_tree.nodes.clear();nodes=mat.node_tree.nodes;links=mat.node_tree.links
    out=nodes.new('ShaderNodeOutputMaterial');bsdf=nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value=.8;links.new(bsdf.outputs['BSDF'],out.inputs['Surface'])
    if oldtex:
        tex=nodes.new('ShaderNodeTexImage');tex.image=oldtex
        links.new(tex.outputs['Color'],bsdf.inputs['Base Color']);links.new(tex.outputs['Alpha'],bsdf.inputs['Alpha'])
    if hidden:bsdf.inputs['Alpha'].default_value=0
    mat.surface_render_method='DITHERED'

# Convert evaluated constraint poses to direct local keys before exporting.
rig.arm.animation_data_clear();rig.model.animation_data_clear();rig.keys.animation_data_clear();rig.props.root.animation_data_clear()
for b in rig.arm.pose.bones:
    for c in list(b.constraints):b.constraints.remove(c)
    b.rotation_mode='QUATERNION'
rig.model.rotation_quaternion=(1,0,0,0);rig.model.location=(0,0,0)
for i,s in enumerate(samples):
    for b in rig.arm.pose.bones:
        kw={} if not b.parent else {'parent_matrix':s['bones'][b.parent.name],'parent_matrix_local':b.parent.bone.matrix_local}
        basis=b.bone.convert_local_to_pose(s['bones'][b.name],b.bone.matrix_local,invert=True,**kw)
        b.matrix_basis=basis
        for prop in ['location','rotation_quaternion','scale']:b.keyframe_insert(prop,frame=i,group=b.name)
    rig.props.root.matrix_world=s['weapon']
    for prop in ['location','rotation_quaternion','scale']:rig.props.root.keyframe_insert(prop,frame=i)
    if i%25==0:print('BAKED',i,flush=True)
for obj in [rig.arm,rig.props.root]:
    a=obj.animation_data.action
    for layer in a.layers:
        for strip in layer.strips:
            for slot in a.slots:
                bag=strip.channelbag(slot,ensure=False)
                if bag:
                    for curve in bag.fcurves:
                        for key in curve.keyframe_points:key.interpolation='LINEAR'
rig.scene.render.fps=24;rig.scene.frame_start=0;rig.scene.frame_end=len(samples)-1
rig.scene.frame_set(0);bpy.context.view_layer.update()
report['bakeError']=max((b.matrix.translation-samples[0]['bones'][b.name].translation).length for b in rig.arm.pose.bones)
assert report['bakeError']<1e-4,report['bakeError']
# Actual muzzle reference nodes travel with the exported gun.
for name,point in [('Muzzle',(0,-.307,.064)),('BarrelBase',(0,-.198,.064))]:
    obj=bpy.data.objects.new(name,None);rig.scene.collection.objects.link(obj);obj.parent=rig.props.root;obj.location=point
bpy.ops.object.select_all(action='DESELECT')
selected=[rig.model,rig.arm,rig.mesh,rig.props.root,rig.props.groups['primary'],*rig.props.parts['primary'],bpy.data.objects['Muzzle'],bpy.data.objects['BarrelBase']]
for obj in selected:obj.hide_set(False);obj.select_set(True)
bpy.context.view_layer.objects.active=rig.arm
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'silverwolf_realtime.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'silverwolf.glb'),export_format='GLB',use_selection=True,
    export_animations=True,export_animation_mode='SCENE',export_frame_range=True,export_force_sampling=True,
    export_morph=False,export_skins=True,export_def_bones=False,export_influence_nb=4,
    export_cameras=False,export_lights=False,export_yup=True,export_optimize_animation_size=True)
report['bytes']=(OUT/'silverwolf.glb').stat().st_size;report['seconds']=time.monotonic()-start
report['notes']=['Prototype keeps full skeleton; morph targets omitted, source preserved.', 'Explicit material conversion; browser toon material is not Blender ShaderToRGB parity.']
(OUT/'export_report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print('EXPORT_DONE',report['bytes'],report['seconds'],flush=True)

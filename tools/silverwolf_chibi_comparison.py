"""Make a reversible rigged chibi variant and render a fixed-camera comparison."""
import json
import math
from pathlib import Path

import bpy
from mathutils import Vector, Quaternion
from bpy_extras.object_utils import world_to_camera_view

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / 'references/silverwolf/model3d'
OUT = WORK / 'proportion_comparison_v1'
OUT.mkdir(exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(WORK/'preview_v1/silverwolf_preview.blend'))
scene=bpy.context.scene
arm=next(o for o in scene.objects if o.type=='ARMATURE')
mesh=next(o for o in scene.objects if o.type=='MESH')
head=arm.data.bones['頭']
head_names={head.name,*(b.name for b in head.children_recursive)}
head_group_ids={g.index for g in mesh.vertex_groups if g.name in head_names}
pivot=head.head_local.copy()
body_scale=Vector((0.8,0.8,0.6))
head_scale=1.4
head_lift=0.015
new_pivot=Vector((pivot.x*body_scale.x,pivot.y*body_scale.y,pivot.z*body_scale.z+head_lift))
old_coords=[v.co.copy() for v in mesh.data.vertices]
weights=[sum(g.weight for g in v.groups if g.group in head_group_ids) for v in mesh.data.vertices]
weights=[max(0.0,min(1.0,w)) for w in weights]
old_bones={b.name:(b.head_local.copy(),b.tail_local.copy()) for b in arm.data.bones}
old_poses={pb.name:pb.matrix_basis.copy() for pb in arm.pose.bones}

def body_point(p):
    return Vector((p.x*body_scale.x,p.y*body_scale.y,p.z*body_scale.z))

def head_point(p):
    return new_pivot+(p-pivot)*head_scale

def deform(p,w):
    return body_point(p).lerp(head_point(p),w)

# Choose one constant size normalization for this model, never one per frame.
old_min=min(v.z for v in old_coords)
old_max=max(v.z for v in old_coords)
candidate=[deform(v,w) for v,w in zip(old_coords,weights)]
new_min=min(v.z for v in candidate)
new_max=max(v.z for v in candidate)
normalization=(old_max-old_min)/(new_max-new_min)
def normalize(p):
    return Vector((p.x*normalization,p.y*normalization,(p.z-new_min)*normalization+old_min))

# Apply the same spatial mapping to every morph, including Basis.
if mesh.data.shape_keys:
    for key in mesh.data.shape_keys.key_blocks:
        for vertex,w in zip(key.data,weights):
            vertex.co=normalize(deform(vertex.co.copy(),w))
    # Blender keeps the edit mesh separate from the Basis key coordinates.
    for vertex,basis_vertex in zip(mesh.data.vertices,mesh.data.shape_keys.key_blocks[0].data):
        vertex.co=basis_vertex.co.copy()
else:
    for vertex,w in zip(mesh.data.vertices,weights):
        vertex.co=normalize(deform(vertex.co.copy(),w))

for pb in arm.pose.bones:
    pb.matrix_basis.identity()
arm.hide_set(False)
bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True)
bpy.context.view_layer.objects.active=arm
bpy.ops.object.mode_set(mode='EDIT')
for bone in arm.data.edit_bones:
    bone.use_connect=False
for bone in arm.data.edit_bones:
    old_head,old_tail=old_bones[bone.name]
    mapping=head_point if bone.name in head_names else body_point
    bone.head=normalize(mapping(old_head))
    bone.tail=normalize(mapping(old_tail))
    if bone.name=='首':
        bone.tail=normalize(new_pivot)
bpy.ops.object.mode_set(mode='OBJECT')

# Restore the same world-space upper-arm direction after the rest shape change.
for name,angle in [('左腕',30),('右腕',-30)]:
    pb=arm.pose.bones[name]
    old_head,old_tail=old_bones[name]
    target=Quaternion(Vector((0,1,0)),math.radians(angle))@(old_tail-old_head).normalized()
    current=(pb.bone.tail_local-pb.bone.head_local).normalized()
    rotation=current.rotation_difference(target)
    basis=pb.bone.matrix_local.to_quaternion()
    pb.rotation_mode='QUATERNION'
    pb.rotation_quaternion=basis.inverted()@rotation@basis
for name in ['左ひじ','右ひじ']:
    pb=arm.pose.bones[name]
    basis=pb.bone.matrix_local.to_quaternion()
    pb.rotation_mode='QUATERNION'
    pb.rotation_quaternion=basis.inverted()@Quaternion(Vector((1,0,0)),math.radians(-8))@basis
arm.hide_set(True)
arm.select_set(False)
bpy.context.view_layer.update()

def material_vertices(name):
    ids={i for p in mesh.data.polygons if mesh.data.materials[p.material_index].name==name for i in p.vertices}
    return [mesh.data.vertices[i].co for i in ids]

face=material_vertices('脸')
hair=material_vertices('头发')
chin=min(v.z for v in face)
crown=max(v.z for v in hair)
head_height=crown-chin
head_ratio=(crown-old_min)/head_height
root=world_to_camera_view(scene,scene.camera,Vector((0,0,0)))
depsgraph=bpy.context.evaluated_depsgraph_get()
evaluated=mesh.evaluated_get(depsgraph).to_mesh()
assert len(evaluated.vertices)==len(old_coords),'Unexpected vertex count after deformation'
assert all(math.isfinite(c) for v in evaluated.vertices for c in v.co),'Non-finite mesh coordinates'
visible_bounds=[[min(v.co[j] for v in evaluated.vertices),max(v.co[j] for v in evaluated.vertices)] for j in range(3)]
mesh.evaluated_get(depsgraph).to_mesh_clear()
report={'blender':bpy.app.version_string,'variant':'chibi','anatomical_head_ratio':head_ratio,
        'ratio_definition':'feet to hair crown / chin to hair crown; pointed hair accessory excluded',
        'body_rest_scale':list(body_scale),'head_uniform_scale':head_scale,'head_lift':head_lift,
        'constant_model_normalization':normalization,'bones':len(arm.data.bones),'vertices':len(mesh.data.vertices),
        'shape_keys':len(mesh.data.shape_keys.key_blocks) if mesh.data.shape_keys else 0,
        'head_bones':len(head_names),'root_pixel':[root.x*768,(1-root.y)*768],
        'camera_matrix':[list(row) for row in scene.camera.matrix_world],
        'ortho_scale':scene.camera.data.ortho_scale,'evaluated_bounds':visible_bounds,
        'validation':'static silhouette and data integrity only; animation deformation not yet validated'}
(OUT/'chibi_settings.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
mesh['proportion_variant']='chibi_approximately_3_heads'
mesh['anatomical_head_ratio']=head_ratio
scene.render.filepath=str(OUT/'chibi_down_right.png')
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'silverwolf_chibi.blend'))
bpy.ops.render.render(write_still=True)
print('CHIBI_PREVIEW_OK',json.dumps({'head_ratio':head_ratio,'bones':len(arm.data.bones),'path':scene.render.filepath}))

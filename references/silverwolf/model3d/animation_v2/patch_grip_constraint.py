"""Patch the saved editable library only; no frame renders are changed."""
import bpy
from pathlib import Path

work=Path(__file__).resolve().parent
source=work/'silverwolf_all_actions.blend'
bpy.ops.wm.open_mainfile(filepath=str(source))
arm=next(obj for obj in bpy.context.scene.objects if obj.type=='ARMATURE')
weapon=bpy.data.objects['SW_Props_Grip']
constraint=weapon.constraints.get('SW Follow Right Wrist')
if constraint is None:
    constraint=weapon.constraints.new('COPY_LOCATION')
    constraint.name='SW Follow Right Wrist'
constraint.target=arm
constraint.subtarget='右手首'
constraint.head_tail=0
constraint.owner_space='WORLD'
constraint.target_space='WORLD'
constraint.use_offset=False
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(source))
print('GRIP_CONSTRAINT_PATCHED')

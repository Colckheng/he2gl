"""Read-only bone/prop-space diagnostics for the saved posture candidate."""
import bpy, json
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(root/'references/silverwolf/model3d/character_polish_v2/silverwolf_rifle_posture_candidate.blend'))
arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
gun=bpy.data.objects['SW_Props_Grip']
inv=gun.matrix_world.inverted()
data={}
for name in ['左腕','右腕','左ひじ','右ひじ','左手首','右手首']+[n for n in arm.pose.bones.keys() if n.startswith(('左','右')) and any(k in n for k in ['親指','人指','中指'])]:
    bone=arm.pose.bones[name]
    data[name]={'head':list(inv@arm.matrix_world@bone.head),'tail':list(inv@arm.matrix_world@bone.tail)}
print('GRIP_DIAGNOSTIC',json.dumps(data,ensure_ascii=False),flush=True)

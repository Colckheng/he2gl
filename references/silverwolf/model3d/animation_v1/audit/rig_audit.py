import bpy,json,sys
from mathutils import Vector
source=r'D:\github\he2gl\references\silverwolf\model3d\proportion_comparison_v1\silverwolf_chibi.blend'
bpy.ops.wm.open_mainfile(filepath=source)
out={"objects":[],"armatures":[],"shapes":{},"materials":[]}
for o in bpy.data.objects:
 out['objects'].append({'name':o.name,'type':o.type,'parent':o.parent.name if o.parent else None,'parent_bone':o.parent_bone})
 if o.type=='ARMATURE':
  bones=[]
  for b in o.pose.bones:
   bones.append({'name':b.name,'parent':b.parent.name if b.parent else None,'head':list(b.head),'tail':list(b.tail),'local_head':list(b.bone.head_local),'local_tail':list(b.bone.tail_local),'rotation_mode':b.rotation_mode,'location':list(b.location),'constraints':[{'name':c.name,'type':c.type,'mute':c.mute,'influence':c.influence,'target':getattr(getattr(c,'target',None),'name',None),'subtarget':getattr(c,'subtarget',None),'chain_count':getattr(c,'chain_count',None),'owner_space':getattr(c,'owner_space',None),'target_space':getattr(c,'target_space',None),'use_location':getattr(c,'use_location',None),'use_rotation':getattr(c,'use_rotation',None),'use_tail':getattr(c,'use_tail',None)} for c in b.constraints]})
  out['armatures'].append({'name':o.name,'matrix':list(map(list,o.matrix_world)),'bones':bones})
 if o.type=='MESH':
  if o.data.shape_keys: out['shapes'][o.name]=[s.name for s in o.data.shape_keys.key_blocks]
  weights={}
  for v in o.data.vertices:
   for g in v.groups:
    name=o.vertex_groups[g.group].name
    weights[name]=weights.get(name,0)+g.weight
  out.setdefault('weights',{})[o.name]=weights
for m in bpy.data.materials:
 out['materials'].append({'name':m.name,'diffuse':list(m.diffuse_color)})
with open(r'D:\github\he2gl\references\silverwolf\model3d\animation_v1\audit\rig_audit.json','w',encoding='utf8') as f:json.dump(out,f,ensure_ascii=False,indent=2)
print('AUDIT COMPLETE')

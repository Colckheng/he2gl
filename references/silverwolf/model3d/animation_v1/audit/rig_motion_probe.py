import bpy,json
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r'D:\github\he2gl\references\silverwolf\model3d\proportion_comparison_v1\silverwolf_chibi.blend')
arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); mesh=next(o for o in bpy.data.objects if o.type=='MESH')
names=['センター','右足','右ひざ','右足首','右足D','右ひざD','右足首D','右足ＩＫ','右つま先ＩＫ']
def snapshot():
 bpy.context.view_layer.update()
 return {n:{'head':[round(v,5) for v in arm.pose.bones[n].head],'tail':[round(v,5) for v in arm.pose.bones[n].tail],'matrix':list(map(list,arm.pose.bones[n].matrix))} for n in names}
out={'base':snapshot(),'arm_world':list(map(list,arm.matrix_world))}
ik=arm.pose.bones['右足ＩＫ']
out['ik_rest_rotation']=list(map(list,ik.bone.matrix_local.to_3x3()))
ik.location=(0,-.15,.10)
out['ik_moved']=snapshot()
out['chain_deltas']={n:round((Vector(out['base'][n]['head'])-Vector(out['ik_moved'][n]['head'])).length,6) for n in names}
out['leg_agreement']={n:round((arm.pose.bones['右'+n].head-arm.pose.bones['右'+n+'D'].head).length,6) for n in ['足','ひざ','足首']}
out['ankle_error']=(arm.pose.bones['右足首'].head-ik.head).length
out['limit_details']={}
for n in ['右ひざ','左ひざ']:
 b=arm.pose.bones[n]
 out['limit_details'][n]={'ik_stretch':b.ik_stretch,'lock_ik':[b.lock_ik_x,b.lock_ik_y,b.lock_ik_z],'use_ik_limit':[b.use_ik_limit_x,b.use_ik_limit_y,b.use_ik_limit_z],'ik_minmax_x':[b.ik_min_x,b.ik_max_x]}
 for c in b.constraints:
  if c.type=='LIMIT_ROTATION':out['limit_details'][n]['override']={p:getattr(c,p) for p in ['min_x','max_x','min_y','max_y','min_z','max_z','use_limit_x','use_limit_y','use_limit_z']}
weights={};ids=set()
for p in mesh.data.polygons:
 if mesh.material_slots[p.material_index].material.name=='匕首':ids.update(p.vertices)
for i in ids:
 for g in mesh.data.vertices[i].groups:
  n=mesh.vertex_groups[g.group].name; weights[n]=weights.get(n,0)+g.weight
out['dagger']={'vertex_count':len(ids),'weights':weights,'bones':[{'name':b.name,'parent':b.parent.name if b.parent else None} for b in arm.pose.bones if '匕' in b.name or '刀' in b.name]}
out['weighted_leg']={}
for n in ['右足','右足D','右ひざ','右ひざD','右足首','右足首D']:
 vg=mesh.vertex_groups.get(n);out['weighted_leg'][n]=sum(g.weight for v in mesh.data.vertices for g in v.groups if vg and g.group==vg.index)
with open(r'D:\github\he2gl\references\silverwolf\model3d\animation_v1\audit\rig_motion_probe.json','w',encoding='utf8') as f:json.dump(out,f,ensure_ascii=False,indent=2)
for k in ['arm_world','chain_deltas','leg_agreement','ankle_error','ik_rest_rotation','limit_details','dagger','weighted_leg']:print(k,json.dumps(out[k],ensure_ascii=False))

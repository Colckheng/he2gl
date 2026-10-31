"""Read-only audit of source geometry, textures and render settings."""
import bpy,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'references/silverwolf/review/character_render_audit_20261015'
OUT.mkdir(exist_ok=True)
source=ROOT/'references/silverwolf/model3d/character_aim_study_v1/silverwolf_idle_aim.blend'
bpy.ops.wm.open_mainfile(filepath=str(source))
scene=bpy.context.scene
meshes=[o for o in scene.objects if o.type=='MESH' and any(m.type=='ARMATURE' for m in o.modifiers)]
arm=next(o for o in scene.objects if o.type=='ARMATURE')
report={'source':str(source.relative_to(ROOT)),'blender':bpy.app.version_string,
 'meshes':[{'name':o.name,'vertices':len(o.data.vertices),'polygons':len(o.data.polygons),
            'triangles':sum(len(p.vertices)-2 for p in o.data.polygons),'shapeKeys':len(o.data.shape_keys.key_blocks) if o.data.shape_keys else 0,
            'materials':len(o.data.materials),'maxWeights':max(len(v.groups) for v in o.data.vertices)} for o in meshes],
 'bones':len(arm.data.bones),'deformBones':sum(b.use_deform for b in arm.data.bones),
 'view':{'transform':scene.view_settings.view_transform,'look':scene.view_settings.look,'exposure':scene.view_settings.exposure,'gamma':scene.view_settings.gamma},
 'render':{'engine':scene.render.engine,'resolution':[scene.render.resolution_x,scene.render.resolution_y],
           'motionBlur':getattr(scene.render,'use_motion_blur',None),'eeveeMotionBlur':getattr(getattr(scene,'eevee',None),'use_motion_blur',None)},
 'materials':[]}
for obj in meshes:
 for mat in obj.data.materials:
    nodes=mat.node_tree.nodes if mat.use_nodes else []
    report['materials'].append({'name':mat.name,'nodes':[n.bl_idname for n in nodes],
      'textures':[{'name':n.image.name,'size':list(n.image.size),'colorSpace':n.image.colorspace_settings.name,
                  'interpolation':n.interpolation,'packed':bool(n.image.packed_file)} for n in nodes if n.type=='TEX_IMAGE' and n.image],
      'ramps':[[{'position':e.position,'color':list(e.color)} for e in n.color_ramp.elements] for n in nodes if n.type=='VALTORGB']})
(OUT/'source.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({k:v for k,v in report.items() if k!='materials'},ensure_ascii=False))

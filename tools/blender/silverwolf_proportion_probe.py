import bpy, json
from pathlib import Path
work=Path(__file__).resolve().parents[2]/'references/silverwolf/model3d'
bpy.ops.wm.open_mainfile(filepath=str(work/'preview_v1/silverwolf_preview.blend'))
mesh=next(o for o in bpy.context.scene.objects if o.type=='MESH')
arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
report={}
for mat in ['脸','头发','皮肤','腿皮肤','鞋子','绒毛','外套','头饰']:
    ids={v for p in mesh.data.polygons if mesh.data.materials[p.material_index].name==mat for v in p.vertices}
    coords=[mesh.data.vertices[i].co for i in ids]
    if coords: report[mat]={'min':[min(v[j] for v in coords) for j in range(3)],'max':[max(v[j] for v in coords) for j in range(3)],'vertices':len(coords)}
head=arm.data.bones['頭']
report['head_descendants']=[b.name for b in head.children_recursive]
(work/'proportion_probe.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in report.items() if k!='head_descendants'},ensure_ascii=True))

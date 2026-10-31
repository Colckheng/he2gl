"""Render one unchanged pose at native resolutions to diagnose preview detail."""
import sys, json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
sys.argv=[__file__,'--','--mode','probe']
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

import silverwolf_3d_library as rig
import bpy
out=ROOT/'references/silverwolf/model3d/locomotion_polish_v1/clarity'
out.mkdir(parents=True,exist_ok=True)
rig.apply('idle_unarmed',0,'down_right')
scene=rig.scene
report={'cameraDOF':scene.camera.data.dof.use_dof,
        'filterSize':scene.render.filter_size,
        'textures':[{'name':i.name,'size':list(i.size),'packed':bool(i.packed_file)} for i in bpy.data.images if i.size[0]],
        'samples':getattr(scene.eevee,'taa_render_samples',None) if hasattr(scene,'eevee') else None}
for size in (384,768):
    scene.render.resolution_x=scene.render.resolution_y=size
    scene.render.filepath=str(out/f'native_{size}.png')
    bpy.ops.render.render(write_still=True)
(out/'source_report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print('CLARITY_PROBE_DONE',report)

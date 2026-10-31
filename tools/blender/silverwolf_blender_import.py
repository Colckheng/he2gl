"""Import the user's PMX into an isolated Blender scene; no preference changes."""
import json
import sys
import zipfile
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / 'references' / 'silverwolf' / 'model3d'
VENDOR = WORK / 'vendor'
DEPS = VENDOR / 'python_deps'
DEPS.mkdir(exist_ok=True)
for wheel in (VENDOR / 'mmd_tools' / 'wheels').glob('*.whl'):
    with zipfile.ZipFile(wheel) as archive:
        for entry in archive.infolist():
            target = (DEPS / entry.filename).resolve()
            if not target.is_relative_to(DEPS.resolve()):
                raise ValueError('Unexpected wheel path')
        archive.extractall(DEPS)
sys.path[:0] = [str(VENDOR), str(DEPS)]
import mmd_tools
mmd_tools.register()
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
model = next((WORK / 'source').rglob('银狼.pmx'))
result = bpy.ops.mmd_tools.import_model(
    filepath=str(model), scale=0.08,
    types={'MESH', 'ARMATURE', 'MORPHS', 'DISPLAY'},
    rename_bones=False, clean_model=True, remove_doubles=False,
    log_level='WARNING', save_log=False,
)
if 'FINISHED' not in result:
    raise RuntimeError(f'Import failed: {result}')
report = {'blender_version': bpy.app.version_string, 'mmd_tools_version': mmd_tools.MMD_TOOLS_VERSION,
          'source': str(model), 'objects': [], 'images': [], 'materials': [], 'bones': []}
for obj in bpy.context.scene.objects:
    if obj.type in {'MESH', 'ARMATURE'}:
        report['objects'].append({'name': obj.name, 'type': obj.type, 'location': list(obj.location),
                                  'dimensions': list(obj.dimensions),
                                  'vertices': len(obj.data.vertices) if obj.type == 'MESH' else None})
    if obj.type == 'ARMATURE':
        for bone in obj.data.bones:
            report['bones'].append({'name': bone.name, 'parent': bone.parent.name if bone.parent else None,
                                    'head': list(bone.head_local), 'tail': list(bone.tail_local)})
for img in bpy.data.images:
    if img.source == 'FILE':
        if not Path(bpy.path.abspath(img.filepath)).is_file():
            shared = VENDOR / 'mmd_tools' / 'externals' / 'MikuMikuDance' / Path(img.filepath).name
            if shared.is_file():
                img.filepath = str(shared)
                img.reload()
        report['images'].append({'name': img.name, 'filepath': img.filepath,
                                 'exists': Path(bpy.path.abspath(img.filepath)).is_file(), 'size': list(img.size)})
for mat in bpy.data.materials:
    report['materials'].append({'name': mat.name, 'diffuse': list(mat.diffuse_color),
                               'nodes': [{'name': n.name, 'type': n.type,
                                          'image': n.image.name if n.type == 'TEX_IMAGE' and n.image else None}
                                         for n in mat.node_tree.nodes] if mat.node_tree else []})
missing = [img for img in report['images'] if not img['exists']]
(WORK / 'import_report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
if missing:
    raise RuntimeError(f'Missing textures: {missing}')
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(WORK / 'silverwolf_imported.blend'))
print('MODEL_IMPORT_OK ' + json.dumps({'version': report['blender_version'], 'bones': len(report['bones']),
      'meshes': sum(o['type']=='MESH' for o in report['objects']), 'textures': len(report['images'])}))

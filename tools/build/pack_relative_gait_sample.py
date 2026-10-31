"""Pack four native gait samples with the existing HD pixel/anchor validator."""
import json
from pathlib import Path

import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from pack_3d_hd import pack_clip

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'references/silverwolf/model3d/relative_gait_v1'
contract = json.loads((OUT/'authoring_contract.json').read_text(encoding='utf8'))
metrics = json.loads((OUT/'support_motion.json').read_text(encoding='utf8'))['metrics']
manifest = {key: contract[key] for key in ['frameSize', 'displayScale', 'origin', 'speed', 'facing']}
manifest['clips'] = {}
records = {}
(OUT/'atlases').mkdir(exist_ok=True)
for gait, config in contract['gaits'].items():
    clip = {key: contract[key] for key in ['frameSize', 'displayScale', 'origin', 'count']}
    clip.update({key: config[key] for key in ['movement', 'cycleMs', 'stridePixels']})
    clip.update({'columns': 4, 'logicalSize': 768, 'loop': True, 'bakedWeapon': True,
                 'weaponKind': 'primary', 'texture': 'relative_gait_'+gait,
                 'path': 'atlases/'+gait+'.png'})
    record, sockets = pack_clip(gait, clip, OUT/'frames'/gait, OUT/clip['path'])
    clip['packedFrame'] = record['packedFrame']
    clip['weaponFrames'] = sockets
    clip['metrics'] = metrics[gait]
    manifest['clips'][gait] = clip
    records[gait] = record
payload = json.dumps(manifest, ensure_ascii=False, separators=(',', ':'))
(OUT/'sample_manifest.json').write_text(payload+'\n', encoding='utf8')
(OUT/'sample_manifest.js').write_text('globalThis.RELATIVE_GAIT_SAMPLE='+payload+';\n', encoding='utf8')
report = {'clips': 4, 'nativeFrames': 96, 'frameSize': 768,
          'totalAtlasBytes': sum(row['bytes'] for row in records.values()), 'records': records,
          'scope': 'Sample directory only. Public character manifest and atlases not replaced.'}
(OUT/'atlas_validation.json').write_text(json.dumps(report, indent=2), encoding='utf8')
print('RELATIVE_GAIT_PACKED', report['clips'], report['nativeFrames'], report['totalAtlasBytes'])

"""Read-only Blender probe: current forward clips under all movement/aim pairs."""
import argparse,json,math,sys
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

ROOT=Path(__file__).resolve().parents[2]
parser=argparse.ArgumentParser()
parser.add_argument('--out',required=True)
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
output=ROOT/args.out
if output.exists():raise RuntimeError('Refusing to overwrite previous evidence: '+str(output))
sys.argv=[__file__,'--','--mode','probe']
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

import silverwolf_3d_library as rig
from build_3d_manifest import SCREEN_VECTORS

report={'scope':'Offline evaluated supporting-ankle motion with the currently authored rifle clips, nominal 315 px/s movement. Not browser-frame, collision, or full-shoe friction measurement.',
        'actions':[], 'sourceCanvasWorldSize':384*rig.manifest['clips']['run_armed_primary']['right']['displayScale']}
for action in ('run_armed_primary','shoot_run_primary'):
    rows=[]
    for facing in SCREEN_VECTORS:
        clip=rig.manifest['clips'][action][facing]
        step=clip['cycleMs']/1000/24
        projected=[]
        for index in range(25):
            phase=index/24
            rig.apply(action,phase,facing)
            feet={}
            for side,offset in [('左',0),('右',.5)]:
                p=rig.arm.matrix_world@rig.arm.pose.bones[side+'足首D'].head
                p=world_to_camera_view(rig.scene,rig.scene.camera,p)
                feet[side]={'point':Vector((p.x,1-p.y))*report['sourceCanvasWorldSize'],
                            'support':(phase+offset)%1<.36}
            projected.append(feet)
        velocities=[]
        for a,b in zip(projected,projected[1:]):
            for side in ('左','右'):
                if a[side]['support'] and b[side]['support']:
                    velocities.append((b[side]['point']-a[side]['point'])/step)
        for movement,xy in SCREEN_VECTORS.items():
            actual=Vector(xy).normalized()*315
            slips=[(v+actual).length for v in velocities]
            rows.append({'facing':facing,'movement':movement,'cycleMs':clip['cycleMs'],
                         'samples':len(slips),'meanSlipPxPerSecond':sum(slips)/len(slips),
                         'maxSlipPxPerSecond':max(slips)})
    report['actions'].append({'action':action,'pairs':rows})
output.parent.mkdir(parents=True,exist_ok=True)
output.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
for item in report['actions']:
    same=[p['maxSlipPxPerSecond'] for p in item['pairs'] if p['facing']==p['movement']]
    rest=[p['meanSlipPxPerSecond'] for p in item['pairs'] if p['facing']!=p['movement']]
    print('RELATIVE_GAIT_PROBE',item['action'],'pairs',len(item['pairs']),
          'aligned_max',round(max(same),3),'off_axis_mean_range',round(min(rest),3),round(max(rest),3),flush=True)

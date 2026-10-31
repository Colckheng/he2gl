"""Measure projected supporting-ankle slip against actual nominal game travel."""
import sys,json,math,argparse
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
ROOT=Path(__file__).resolve().parents[2]
parser=argparse.ArgumentParser()
parser.add_argument('--label',default='before')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
sys.argv=[sys.argv[0],'--','--mode','probe']
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

import silverwolf_3d_library as rig
OUT=ROOT/'references/silverwolf/model3d/locomotion_polish_v1'
OUT.mkdir(exist_ok=True)
vectors={'right':(1,0),'up_right':(1,-1),'up':(0,-1),'up_left':(-1,-1),'left':(-1,0),'down_left':(-1,1),'down':(0,1),'down_right':(1,1)}
report={'label':args.label,'scope':'supporting ankle screen velocity under forward motion at 315px/s; not a per-pixel shoe friction simulation','directions':[]}
for direction,xy in vectors.items():
    clip=rig.manifest['clips']['run_unarmed'][direction]
    seconds=clip['cycleMs']/1000
    scale=clip['displayScale']*clip['frameSize']
    v=Vector(xy).normalized()*315
    samples=[]
    for i in range(25):
        p=i/24
        rig.apply('run_unarmed',p,direction)
        feet={}
        for side,offset in [('左',0),('右',.5)]:
            point=rig.arm.matrix_world@rig.arm.pose.bones[side+'足首D'].head
            screen=world_to_camera_view(rig.scene,rig.scene.camera,point)
            feet[side]={'relative':[screen.x*scale,(1-screen.y)*scale],
                'contact':((p+offset)%1)<.36}
        samples.append({'phase':p,'feet':feet})
    slips=[]
    for a,b in zip(samples,samples[1:]):
        for side in ['左','右']:
            if a['feet'][side]['contact'] and b['feet'][side]['contact']:
                observed=(Vector(b['feet'][side]['relative'])-Vector(a['feet'][side]['relative']))/(seconds/24)
                slips.append((observed+v).length)
    row={'direction':direction,'cycleMs':clip['cycleMs'],'maxSlipPxPerSecond':max(slips),'meanSlipPxPerSecond':sum(slips)/len(slips),'samples':samples}
    report['directions'].append(row)
report['maxSlipPxPerSecond']=max(d['maxSlipPxPerSecond'] for d in report['directions'])
(OUT/f'{args.label}_foot_motion.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print('LOCOMOTION_PROBE',args.label,json.dumps([{k:v for k,v in r.items() if k!='samples'} for r in report['directions']]),flush=True)

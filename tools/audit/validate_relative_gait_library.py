"""Validate published relative clips and authored settle endpoints."""
import hashlib
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'references/silverwolf/model3d/relative_gait_v2'
manifest = json.loads((ROOT/'public/assets/data/silverwolf_relative_gaits.json').read_text())
base = json.loads((ROOT/'public/assets/data/silverwolf_3d_actions.json').read_text())
packed = json.loads((OUT/'atlas_validation.json').read_text())
assert packed['complete'] and packed['clips']==192 and packed['frames']==6656
digest = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
checks = []
def check(name, value):
    checks.append({'id':name,'pass':bool(value)})
    assert value, name
def socket_error(a,b):
    return max(abs(a[p][axis]-b[p][axis]) for p in ('grip','muzzle','support') for axis in ('x','y'))

for kind,action in [('run','run_armed_primary'),('shoot','shoot_run_primary'),('stop',None)]:
    for body in manifest['directions']:
        for move in manifest['directions']:
            key=f'{kind}/{body}/{move}'
            c=manifest['stops'][body][move] if kind=='stop' else manifest['clips'][action][body][move]
            source=OUT/'frames'/kind/body/move
            check(key+'/source_count',len(list(source.glob('*.png')))==c['count'])
            with Image.open(source/'000.png') as image:
                check(key+'/native',image.size==(768,768) and image.mode=='RGBA')
            check(key+'/registration',c['frameSize']==768 and c['logicalSize']==768 and c['origin']=={'x':.5,'y':.7} and abs(c['displayScale']-.5463414634146342)<1e-12)
            check(key+'/atlas_hash',digest(ROOT/'public'/c['path'])==packed['records'][key]['sha256'])
            if kind!='stop':
                reference=manifest['clips'][action]['right'][move]
                check(key+'/body_independent_stride',abs(c['locomotion']['stridePixels']-reference['locomotion']['stridePixels'])<1e-9)
                continue
            run=manifest['clips']['run_armed_primary'][body][move]
            idle=base['clips']['idle_armed_primary'][body]
            idle_image=ROOT/'references/silverwolf/model3d/animation_hd_v1/frames/idle_armed_primary'/body/'000.png'
            for variant,phase in enumerate(c['startingPhases']):
                start=variant*7;end=start+6;run_index=round(phase*24)
                check(key+f'/start_pixels_{variant}',digest(source/f'{start:03d}.png')==digest(OUT/'frames'/'run'/body/move/f'{run_index:03d}.png'))
                check(key+f'/end_pixels_{variant}',digest(source/f'{end:03d}.png')==digest(idle_image))
                check(key+f'/start_sockets_{variant}',socket_error(c['weaponFrames'][start],run['weaponFrames'][run_index])<.05)
                check(key+f'/end_sockets_{variant}',socket_error(c['weaponFrames'][end],idle['weaponFrames'][0])<.05)
result={'clips':192,'nativeFrames':6656,'checks':len(checks),'failed':[],
        'scope':'HD packer validates all native frames; this check verifies counts, atlas hashes, registrations, body-independent strides and exact settle endpoint pixels/socket tolerance. No full-mesh collision claim.',
        'rows':checks}
(OUT/'integration_asset_validation.json').write_text(json.dumps(result,indent=2),encoding='utf8')
print('RELATIVE_ASSETS_VERIFIED',len(checks))

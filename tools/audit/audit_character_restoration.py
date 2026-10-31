"""Audit source identity, restored pixels, masks, and immutable historical PNGs."""
import argparse
import json
from pathlib import Path
import numpy as np
from PIL import Image
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from restore_character_assets import ROOT, digest, prepare


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out',required=True,type=Path)
    args=parser.parse_args()
    batch=ROOT/'references/silverwolf/review/player_asset_restore_20260913_v2'
    report=json.loads((batch/'report.json').read_text())
    checks=[];rows=[]
    def check(name,passed):checks.append({'id':name,'pass':bool(passed)})
    for item in report['items']:
        name=item['name'];source=ROOT/item['source']
        check(name+':source_and_backup_unchanged',digest(source)==item['sha256']==digest(batch/'sources'/name))
        kind='run' if name.startswith('silverwolf_run_') else 'idle'
        installed=ROOT/'public/assets/sprites/silverwolf'/kind/name
        check(name+':installed_is_reviewed_output',digest(installed)==item['outputHash']==digest(batch/'frames'/name))
        image=Image.open(source).convert('RGBA')
        if item.get('crop'):image=image.crop(tuple(item['crop']))
        expected,mask=prepare(image,item)
        output=Image.open(installed)
        check(name+':recipe_reproduces_pixels',output.mode=='RGBA' and output.size==(768,768) and output.tobytes()==expected.tobytes())
        restored_count=0
        if kind=='run':
            a=np.asarray(image);m=np.asarray(mask)>0
            original=np.asarray(Image.open(ROOT/item['before']))
            out=np.asarray(output);dx,dy=item['offset']
            ys,xs=np.nonzero((a[:,:,3]>0)&~m)
            old=original[ys+dy,xs+dx]
            check(name+':all_unmasked_source_pixels_exact',np.array_equal(a[ys,xs],out[ys+dy,xs+dx]))
            restored_count=int(np.count_nonzero(old[:,3]<a[ys,xs,3]))
        rows.append({'name':name,'restoredPreviouslyMissingPixels':restored_count,
            'removedOpaqueBackgroundPixels':int(np.count_nonzero((np.asarray(mask)>0)&(np.asarray(image)[:,:,3]>0)))})
    historic=ROOT/'references/silverwolf/review/polish_runtime_20260910_v11/snapshot/public'
    pngs=list(historic.rglob('*.png'))
    check('all_historical_public_pngs_unchanged',len(pngs)==106 and all(digest(p)==digest(ROOT/'public'/p.relative_to(historic)) for p in pngs))
    check('exactly_28_run_and_8_standing_outputs',len(rows)==36 and sum(r['name'].startswith('silverwolf_run_') for r in rows)==28)
    payload={'checks':checks,'items':rows,'summary':{'checks':len(checks),'failed':[c['id'] for c in checks if not c['pass']],
        'historicalPngsPreserved':len(pngs),'restoredPreviouslyMissingPixels':sum(r['restoredPreviouslyMissingPixels'] for r in rows)}}
    with args.out.open('x',encoding='utf-8') as file:json.dump(payload,file,indent=2)
    print(json.dumps(payload['summary']))
    if payload['summary']['failed']:raise SystemExit(1)


if __name__=='__main__':main()

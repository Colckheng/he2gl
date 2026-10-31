"""Prepare background-mask candidates for visual review, never runtime installation.

Only explicitly bounded floor regions are searched for connected components.
The generated seeds/regions and all masks must be visually reviewed per frame.
"""
from collections import deque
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

from restore_character_assets import ROOT, digest


def floor_seeds(image, top=500, minimum_area=2000):
    a=np.asarray(image).astype(np.int16)
    rgb=a[:,:,:3]
    candidate=(rgb.min(axis=2)>=60)&(rgb.max(axis=2)-rgb.min(axis=2)<=24)&(a[:,:,3]>0)
    candidate[:top]=False
    seen=np.zeros(candidate.shape,dtype=bool)
    seeds=[]
    height,width=candidate.shape
    source_bottom=int(np.nonzero(a[:,:,3]>0)[0].max())
    for y,x in zip(*np.nonzero(candidate)):
        if seen[y,x]:continue
        queue=deque([(int(x),int(y))]);points=[];seen[y,x]=True
        while queue:
            cx,cy=queue.popleft();points.append((cx,cy))
            for nx,ny in [(cx-1,cy),(cx+1,cy),(cx,cy-1),(cx,cy+1)]:
                if 0<=nx<width and top<=ny<height and candidate[ny,nx] and not seen[ny,nx]:
                    seen[ny,nx]=True;queue.append((nx,ny))
        if len(points)>=minimum_area and max(p[1] for p in points)>source_bottom-40:
            seeds.append(list(points[len(points)//2]))
    return seeds


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--out',required=True,type=Path);args=parser.parse_args()
    recipes=[]
    for direction in ['down','right','up','left','up_right','up_left','down_left']:
        for frame in range(4):
            source=ROOT/f'references/silverwolf/generated/run_8dir_v2/frames/silverwolf_run_{direction}_{frame:02d}_v1.png'
            image=Image.open(source).convert('RGBA');a=np.asarray(image).astype(np.int16);rgb=a[:,:,:3]
            high=rgb.max(axis=2);low=rgb.min(axis=2)
            # Reconstruct only the historical integer translation, NOT the erased image.
            old_keep=(a[:,:,3]>0)&~((np.indices(high.shape)[0]>=580)&((high-low)/np.maximum(high,1)<.38)&(high>52))
            offset=720-(int(np.nonzero(old_keep)[0].max())+1)
            recipes.append({'name':f'silverwolf_run_{direction}_{frame:02d}_restored_v1.png','source':source.relative_to(ROOT).as_posix(),
              'before':f'public/assets/sprites/silverwolf/run/silverwolf_run_{direction}_{frame:02d}_v1.png','sha256':digest(source),
              'group':f'run_{direction}','region':[[0,500],[767,500],[767,767],[0,767]],'seeds':floor_seeds(image),
              'offset':[0,offset],'exterior_white_band':2,'reviewStatus':'candidate-needs-per-frame-review'})
    for direction in ['down','right','up','left']:
        source=ROOT/f'references/silverwolf/generated/core_directions_v2/silverwolf_body_core_{direction}_v1.png'
        image=Image.open(source).convert('RGBA')
        recipes.append({'name':f'silverwolf_idle_{direction}_00_restored_v1.png','source':source.relative_to(ROOT).as_posix(),'sha256':digest(source),
          'group':'idle_cardinal','region':[[0,500],[767,500],[767,767],[0,767]],'seeds':floor_seeds(image,minimum_area=1500),
          'scale':1.1,'canvas':[768,768],'offset':[-38,-70],'exterior_white_band':0,
          'reviewStatus':'candidate-needs-per-frame-review'})
    # Existing standing sheets, not newly generated or mirrored character art.
    for direction,sheet,crop,scale in [
        ('down_right','silverwolf-8dir-body-no-weapon-v1.png',[384,0,768,512],1.4),
        ('up_right','silverwolf-8dir-body-no-weapon-v1.png',[1152,0,1536,512],1.4),
        ('up_left','silverwolf-8dir-body-no-weapon-v1.png',[384,512,768,1024],1.4),
        ('down_left','silverwolf-16dir-body-no-weapon-v1.png',[350,347,617,674],1.9)]:
        source=ROOT/'references/silverwolf/generated'/sheet
        w,h=crop[2]-crop[0],crop[3]-crop[1]
        recipes.append({'name':f'silverwolf_idle_{direction}_00_restored_v1.png','source':source.relative_to(ROOT).as_posix(),
          'sha256':digest(source),'group':'idle_diagonal','crop':crop,'scale':scale,'canvas':[768,768],
          'offset':[round((768-w*scale)/2),0],'region':[[0,0],[w-1,0],[w-1,h-1],[0,h-1]],
          'seeds':[[0,0]],'min_channel':60,'max_chroma':12,'reviewStatus':'candidate-needs-per-frame-review'})
    recipes[0]['preserve_points']=[[430,612],[510,617],[501,704],[490,481]]
    recipes[4]['preserve_points']=[[478,598],[590,598],[647,699]]
    # Manual outline of the pale collar in the corrected down-left sheet cell.
    # It is connected to the off-white background and must not be flood-filled.
    recipes[-1]['protect']=[[[119,127],[132,124],[139,129],[137,133],[146,139],[140,143],
        [142,149],[135,148],[132,154],[127,151],[122,155],[116,152],[114,145]]]
    recipes[-1]['preserve_points']=[[128,141],[93,120],[94,83],[140,302]]
    recipes[-3]['preserve_points']=[[170,155],[141,143],[197,174]]
    with args.out.open('x',encoding='utf-8') as file:json.dump(recipes,file,indent=2)
    print(json.dumps({'recipes':len(recipes),'out':str(args.out),'unseeded':[r['name'] for r in recipes if not r['seeds']]}))


if __name__=='__main__':main()

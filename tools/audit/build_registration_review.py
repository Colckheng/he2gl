"""Read-only, fixed-world-scale body registration board; never changes source PNGs."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from restore_character_assets import ROOT, digest


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out',required=True,type=Path)
    parser.add_argument('--coordinates',action='store_true',help='Also show unchanged source pixels around the belt with coordinate grid')
    parser.add_argument('--landmarks',type=Path,help='Optional manual source-coordinate annotations')
    args=parser.parse_args();args.out.mkdir(parents=True,exist_ok=False)
    config=json.loads((ROOT/'public/assets/data/silverwolf_runtime_v1.json').read_text())
    manifest={'configHash':digest(ROOT/'public/assets/data/silverwolf_runtime_v1.json'),'files':[]}
    landmarks=json.loads(args.landmarks.read_text()) if args.landmarks else {'directions':{}}
    for direction in config['directions']:
        poses=[]
        for action in ['idle_armed_primary','idle_unarmed']:
            pose=config.get('staticBodyPoses',{}).get(action,{}).get(direction) or config['standingBodyPoses'][direction]
            poses.append((action,pose['path'],pose))
        variant=config['frameVariants']['run'].get(direction,config['frameVariants']['run']['default'])
        for frame in range(variant['count']):
            name=f'assets/sprites/silverwolf/run/silverwolf_run_{direction}_{frame:02d}_{variant["version"]}.png'
            entry=config.get('runBodyRegistrations',{}).get(direction)
            pose={'origin':{'x':(entry['anchorXs'][frame]-entry['targetOffsetX'])/768,'y':config['origin']['y']}} if entry else {}
            poses.append((f'run {frame}',name,pose))
        sheet=Image.new('RGB',(840,350*((len(poses)+1)//2)),'#182337');draw=ImageDraw.Draw(sheet)
        for i,(label,relative,pose) in enumerate(poses):
            x=(i%2)*420+210;y=(i//2)*350+235
            scale=config['playerScale']*pose.get('displayScale',1)
            origin=pose.get('origin',config['origin']);p=ROOT/'public'/relative
            image=Image.open(p).convert('RGBA')
            preview=image.resize((round(image.width*scale),round(image.height*scale)),Image.Resampling.LANCZOS)
            draw.text((x-195,y-222),f'{direction} / {label}',fill='#8ee6d4')
            for dx in range(-180,181,20):draw.line((x+dx,y-190,x+dx,y+90),fill='#24384b')
            for dy in range(-180,91,20):draw.line((x-180,y+dy,x+180,y+dy),fill='#24384b')
            draw.ellipse((x-58,y+31,x+58,y+65),fill='#0e1623')
            sheet.paste(preview,(round(x-origin['x']*768*scale),round(y-origin['y']*768*scale)),preview)
            draw.line((x-160,y+48,x+160,y+48),fill='#93695f')
            draw.line((x,y-195,x,y+85),fill='#66c9b4')
            if label.startswith('run') and direction in landmarks['directions']:
                mx,my=landmarks['directions'][direction]['points'][int(label.split()[1])]
                px=x+(mx-origin['x']*768)*scale;py=y+(my-origin['y']*768)*scale
                draw.line((px-5,py,px+5,py),fill='#ffbe6b',width=2);draw.line((px,py-5,px,py+5),fill='#ffbe6b',width=2)
            draw.text((x-195,y+99),f'origin {origin["x"]*768:.1f}, {origin["y"]*768:.1f} | scale {scale:.4f}',fill='#c6d4e6')
            manifest['files'].append({'path':relative,'sha256':digest(p)})
        sheet.save(args.out/f'{direction}.png')
        if args.coordinates:
            rows=[p for p in poses if p[0].startswith('run')]
            coords=Image.new('RGB',(1200,360*((len(rows)+1)//2)),'#182337');pen=ImageDraw.Draw(coords)
            for i,(label,relative,_) in enumerate(rows):
                x=i%2*600;y=i//2*360
                im=Image.open(ROOT/'public'/relative).convert('RGBA').crop((100,300,700,620))
                bg=Image.new('RGBA',im.size,'#422b46');bg.alpha_composite(im);coords.paste(bg.convert('RGB'),(x,y+30))
                pen.text((x+8,y+6),f'{direction} / {label} / source x=100..700, y=300..620',fill='#b5e8df')
                for source_x in range(100,701,50):
                    px=x+source_x-100;pen.line((px,y+30,px,y+349),fill='#468386');pen.text((px+2,y+31),str(source_x),fill='#9af9ed')
                for source_y in range(350,620,50):
                    py=y+30+source_y-300;pen.line((x,py,x+599,py),fill='#468386');pen.text((x+2,py+1),str(source_y),fill='#9af9ed')
                if direction in landmarks['directions']:
                    mx,my=landmarks['directions'][direction]['points'][i];px=x+mx-100;py=y+30+my-300
                    pen.ellipse((px-6,py-6,px+6,py+6),outline='#ffbb55',width=2)
                    pen.text((px+9,py-12),f'{mx},{my}',fill='#ffbb55')
            coords.save(args.out/f'{direction}_coordinates.png')
    (args.out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print(args.out)


if __name__=='__main__':main()

"""Offline pose-switch review only; no invented in-between frames or runtime writes."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw
import sys as _sys
from pathlib import Path as _Path
_root = _Path(__file__).resolve().parents[2]
for _bucket in ('build', 'blender', 'audit'):
    _sys.path.insert(0, str(_root / 'tools' / _bucket))

from build_registration_comparison import frame_at
from restore_character_assets import ROOT, digest


def build(out):
    config_file=ROOT/'public/assets/data/silverwolf_runtime_v1.json'
    config=json.loads(config_file.read_text())
    registration_file=Path(__file__).with_name('right_stance_review_registration_20260913.json')
    registration=json.loads(registration_file.read_text())
    candidate_file=ROOT/registration['candidate']
    if digest(candidate_file)!=registration['sha256']:raise ValueError('Unreviewed candidate bytes')
    scale=config['playerScale'];points=registration['soleReferencePoints']
    normalized=[sum(p[axis] for p in points)/len(points)*768/registration['sourceSize'] for axis in [0,1]]
    candidate_origin=[normalized[0],normalized[1]-48/scale]
    out=Path(out);out.mkdir(parents=True,exist_ok=False)
    frames=[];trace=[];cache={};source_hashes={}
    for time in range(0,2000,40):
        moving=400<=time<1360
        sheet=Image.new('RGB',(640,340),'#192735');draw=ImageDraw.Draw(sheet)
        draw.text((12,9),'Same run frames, same 0.32 scale. Candidate NOT installed.',fill='#c5d5e6')
        sample={'timeMs':time,'moving':moving,'columns':[]}
        for col in [0,1]:
            x,y=160+320*col,230
            if moving:
                frame,variant=frame_at(config,'right',time-400)
                relative=f'public/assets/sprites/silverwolf/run/silverwolf_run_right_{frame:02d}_{variant["version"]}.png'
                source=ROOT/relative;entry=config['runBodyRegistrations']['right']
                origin=[entry['anchorXs'][frame]-entry['targetOffsetX'],config['origin']['y']*768]
            elif col==0:
                pose=config['standingBodyPoses']['right'];relative='public/'+pose['path'];source=ROOT/relative
                origin=[pose['origin'][a]*768 for a in ['x','y']]
            else:
                relative=registration['candidate'];source=candidate_file;origin=candidate_origin
            if relative not in cache:
                with Image.open(source) as im:cache[relative]=im.convert('RGBA').resize((round(768*scale),)*2,Image.Resampling.LANCZOS)
                source_hashes[relative]=digest(source)
            draw.text((col*320+16,32),'CURRENT idle' if col==0 else 'NEW masked idle / REVIEW ONLY',fill='#a1e2d2')
            for gx in range(x-120,x+121,20):draw.line((gx,56,gx,308),fill='#24384b')
            draw.line((x-130,y+48,x+130,y+48),fill='#9b776a')
            draw.ellipse((x-58,y+31,x+58,y+65),fill='#0e1623')
            sheet.paste(cache[relative],(round(x-origin[0]*scale),round(y-origin[1]*scale)),cache[relative])
            draw.line((x,54,x,306),fill='#66c9b4')
            sample['columns'].append({'source':relative,'originIn768Units':origin})
        draw.text((12,320),f'{time} ms | '+('RUN' if moving else 'IDLE')+' | hard cuts, no new transition art',fill='#c5d5e6')
        frames.append(sheet);trace.append(sample)
    frames[0].save(out/'stand_run_compare.gif',save_all=True,append_images=frames[1:],duration=40,loop=0,disposal=2)
    sheet=Image.new('RGB',(640,1020))
    for row,index in enumerate([0,11,34]):sheet.paste(frames[index],(0,row*340))
    sheet.save(out/'stand_run_compare.png')
    report={'kind':'offline-pose-switch-review','runtimeModified':False,'configSha256':digest(config_file),
            'registrationSha256':digest(registration_file),'sourceHashes':source_hashes,'registration':registration,
            'candidateOriginIn768Units':candidate_origin,'trace':trace,'durationMs':2000,'sampleStepMs':40,
            'note':'Display normalization only. No runtime asset downsampling, interpolation, collision simulation, weapon alignment or art acceptance.'}
    (out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps({'out':str(out),'candidateOriginIn768Units':candidate_origin,'runtimeModified':False}))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--out',required=True,type=Path)
    build(parser.parse_args().out)

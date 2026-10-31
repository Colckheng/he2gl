"""Check settle endpoints and show actual pre/post-calibration frames over moving ground."""
import argparse,json,math
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageChops,ImageStat
ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--hd',action='store_true')
args=parser.parse_args()
WORK=ROOT/'references/silverwolf/model3d/locomotion_polish_v1'
FRAMES=WORK.parent/'animation_v2/frames'
if args.hd:
    WORK=WORK.parent/'animation_hd_v1'
    FRAMES=WORK/'frames'
manifest=json.loads((ROOT/'public/assets/data/silverwolf_3d_actions.json').read_text(encoding='utf8'))
checks=[]
for stance,directions in manifest['locomotionStops'].items():
    run='run_unarmed' if stance=='unarmed' else 'run_armed_'+stance
    idle='idle_unarmed' if stance=='unarmed' else 'idle_armed_'+stance
    for direction,clip in directions.items():
        with Image.open(FRAMES/idle/direction/'000.png') as image:idle_image=image.convert('RGBA')
        for variant,phase in enumerate(clip['startingPhases']):
            first=variant*clip['framesPerVariant'];last=first+clip['framesPerVariant']-1
            for edge,index,reference in [('start',first,FRAMES/run/direction/f'{round(phase*24):03d}.png'),('end',last,None)]:
                with Image.open(FRAMES/'locomotion_stop'/stance/direction/f'{index:03d}.png') as image:actual=image.convert('RGBA')
                if reference:
                    with Image.open(reference) as image:expected=image.convert('RGBA')
                else:expected=idle_image
                error=max(ImageStat.Stat(ImageChops.difference(actual,expected)).mean)
                bounds_equal=actual.getchannel('A').getbbox()==expected.getchannel('A').getbbox()
                checks.append({'stance':stance,'direction':direction,'variant':variant,'edge':edge,'meanRGBAError':error,'sameAlphaBounds':bounds_equal})
                assert error<.08 and bounds_equal,(stance,direction,variant,edge,error)
(WORK/'settle_endpoint_validation.json').write_text(json.dumps({'checks':len(checks),'maxMeanRGBAError':max(c['meanRGBAError'] for c in checks),'rows':checks},ensure_ascii=False),encoding='utf8')
print('SETTLE_ENDPOINTS_OK',len(checks),'max_error',max(c['meanRGBAError'] for c in checks))
if args.hd:raise SystemExit(0)

direction='down_right'
old=json.loads((WORK/'before/silverwolf_3d_actions.json').read_text(encoding='utf8'))['clips']['run_unarmed'][direction]
new=manifest['clips']['run_unarmed'][direction]
with Image.open(WORK/'before/run_unarmed'/f'{direction}.png') as image:old_atlas=image.convert('RGBA')
source=[[],[]]
size=round(new['frameSize']*new['displayScale'])
for i in range(24):
    cell=old_atlas.crop(((i%4)*384,(i//4)*384,(i%4+1)*384,(i//4+1)*384))
    source[0].append(cell.resize((size,size),Image.Resampling.LANCZOS))
    with Image.open(FRAMES/'run_unarmed'/direction/f'{i:03d}.png') as image:
        source[1].append(image.convert('RGBA').resize((size,size),Image.Resampling.LANCZOS))
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',16)
cards=[]
for tick in range(72):
    ms=tick*20;card=Image.new('RGBA',(768,350),'#171c29');draw=ImageDraw.Draw(card)
    for side,clip in enumerate([old,new]):
        x0=side*384
        dx=dy=315*ms/1000/math.sqrt(2)
        for k in range(-12,20):
            gx=x0+(k*48-dx)%432-24
            gy=95+(k*36-dy)%252
            draw.line([(max(x0,gx),70),(min(x0+383,gx),335)],fill='#283349',width=1)
            draw.line([(x0,gy),(x0+383,gy)],fill='#283349',width=1)
        frame=int(ms%clip['cycleMs']/clip['cycleMs']*24)
        card.alpha_composite(source[side][frame],(round(x0+192-.5*size),round(290-.7*size)))
        draw.text((x0+20,20),'原步幅' if side==0 else '校准后 · 同样315像素/秒',font=font,fill='#e8e6f3')
    draw.line([(384,0),(384,350)],fill='#8b79ad',width=2)
    cards.append(card.convert('RGB'))
cards[0].save(WORK/'stride_comparison.gif',save_all=True,append_images=cards[1:],duration=20,loop=0,optimize=True)

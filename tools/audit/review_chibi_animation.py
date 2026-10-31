"""Validate exported frames and present the actual rendered loops for review."""
import json
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parents[2]
ASSETS=ROOT/'public/assets/sprites/silverwolf/chibi3d_v1'
OUT=ROOT/'references/silverwolf/model3d/animation_v1'
motion=json.loads((OUT/'motion_report.json').read_text(encoding='utf-8'))
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',18)
title_font=ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc',26)
report={'actions':{},'canvas':[768,768],'camera_scale':motion['camera_ortho_scale'],
        'origin':motion['origin'],'world_speed':motion['run_world_speed']}
frames={}
for kind,count in [('idle',32),('run',24)]:
    paths=sorted((ASSETS/kind).glob('down_right_*.png'))
    assert len(paths)==count,(kind,len(paths))
    frames[kind]=[Image.open(path).convert('RGBA') for path in paths]
    boxes=[]
    for path,frame in zip(paths,frames[kind]):
        assert frame.size==(768,768),path
        alpha=frame.getchannel('A')
        assert alpha.getextrema()==(0,255),path
        box=alpha.getbbox()
        assert box and min(box[0],box[1],768-box[2],768-box[3])>=4,('Clipped frame',path,box)
        boxes.append(list(box))
    evidence=motion['animations'][kind]['evidence']
    errors=[f['target_error'] for e in evidence for f in e['feet'].values()]
    loop_delta=max(abs(a-b) for side in ['左','右'] for a,b in zip(evidence[0]['feet'][side]['actual'],evidence[-1]['feet'][side]['actual']))
    assert loop_delta<.00001,('Loop endpoint differs',kind,loop_delta)
    report['actions'][kind]={'count':count,'cycle_ms':motion['animations'][kind]['seconds']*1000,
                            'all_frames_transparent':True,'no_frame_clipped':True,'frame_bounds':boxes,
                            'max_ankle_target_error':max(errors),'loop_endpoint_delta':loop_delta}

# Check actual support-ankle movement against the requested world travel speed.
run=motion['animations']['run']
dt=run['seconds']/run['count']
slip=[]
for before,after in zip(run['evidence'],run['evidence'][1:]):
    for side in ['左','右']:
        a,b=before['feet'][side],after['feet'][side]
        if a['contact'] and b['contact']:
            velocity=(b['actual'][1]-a['actual'][1])/dt
            slip.append(abs(velocity-motion['run_world_speed']))
report['support_ankle_speed_error_world_units_per_second']=max(slip)
report['scope']='Static camera, loop continuity, frames and ankle targets; visual inspection still required for clothing and sole contact.'
(OUT/'frame_validation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')

# Six-pose board for anatomy and silhouette checks.
board=Image.new('RGBA',(1440,630),'#171c29')
draw=ImageDraw.Draw(board)
draw.text((28,20),'银狼 Q 版 · 跑步关键姿势',font=title_font,fill='#f0ecfb')
for cell,index in enumerate([0,4,8,12,16,20]):
    board.alpha_composite(frames['run'][index].resize((240,240),Image.Resampling.LANCZOS),(cell*240,86))
    draw.text((cell*240+78,332),f'{index+1:02d} / 24',font=font,fill='#adbad3')
draw.text((28,395),'游戏大小 0.32×',font=font,fill='#bac5dc')
for cell,index in enumerate([0,8,16]):
    # Crop only presentation whitespace; exported game frames are untouched.
    img=frames['run'][index].resize((246,246),Image.Resampling.LANCZOS)
    board.alpha_composite(img,(520+cell*270,382))
board.convert('RGB').save(OUT/'run_pose_review.png')

# A short side-by-side loop; both images retain the same fixed scale and origin.
gif=[]
for tick in range(120):
    milliseconds=tick*20
    card=Image.new('RGBA',(720,440),'#171c29')
    d=ImageDraw.Draw(card)
    d.text((80,24),'待机 · 呼吸 / 眨眼',font=font,fill='#e3dff1')
    d.text((460,24),'跑步 · 24 帧',font=font,fill='#e3dff1')
    idle_index=int(milliseconds/2400*32)%32
    run_index=tick%24
    for x,frame in [(8,frames['idle'][idle_index]),(368,frames['run'][run_index])]:
        card.alpha_composite(frame.resize((344,344),Image.Resampling.LANCZOS),(x,62))
    gif.append(card.convert('RGB'))
gif[0].save(OUT/'idle_run_preview.gif',save_all=True,append_images=gif[1:],duration=20,loop=0,optimize=True)
print(json.dumps({'idle':32,'run':24,'loop_continuity':'pass','no_clipping':'pass',
                  'max_support_speed_error':max(slip),'preview':str(OUT/'idle_run_preview.gif')}))

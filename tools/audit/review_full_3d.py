"""Make visual contact sheets and a montage from the actual exported frames."""
import json
import re
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont

ROOT=Path(__file__).resolve().parents[2]
WORK=ROOT/'references/silverwolf/model3d/animation_v2'
manifest=json.loads((ROOT/'public/assets/data/silverwolf_3d_actions.json').read_text(encoding='utf-8'))
names=dict(re.findall(r"([a-z_0-9]+):'([^']+)'",(ROOT/'public/player-ui.js').read_text(encoding='utf-8')))
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',16)
small=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',13)
title=ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc',22)
actions=list(manifest['clips'])
review=WORK/'review'
review.mkdir(exist_ok=True)

def load(action,direction,index,size=256):
    file=WORK/'frames'/action/direction/f'{index:03d}.png'
    with Image.open(file) as image:return image.convert('RGBA').resize((size,size),Image.Resampling.LANCZOS)

for start in range(0,len(actions),8):
    batch=actions[start:start+8]
    board=Image.new('RGBA',(1024,52+len(batch)*224),'#171c29')
    draw=ImageDraw.Draw(board)
    draw.text((18,12),f'银狼 · 动作检查 {start+1}—{start+len(batch)} / 47',font=title,fill='#eeebf9')
    for row,action in enumerate(batch):
        count=manifest['clips'][action]['down_right']['count']
        indices=[0,round((count-1)/3),round(2*(count-1)/3),count-1]
        for column,index in enumerate(indices):
            board.alpha_composite(load(action,'down_right',index),(column*256,46+row*224))
            draw.text((column*256+12,50+row*224),f'{names.get(action,action)} · {index+1}/{count}',font=small,fill='#cad5eb')
    board.convert('RGB').save(review/f'all_actions_{start//8+1:02d}.jpg',quality=92)

# One direction board checks the actual model rotation rather than mirrored art.
board=Image.new('RGBA',(1024,564),'#171c29');draw=ImageDraw.Draw(board)
draw.text((20,10),'八方向 · 同一模型 / 同一镜头比例',font=title,fill='#eeebf9')
for i,direction in enumerate(manifest['directions']):
    x=(i%4)*256;y=42+(i//4)*256
    board.alpha_composite(load('run_unarmed',direction,5),(x,y))
    draw.text((x+18,y+15),names.get(direction,direction),font=font,fill='#cad5eb')
board.convert('RGB').save(review/'eight_directions.jpg',quality=94)

selected=['idle_unarmed','run_unarmed','shoot_stand_primary','reload_primary',
          'melee_slash_1','dash','hit_heavy','skill_cast_long',
          'hack_interact','death','revive','victory']
source={a:[load(a,'down_right',i,240) for i in range(manifest['clips'][a]['down_right']['count'])] for a in selected}
cards=[]
for tick in range(72):
    card=Image.new('RGBA',(960,774),'#171c29');draw=ImageDraw.Draw(card)
    draw.text((18,10),'银狼 · 3D 模型动作概览（统一慢放）',font=title,fill='#eeebf9')
    for i,action in enumerate(selected):
        clip=manifest['clips'][action]['down_right']
        phase=min(1,tick/60)
        index=min(clip['count']-1,int(phase*(clip['count'] if clip['loop'] else clip['count']-1)))
        x=(i%4)*240;y=42+(i//4)*240
        card.alpha_composite(source[action][index],(x,y))
        draw.text((x+18,y+8),names.get(action,action),font=font,fill='#cad5eb')
    cards.append(card.convert('RGB'))
cards[0].save(WORK/'all_actions_preview.gif',save_all=True,append_images=cards[1:],duration=50,loop=0,optimize=True)
print('VISUAL_REVIEW_READY',len(actions),'actions',len(cards),'montage frames')

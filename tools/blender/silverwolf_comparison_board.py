"""Lay out the two Blender renders without changing their proportions."""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parents[2]
WORK=ROOT/'references/silverwolf/model3d'
OUT=WORK/'proportion_comparison_v1'
font_path=Path('C:/Windows/Fonts/msyh.ttc')
bold_path=Path('C:/Windows/Fonts/msyhbd.ttc')
def font(size,bold=False): return ImageFont.truetype(str(bold_path if bold else font_path),size)
board=Image.new('RGBA',(1280,860),'#10141f')
d=ImageDraw.Draw(board)
d.text((48,30),'银狼 · 比例对比',font=font(34,True),fill='#f2f2f8')
d.text((49,82),'同一视角、灯光与镜头  /  静态外观预览',font=font(16),fill='#a6aec2')
items=[(40,'原比例','约 5.7 头身',WORK/'preview_v1/silverwolf_down_right.png'),
       (652,'Q 版','约 3.0 头身',OUT/'chibi_down_right.png')]
checks=[]
for x,title,subtitle,path in items:
    d.rounded_rectangle((x,128,x+588,802),radius=20,fill='#1a2030',outline='#30394d',width=1)
    d.text((x+26,149),title,font=font(25,True),fill='#eeeef8')
    d.text((x+26,187),subtitle,font=font(15),fill='#b8a7f0' if title=='Q 版' else '#a2adc4')
    img=Image.open(path).convert('RGBA')
    a=img.getchannel('A')
    checks.append({'file':str(path),'size':list(img.size),'mode':img.mode,'alpha_bounds':list(a.getbbox()),
                   'alpha_extrema':list(a.getextrema())})
    assert img.size==(768,768) and a.getextrema()==(0,255)
    # Identical whole-canvas scaling; no per-character bounding-box fitting.
    shown=img.resize((550,550),Image.Resampling.LANCZOS)
    board.alpha_composite(shown,(x+19,220))
    d.text((x+26,769),'右下视角 · 相同画布缩放',font=font(13),fill='#818ea9')
d.text((48,820),'先比较比例与小尺寸辨识度，再制作待机和跑步动作。',font=font(15),fill='#aab3c9')
board.convert('RGB').save(OUT/'proportion_comparison.png')
(OUT/'image_checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2),encoding='utf-8')
print(OUT/'proportion_comparison.png')

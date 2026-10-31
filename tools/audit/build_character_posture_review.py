"""Build a labeled contact sheet and local interactive static review page."""
from pathlib import Path
import json
import shutil
from PIL import Image, ImageDraw, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT/'references/silverwolf/model3d/character_polish_v2'
OUT = ROOT/'references/silverwolf/review/character_polish_20261015_posture_v3'
views = ['down', 'right', 'down_right', 'up']
baseline_checks = []
for action in ['idle_armed_primary', 'aim_hold_primary']:
    board = Image.new('RGB', (1280, 740), '#65758a')
    draw = ImageDraw.Draw(board)
    for row, version in enumerate(['baseline', 'candidate']):
        for col, view in enumerate(views):
            source = SOURCE/'probes'/version/action/(view+'.png')
            im = Image.open(source).convert('RGBA')
            if version == 'baseline':
                old = Image.open(ROOT/'references/silverwolf/model3d/animation_hd_v1/frames'/action/view/'000.png').convert('RGBA')
                delta = ImageChops.difference(im, old)
                baseline_checks.append({'action': action, 'view': view,
                    'identicalPixels': all(lo == hi == 0 for lo, hi in delta.getextrema()),
                    'identicalAlpha': delta.getchannel('A').getbbox() is None,
                    'boundsEqual': im.getbbox() == old.getbbox(),
                    'meanAbsoluteChannelDifference0to255': ImageStat.Stat(delta).mean})
            # Fixed crop and fixed zoom for every image; no per-pose normalization.
            tile = im.crop((190,140,578,590)).resize((285,330))
            board.paste(tile, (col*320+17,row*370+32), tile)
            draw.text((col*320+15,row*370+10),version+' / '+view,fill='white')
    board.save(OUT/(action+'_comparison.png'))
(OUT/'baseline_pixel_check.json').write_text(json.dumps(baseline_checks,indent=2),encoding='utf8')
capture=json.loads((OUT/'report.json').read_text(encoding='utf8'))
frames=capture['baselineFrames']
images=[Image.open(OUT/(f['name']+'.png')).convert('RGB') for f in frames]
durations=[max(20,frames[i+1]['time']-f['time']) if i+1<len(frames) else 500 for i,f in enumerate(frames)]
images[0].save(OUT/'movement_baseline.webp',save_all=True,append_images=images[1:],duration=durations,loop=0)
snapshot=SOURCE/'source_snapshot'
snapshot.mkdir(exist_ok=True)
for name in ['probe_character_polish.py','silverwolf_3d_library.py','silverwolf_3d_gestures.py','silverwolf_3d_props.py','build_3d_manifest.py']:
    target=snapshot/name
    if not target.exists(): shutil.copy2(next(p for p in (ROOT/'tools'/'audit'/name,ROOT/'tools'/'blender'/name,ROOT/'tools'/'build'/name) if p.exists()),target)
html='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>银狼 · 持枪姿态样板</title><style>
body{margin:0;background:#111b2a;color:#e6eef7;font:16px/1.7 system-ui}main{max-width:1320px;margin:auto;padding:28px}h1{font-size:28px;margin-bottom:4px}p{color:#b6c7d9}button,select{padding:9px 14px;margin:5px;border:1px solid #57748d;background:#203449;color:white;border-radius:6px}button.active{background:#38645b}.controls{position:sticky;top:0;padding:10px;background:#111b2af5;z-index:2}.pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}.tile{background:#65758a;border-radius:10px;overflow:hidden}.tile h2{font-size:16px;margin:12px}.pose{display:block;width:419.59px;height:419.59px;margin:auto;max-width:100%;object-fit:contain}.scene{width:100%;display:block}.board{width:100%}.note{background:#24354b;padding:15px;border-left:3px solid #9cd8ca}a{color:#9cd8ca}@media(max-width:850px){.pair{grid-template-columns:1fr}}
</style><main><h1>银狼 · 第一批持枪姿态样板</h1><p>2026-10-15 · 同模型、同镜头、同尺寸 · 候选未替换正式角色</p>
<div class="note">本页比较持枪待机与瞄准的静态起始姿态。姿态图按游戏世界显示尺寸展示；训练场截图为暂停场景中的明确静态替换，不能证明跑射、转场或新姿态的玩法已通过。</div>
<div class="controls"><label>动作 <select id="action"><option value="idle_armed_primary">持枪待机</option><option value="aim_hold_primary">静止瞄准</option></select></label><label>视角 <select id="view"><option value="down">正面</option><option value="right">侧面</option><option value="down_right">斜向</option><option value="up">背面</option></select></label><button id="zoom">放大检查：关闭</button></div>
<div class="pair"><section class="tile"><h2>原姿态（同工具重渲染）</h2><img id="old" class="pose" alt="原持枪姿态"></section><section class="tile"><h2>候选第二版</h2><img id="new" class="pose" alt="候选持枪姿态"></section></div>
<h2>训练场同位置对照</h2><p>左右图为同一视角、同一位置的两次截图。点击图片可查看完整分辨率。</p><div class="pair"><a id="oldlink"><img id="oldscene" class="scene" alt="原姿态训练场截图"></a><a id="newlink"><img id="newscene" class="scene" alt="候选训练场截图"></a></div>
<h2>四视角总览</h2><p>上排原姿态，下排候选；统一裁切和放大，仅用于形体对照。</p><img id="board" class="board" alt="四方向对照">
<h2>本轮判断与边界</h2><ul><li>枪身收近，脚距加宽并略作前后错位，调整肩胸和头部关系。</li><li>左腕改为前握把下方的接近位置，补腕部朝向；骨骼到点不代表手指网格完全贴合。</li><li>侧面和斜向承力关系有所改善；正面枪身仍有明显透视缩短，背面受头发遮挡。</li><li>下一轮仍需手指/枪托接触细查、动态待机与瞄准转换验证。八方向与连续瞄准问题尚未处理。</li><li>旧帧与本次基线重渲染不是逐像素完全一致；报告单列透明轮廓、边界与RGB差异，不把渲染细微差异当姿态改善。</li></ul>
<h2>现有版本移动基线</h2><p>真实D/S/A/W输入、16张采样截图按采集间隔播放，仅作运动位置参考；不是逐帧无损录像，不用于步态最终验收。</p><img class="scene" src="movement_baseline.webp" alt="现有版本移动采样序列">
<p><a href="report.json">浏览器记录</a> · <a href="baseline_pixel_check.json">基线像素核对</a> · <a href="../../model3d/character_polish_v2/posture_report.json">制作参数与来源</a></p>
</main><script>
const action=document.querySelector('#action'),view=document.querySelector('#view');let zoom=false;
function update(){const a=action.value,v=view.value;for(const [id,version]of [['old','baseline'],['new','candidate']]){document.querySelector('#'+id).src='../../model3d/character_polish_v2/probes/'+version+'/'+a+'/'+v+'.png';const scene=version+'_'+a+'_'+v+'.png';document.querySelector('#'+id+'scene').src=scene;document.querySelector('#'+id+'link').href=scene;}document.querySelector('#board').src=a+'_comparison.png';}
action.onchange=view.onchange=update;document.querySelector('#zoom').onclick=()=>{zoom=!zoom;document.querySelectorAll('.pose').forEach(x=>{x.style.width=zoom?'640px':'419.59px';x.style.height=zoom?'640px':'419.59px'});document.querySelector('#zoom').textContent='放大检查：'+(zoom?'开启':'关闭')};update();
</script></html>'''
(OUT/'index.html').write_text(html,encoding='utf8')
print(json.dumps({'baselinePixelChecks':baseline_checks,'review':str(OUT/'index.html')},ensure_ascii=False))

"""Package the isolated aim study and create its interactive review; no publishing."""
from pathlib import Path
import json, math
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parents[2]
SOURCE=ROOT/'references/silverwolf/model3d/character_aim_study_v1'
OUT=ROOT/'references/silverwolf/review/character_aim_20261015_v1'
OUT.mkdir(exist_ok=True)
report=json.loads((SOURCE/'report.json').read_text(encoding='utf8'))
assert report['bakePassed'] and report['protectedFilesUnchanged']
views=['down','right','down_right','up']
crop=(190,140,578,590);w,h=388,450
checks=[]
for view in views:
    files=sorted((SOURCE/'frames'/view).glob('*.png'))
    assert len(files)==41
    atlas=Image.new('RGBA',(w*6,h*7))
    frames={}
    for i,f in enumerate(files):
        image=Image.open(f).convert('RGBA');bounds=image.getbbox()
        assert bounds and bounds[0]>=crop[0] and bounds[1]>=crop[1] and bounds[2]<=crop[2] and bounds[3]<=crop[3],(view,i,bounds)
        x,y=i%6*w,i//6*h
        atlas.paste(image.crop(crop),(x,y))
        frames[str(i)]={'frame':{'x':x,'y':y,'w':w,'h':h},'rotated':False,'trimmed':True,
            'spriteSourceSize':{'x':crop[0],'y':crop[1],'w':w,'h':h},'sourceSize':{'w':768,'h':768}}
    atlas.save(OUT/(view+'.png'))
    (OUT/(view+'.json')).write_text(json.dumps({'frames':frames,'meta':{'image':view+'.png','size':{'w':w*6,'h':h*7},'scale':'1'}}),encoding='utf8')
    seq=report['views'][view]
    foot_drift=max(math.dist(f['footIKWorld'][s],seq[0]['footIKWorld'][s]) for f in seq for s in ['左','右'])
    max_step=max(math.dist((a['sockets']['muzzle']['x'],a['sockets']['muzzle']['y']),
                          (b['sockets']['muzzle']['x'],b['sockets']['muzzle']['y'])) for a,b in zip(seq,seq[1:]))
    checks.append({'view':view,'frames':len(files),'allInsideFixedCrop':True,'footIKMaxWorldDrift':foot_drift,
        'leftWristMaxTargetError':max(f['leftWristTargetError'] for f in seq),
        'rightWristMaxTargetError':max(f['rightWristTargetError'] for f in seq),
        'muzzleMaxFrameStepSourcePixels':max_step,
        'endpointPixelsIdentical':Image.open(files[0]).tobytes()==Image.open(files[-1]).tobytes()})
    assert foot_drift<1e-4
    assert checks[-1]['leftWristMaxTargetError']<1e-4 and checks[-1]['rightWristMaxTargetError']<1e-4
(OUT/'asset_checks.json').write_text(json.dumps(checks,indent=2),encoding='utf8')

animation=[]
for frame in range(40):
    board=Image.new('RGB',(840,880),'#64758a');d=ImageDraw.Draw(board)
    for i,view in enumerate(views):
        im=Image.open(SOURCE/'frames'/view/f'{frame:03}.png').resize((420,420))
        x,y=i%2*420,i//2*440
        board.paste(im,(x,y+20),im);d.text((x+14,y+8),view+' / idle > aim > idle',fill='white')
    animation.append(board)
animation[0].save(OUT/'four_view_motion.webp',save_all=True,append_images=animation[1:],duration=40,loop=0,quality=90)

board=Image.new('RGB',(1200,460),'#64758a');d=ImageDraw.Draw(board)
for i,(label,file) in enumerate([
 ('Previous candidate',ROOT/'references/silverwolf/model3d/character_polish_v2/probes/candidate/aim_hold_primary/right.png'),
 ('New grip / side',SOURCE/'frames/right/020.png'),('New grip / oblique',SOURCE/'frames/down_right/020.png')]):
    im=Image.open(file).crop((335,320,480,445)).resize((390,340));board.paste(im,(i*400,50),im);d.text((i*400+12,15),label,fill='white')
board.save(OUT/'grip_detail.png')
html='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>银狼 · 持枪到瞄准动态样板</title>
<style>body{margin:0;background:#111c2b;color:#ecf2f8;font:16px/1.7 system-ui}main{max-width:1240px;margin:auto;padding:24px}h1{font-size:27px}p{color:#b8c7d9}.note{background:#25384b;padding:14px;border-left:3px solid #85ddc0}.controls{position:sticky;top:0;background:#111c2bf5;padding:12px;z-index:2}button,select{background:#284258;color:white;border:1px solid #72869b;border-radius:6px;padding:8px;margin:4px}input{width:300px;max-width:100%}.pair{display:grid;grid-template-columns:1fr 1fr;gap:14px}.tile{background:#64758a;border-radius:10px;overflow:hidden;text-align:center}.tile h2{font-size:16px}.tile canvas,.tile img{width:419.59px;height:419.59px;max-width:100%;object-fit:contain}img.wide{width:100%}a{color:#94ddcd}@media(max-width:900px){.pair{grid-template-columns:1fr}}</style>
<main><h1>银狼 · 手部接触与抬枪动态样板</h1><p>25 FPS · 1.6 秒 · 低位持枪 → 瞄准保持 → 回落 · 独立候选，未接入玩法</p>
<div class="note">本轮重点是手掌、手指和枪的关系，以及姿态衔接。该序列为离线美术预览；360ms抬枪和400ms回落不代表新增游戏输入延迟。射击后坐、全网格穿插和实际动作打断尚未验收。</div>
<div class="controls"><label>视角 <select id="view"><option value="down_right">斜向</option><option value="down">正面</option><option value="right">侧面</option><option value="up">背面</option></select></label><button id="play">暂停</button><button id="step">下一帧</button><label>速度 <select id="speed"><option value="1">正常</option><option value="0.5">半速</option><option value="0.25">四分之一</option></select></label><br><input id="frame" type="range" min="0" max="40" value="0" step="1"><span id="time"></span></div>
<div class="pair"><section class="tile"><h2>上一批静态候选 <select id="previous"><option value="aim_hold_primary">瞄准</option><option value="idle_armed_primary">待机</option></select></h2><img id="old" alt="上一批静态姿态"></section><section class="tile"><h2>本批动态候选</h2><canvas id="preview" width="768" height="768" aria-label="动态姿态逐帧预览"></canvas></section></div>
<h2>接触细节</h2><p>统一裁切放大：上一批侧面、本批侧面、本批斜向。手腕、手掌与接触点分开处理，手指单独摆放；不把骨骼到点当成全部网格接触通过。</p><img class="wide" src="grip_detail.png" alt="握枪近景对照">
<h2>四视角同步播放</h2><img class="wide" src="four_view_motion.webp" alt="四视角抬枪回落动画">
<h2>验证与限制</h2><p>四视角共164帧；固定画布、原点和缩放，输出枪口/握点。工程重开核对9个时间点；脚部IK和手腕目标误差单独记录。它们不等于鞋底接触或完整手指网格穿插验收。</p><p><a href="asset_checks.json">资源检查</a> · <a href="../../model3d/character_aim_study_v1/report.json">制作与工程复验</a> · <a href="../../model3d/character_aim_study_v1/silverwolf_idle_aim.blend">Blender工程</a></p>
</main><script>
const views=['down','right','down_right','up'],images={},atlases={};let playing=true,elapsed=0,last=performance.now(),ready=false,current=0;
const canvas=document.querySelector('#preview'),ctx=canvas.getContext('2d'),view=document.querySelector('#view'),slider=document.querySelector('#frame');
async function load(){await Promise.all(views.map(async v=>{images[v]=new Image();images[v].src=v+'.png';await images[v].decode()}));ready=true;render(0)}
function render(i){if(!ready)return;current=i;const f=atlases[view.value].frames[String(i)],r=f.frame,s=f.spriteSourceSize;ctx.clearRect(0,0,768,768);ctx.drawImage(images[view.value],r.x,r.y,r.w,r.h,s.x,s.y,s.w,s.h);slider.value=i;document.querySelector('#time').textContent='第 '+i+' / 40 帧 · '+(i/25).toFixed(2)+' 秒';document.querySelector('#old').src='../../model3d/character_polish_v2/probes/candidate/'+document.querySelector('#previous').value+'/'+view.value+'.png'}
document.querySelector('#play').onclick=()=>{playing=!playing;document.querySelector('#play').textContent=playing?'暂停':'播放'};
slider.oninput=()=>{playing=false;document.querySelector('#play').textContent='播放';elapsed=Number(slider.value)/25;render(Number(slider.value))};
document.querySelector('#step').onclick=()=>{playing=false;document.querySelector('#play').textContent='播放';elapsed=((current+1)%41)/25;render((current+1)%41)};
view.onchange=document.querySelector('#previous').onchange=()=>render(current);
function tick(now){if(playing&&ready){elapsed=(elapsed+(now-last)/1000*Number(document.querySelector('#speed').value))%1.6;render(Math.floor(elapsed*25))}last=now;requestAnimationFrame(tick)}load().catch(e=>{document.querySelector('#time').textContent='载入失败：'+e.message});requestAnimationFrame(tick);
</script></html>'''
html=html.replace('atlases={}', 'atlases='+json.dumps({v:json.loads((OUT/(v+'.json')).read_text(encoding='utf8')) for v in views}))
(OUT/'index.html').write_text(html,encoding='utf8')
print(json.dumps({'out':str(OUT),'checks':checks},ensure_ascii=False))

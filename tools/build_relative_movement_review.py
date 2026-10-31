"""Build a local, interactive review of captured input and offline ankle motion."""
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'references/silverwolf/review/m1_batch_a_20260926'
BASE=OUT.parent/'relative_movement_baseline_20260927'
data={'capture':json.loads((BASE/'report.json').read_text(encoding='utf8')),
      'probe':json.loads((OUT/'support_motion.json').read_text(encoding='utf8'))}
assert data['capture']['toolSuccess'], 'Incomplete capture cannot become the main review'
template='''<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>银狼 · 相对移动基线</title>
<style>
:root{color-scheme:dark;font-family:system-ui,"Microsoft YaHei",sans-serif;background:#0d1420;color:#e6eef8}
body{max-width:1180px;margin:36px auto;padding:0 24px 48px}h1{font-size:30px;margin:8px 0}h2{font-size:21px}p{color:#b3c2d8;line-height:1.7}a{color:#7ed9e7}
.eyebrow{color:#86d5c7;letter-spacing:.12em;font-size:13px}.grid{display:grid;grid-template-columns:1.4fr 1fr;gap:20px}.card{background:#162131;border:1px solid #2c3b50;border-radius:14px;padding:20px;margin-top:18px}
.controls{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0}select{background:#23334a;color:white;border:1px solid #48607b;border-radius:7px;padding:9px;font:inherit;max-width:100%}
video{width:100%;background:#080c12;border-radius:8px;aspect-ratio:16/9}.stats{display:flex;gap:22px;margin:14px 0;flex-wrap:wrap}.stats strong{font-size:24px;display:block;color:#fafcff}.stats span{font-size:13px;color:#aebed4}
table{border-collapse:separate;border-spacing:4px;width:100%;font-size:12px}td,th{text-align:center;padding:6px}td button{border:1px solid transparent;border-radius:4px;width:100%;padding:7px 2px;color:#fff;cursor:pointer;font:inherit}td button:hover,td button:focus{outline:2px solid #c5e8ff}th{color:#b6c7dc;font-weight:500}
.note{font-size:13px;color:#9db0c9}.finding{border-top:1px solid #304056;padding:12px 0}.finding b{display:block;margin-bottom:5px}.scroll{overflow:auto}svg{height:125px;width:100%}#cell{font-size:14px;min-height:46px}.links{display:flex;gap:18px;flex-wrap:wrap;margin-top:24px}
@media(max-width:850px){.grid{grid-template-columns:1fr}body{padding:0 14px}.card{padding:14px}}
</style>
<div class="eyebrow">M1 / 批次 A · 2026-09-27</div><h1>身体瞄准与移动步态需要分开</h1>
<p>本页记录修正前的真实表现。当前可玩版本保持不变；先明确问题，再制作侧移与后退样板。</p>
<div class="grid"><section class="card"><h2>实操录像</h2><div class="controls"><select id="entry" aria-label="场景"><option value="training">训练场</option><option value="index">正式任务</option></select><select id="case" aria-label="操作片段"></select><select id="speed" aria-label="播放速度"><option value="1">正常速度</option><option value="0.5">0.5倍慢放</option></select></div>
<video id="video" controls preload="metadata"></video><p id="caseLabel"></p><div id="stats" class="stats"></div>
<p class="note">真实键鼠输入。每段前设置统一位置与镜头，段内没有瞬移或修改时间。录像保留采集时间戳，不是设备帧率测试；正式任务中的障碍仍生效。</p>
</section><section class="card"><h2>已定位的问题</h2>
<div class="finding"><b>同一套前进腿部轨迹用于侧移和倒退</b><span>身体朝向跟随瞄准，脚步素材与步幅也只按该朝向选择。</span></div>
<div class="finding"><b>方向边界与人物中心附近抖向</b><span>边界两侧约0.7°和注册点左右2px往返，都会频繁切换身体方向。</span></div>
<div class="finding"><b>训练场弹道与准星有平行偏移</b><span>正式任务修正了子弹指向，但枪焰和拖尾需与最终弹道统一。</span></div>
<div class="finding"><b>训练场切换标签页再返回会残留输入</b><span>正式任务已有自动暂停与释放处理，两处需要统一。本次未单独验证操作系统窗口切换。</span></div>
<p class="note">首次转向射击还会等待对应射击图集；单纯跑步预载通过不等于所有跑射组合已预载。</p></section></div>
<section class="card"><h2>64种朝向与移动组合：支撑脚踝测量</h2><p>表格来自Blender连续骨骼采样，假设以315世界像素/秒移动，表示支撑脚踝相对地面的平均滑移速度。它不包含浏览器离散帧、鞋面变形或碰撞。</p>
<div class="controls"><select id="action" aria-label="骨骼测量动作"><option value="run_armed_primary">持枪跑步</option><option value="shoot_run_primary">持枪跑射</option></select></div>
<div class="scroll"><table id="matrix"></table></div><div id="cell"></div><p class="note">列为移动方向，行为身体朝向。绿色表示当前同向校准较好；越偏红表示复用前进脚步时误差越大。数值单位：世界像素/秒。点击数字查看组合。</p></section>
<div class="links"><a href="../../../../docs/M1_BATCH_A_REPORT.md">批次结论</a><a href="../../../../docs/plans/2026-09-27-relative-movement-input-rules.md">后续输入与步态规则</a><a href="../relative_movement_baseline_20260927/index.html">全部原始录像</a><a href="../relative_movement_baseline_20260927/findings.json">分阶段观测结论</a><a href="../relative_movement_baseline_20260927/release_clear_floor/index.html">正式任务无遮挡补测</a><a href="../relative_movement_baseline_20260927/report.json">浏览器观测报告</a><a href="support_motion.json">骨骼测量数据</a></div>
<script>const DATA=__DATA__;
const names={right:'右',up_right:'右上',up:'上',up_left:'左上',left:'左',down_left:'左下',down:'下',down_right:'右下'};
const $=id=>document.getElementById(id);let chosen='03_backward_fire';
function videos(){const page=DATA.capture.pages.find(p=>p.entry===$('entry').value);$('case').replaceChildren(...page.cases.map(c=>new Option(c.label,c.id)));$('case').value=page.cases.some(c=>c.id===chosen)?chosen:page.cases[0].id;clip();}
function clip(){chosen=$('case').value;const page=DATA.capture.pages.find(p=>p.entry===$('entry').value),c=page.cases.find(c=>c.id===chosen),s=c.summary;
$('video').src='../relative_movement_baseline_20260927/'+page.entry+'/'+c.id+'.mp4';$('video').playbackRate=Number($('speed').value);$('caseLabel').textContent=c.label;
$('stats').innerHTML='<span><strong>'+s.loadingFrames+'</strong>加载等待采样</span><span><strong>'+s.directionChanges+'</strong>方向变化</span><span><strong>'+s.observedShots+'</strong>观测到的新弹体</span>';}
function matrix(){const a=DATA.probe.actions.find(a=>a.action===$('action').value),dirs=Object.keys(names);$('matrix').innerHTML='<tr><th>朝向 / 移动</th>'+dirs.map(d=>'<th>'+names[d]+'</th>').join('')+'</tr>'+dirs.map(f=>'<tr><th>'+names[f]+'</th>'+dirs.map(m=>{const p=a.pairs.find(p=>p.facing===f&&p.movement===m),v=p.meanSlipPxPerSecond;return '<td><button data-facing="'+f+'" data-move="'+m+'" style="background:hsl('+(155-Math.min(1,v/630)*150)+',38%,26%)">'+v.toFixed(1)+'</button></td>';}).join('')+'</tr>').join('');
$('matrix').querySelectorAll('button').forEach(b=>b.onclick=()=>{const p=a.pairs.find(p=>p.facing===b.dataset.facing&&p.movement===b.dataset.move);$('cell').textContent='身体朝'+names[p.facing]+'，向'+names[p.movement]+'移动：平均滑移 '+p.meanSlipPxPerSecond.toFixed(2)+'，最大 '+p.maxSlipPxPerSecond.toFixed(2)+' 世界像素/秒；当前循环 '+p.cycleMs.toFixed(1)+' ms。';});$('matrix').querySelector('button[data-facing="right"][data-move="left"]').click();}
$('entry').onchange=videos;$('case').onchange=clip;$('speed').onchange=()=>$('video').playbackRate=Number($('speed').value);$('action').onchange=matrix;videos();matrix();</script></html>'''
payload=json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
(OUT/'index.html').write_text(template.replace('__DATA__',payload),encoding='utf8')
print('RELATIVE_REVIEW_READY',OUT/'index.html')

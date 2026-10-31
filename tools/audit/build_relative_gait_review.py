"""Build a local, production-scale Phaser comparison for the four gait samples."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "references/silverwolf/model3d/relative_gait_v1/index.html"
HTML = r'''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>银狼 · 四类步态对照</title>
<style>
:root{color-scheme:dark;font-family:Inter,"Microsoft YaHei",sans-serif;background:#10151e;color:#e5edf8}*{box-sizing:border-box}body{margin:0}main{max-width:1180px;margin:auto;padding:30px 24px 24px}header{display:flex;align-items:start;justify-content:space-between;gap:20px}.eyebrow{font-size:11px;letter-spacing:2px;color:#79d5cb;margin:0 0 9px}h1{font-size:27px;letter-spacing:1px;margin:0 0 10px;font-weight:600}.intro{font-size:13px;line-height:1.8;color:#a9b9ca;margin:0}.badge{font-size:12px;border:1px solid #365349;border-radius:20px;padding:8px 12px;color:#8cddba;white-space:nowrap}.controls{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:23px 0 14px}button,select{font:inherit;font-size:13px;background:#1a2533;color:#d4e2f3;border:1px solid #354458;border-radius:7px;padding:9px 12px;cursor:pointer}button[aria-pressed="true"]{background:#1d4c49;color:#b8fff1;border-color:#50978c}button:hover,select:hover{border-color:#7b92aa}button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid #9fd9ff;outline-offset:3px}.divider{height:24px;width:1px;background:#364253;margin:0 4px}label{font-size:12px;color:#bac8d8;display:flex;align-items:center;gap:6px}.comparison{border:1px solid #344152;border-radius:12px;overflow:hidden;background:#141d29}.pane-heads{display:grid;grid-template-columns:1fr 1fr;background:#192331}.pane-head{padding:15px 19px;border-bottom:1px solid #344152}.pane-head+.pane-head{border-left:1px solid #344152}.pane-head strong{display:block;font-size:14px;font-weight:600}.pane-head span{display:block;margin-top:5px;font-size:11px;color:#95a6bb}.pane-head:first-child strong{color:#e5bd98}.pane-head:last-child strong{color:#8ddccb}#stage{height:370px;position:relative}canvas{display:block!important}#loading{position:absolute;inset:0;display:grid;place-items:center;color:#bbcadd;background:#141d29;z-index:2}.stats{display:grid;grid-template-columns:1fr 1fr;font:12px ui-monospace,Consolas,monospace;color:#abc2d9;background:#111923}.stats>div{padding:12px 19px;border-top:1px solid #344152}.stats>div+div{border-left:1px solid #344152}.caption{display:flex;justify-content:space-between;gap:15px;flex-wrap:wrap;font-size:12px;color:#a0b2c7;padding:12px 0}.note{margin:10px 0 0;border-left:2px solid #54786f;padding:2px 0 2px 13px;font-size:12px;line-height:1.9;color:#aab9ca}a{color:#9fcbc7;text-decoration:none}a:hover{text-decoration:underline}footer{font-size:12px;margin-top:18px;color:#6e859d;display:flex;gap:18px;flex-wrap:wrap}@media(max-width:600px){main{padding:18px 10px}h1{font-size:21px}.badge{display:none}.pane-head{padding:12px 10px}.pane-head span{line-height:1.6}.stats>div{padding:12px 9px;font-size:10px}.divider{display:none}}
</style></head><body><main>
<header><div><p class="eyebrow">SILVER WOLF / MOVEMENT STUDY 01</p><h1>同一朝向，四类步态</h1><p class="intro">身体始终朝右。对照前进、后退与左右侧移时，双脚是否跟得上地面。</p></div><div class="badge">M1 · 独立动作小样</div></header>
<div class="controls" aria-label="步态与播放控制">
<button data-gait="forward" aria-pressed="false">前进 →</button><button data-gait="backward" aria-pressed="true">后退 ←</button><button data-gait="strafe_left" aria-pressed="false">左侧移 ↑</button><button data-gait="strafe_right" aria-pressed="false">右侧移 ↓</button>
<span class="divider"></span><button id="pause" aria-pressed="false">暂停</button><label>播放速度 <select id="rate"><option value="1">1×</option><option value="0.5">0.5×</option><option value="0.25">0.25×</option></select></label><label><input id="grid" type="checkbox" checked>地面网格</label>
</div>
<section class="comparison" aria-label="新旧动作并排对照"><div class="pane-heads"><div class="pane-head"><strong>现有动作</strong><span>各移动方向均复用朝右前进步态</span></div><div class="pane-head"><strong>新步态小样</strong><span id="gait-label">后退 · 身体朝右，向左移动</span></div></div><div id="stage"><div id="loading">载入本地动作图集…</div></div><div class="stats"><div id="old-stat">—</div><div id="new-stat">—</div></div></section>
<div class="caption"><span id="motion-stat">315 世界像素/秒 · 镜头跟随</span><span>角色为游戏原始显示尺寸 · 无单独缩放</span></div>
<p class="note">两个画面按同样的实际位移滚动地面，步态相位分别由位移与各自步幅计算。慢放同时降低地面与动作速度；暂停同时冻结两者。<br>仅检视朝右、主武器持枪的四个移动方向；这里没有关卡碰撞、射击或动作混合，尚未接入正式游戏。</p>
<footer><a href="contact_sheet.html">固定相位对照</a><a href="README.md">制作说明</a><a href="../../../../docs/M1_BATCH_B_REPORT.md">本批结果</a><a href="sample_manifest.js">小样参数</a><a href="review_check.json">浏览器检查</a><a href="../../../../docs/PROJECT_ROADMAP.md">项目路线图</a></footer>
</main>
<script src="../../../../public/vendor/phaser.min.js"></script>
<script src="../../../../public/assets/data/silverwolf_3d_actions.js"></script>
<script src="sample_manifest.js"></script>
<script>
(()=>{'use strict';
const sample=globalThis.RELATIVE_GAIT_SAMPLE,legacy=globalThis.SILVERWOLF_3D_ACTIONS;
const loading=document.getElementById('loading');
if(!sample||!legacy||!globalThis.Phaser){loading.textContent='小样文件尚未齐备，请稍后重新打开。';return;}
const labels={forward:'前进 · 身体朝右，向右移动',backward:'后退 · 身体朝右，向左移动',strafe_left:'左侧移 · 身体朝右，向上移动',strafe_right:'右侧移 · 身体朝右，向下移动'};
const standard={frameSize:sample.frameSize,displayScale:sample.displayScale,origin:sample.origin};
const clips=Object.fromEntries(Object.entries(sample.clips).map(([name,c])=>[name,{...standard,...c,texture:'sample_'+name}]));
const old={...legacy.clips.run_armed_primary.right,texture:'old_forward',path:'../../../../public/'+legacy.clips.run_armed_primary.right.path};
const assets=[old,...Object.values(clips)];
const state={ready:false,selected:'backward',paused:false,rate:1,grid:true,world:{x:0,y:0},distance:0,oldPhase:0,newPhase:0,deltaMs:0};
const stage=document.getElementById('stage');let scene,width=stage.clientWidth,height=370,density=Math.min(2,Math.max(1,devicePixelRatio||1));
const phaseAdvance=(phase,distance,c)=>(phase+distance/(c.stridePixels||c.locomotion?.stridePixels||sample.speed*c.cycleMs/1000))%1;
function register(s,c){const img=s.textures.get('raw_'+c.texture).getSourceImage(),p=c.packedFrame,cols=c.columns||4,w=p?.width||c.frameSize,h=p?.height||c.frameSize;
 if(img.width!==w*cols||img.height!==h*Math.ceil(c.count/cols))throw Error('图集尺寸与元数据不一致：'+c.path);
 if(p)s.textures.addAtlasJSONArray(c.texture,img,{frames:Array.from({length:c.count},(_,i)=>({filename:String(i),rotated:false,trimmed:true,frame:{x:i%cols*w,y:Math.floor(i/cols)*h,w,h},spriteSourceSize:{x:p.x,y:p.y,w,h},sourceSize:{w:c.frameSize,h:c.frameSize}}))});
 else s.textures.addSpriteSheet(c.texture,img,{frameWidth:c.frameSize,frameHeight:c.frameSize,endFrame:c.count-1});
}
function applyClip(sprite,c,phase){sprite.setTexture(c.texture,String(Math.min(c.count-1,Math.floor(phase*c.count)))).setOrigin(c.origin.x,c.origin.y).setScale(c.displayScale);}
class Review extends Phaser.Scene{
 constructor(){super('relative-gait-review');}
 preload(){this.load.on('loaderror',file=>{loading.textContent='图集加载失败：'+file.src;});for(const c of assets)this.load.image('raw_'+c.texture,c.path);}
 create(){scene=this;try{assets.forEach(c=>register(this,c));}catch(e){loading.textContent=e.message;throw e;}
  this.floor=this.add.graphics();this.oldSprite=this.add.sprite(0,0,old.texture,'0');this.newSprite=this.add.sprite(0,0,clips[state.selected].texture,'0');
  this.marks=this.add.graphics();this.resize();state.ready=true;loading.remove();this.draw();
 }
 resize(){this.cameras.main.setZoom(density).centerOn(width/2,height/2);if(this.oldSprite){this.oldSprite.setPosition(width/4,267);this.newSprite.setPosition(width*3/4,267);}}
 draw(){const g=this.floor;g.clear();g.fillStyle(0x141e2b).fillRect(0,0,width,height);g.fillStyle(0x14212a).fillRect(width/2,0,width/2,height);
  const spacing=48,mod=n=>((n%spacing)+spacing)%spacing;
  if(state.grid){g.lineStyle(1,0x344453,.65);for(let pane=0;pane<2;pane++){const left=pane*width/2,right=(pane+1)*width/2;
   for(let x=left+mod(-state.world.x);x<right;x+=spacing)g.lineBetween(x,0,x,height);
   for(let y=mod(-state.world.y);y<height;y+=spacing)g.lineBetween(left,y,right,y);}}
  g.lineStyle(1,0x526176,.8).lineBetween(width/2,0,width/2,height);
  applyClip(this.oldSprite,old,state.oldPhase);applyClip(this.newSprite,clips[state.selected],state.newPhase);
  const m=this.marks;m.clear();for(let pane=0;pane<2;pane++){const cx=width*(pane?.75:.25),cy=267,move=clips[state.selected].movement;
   m.lineStyle(1,0x829ca7,.55).strokeEllipse(cx,cy,42,14);m.lineBetween(cx-4,cy,cx+4,cy);m.lineBetween(cx,cy-4,cx,cy+4);
   const ax=cx,ay=330,ex=ax+move[0]*33,ey=ay+move[1]*25;m.lineStyle(2,pane?0x77cdb8:0xc2a482,.85).lineBetween(ax,ay,ex,ey);
   const angle=Math.atan2(move[1],move[0]);m.lineBetween(ex,ey,ex-Math.cos(angle-.5)*8,ey-Math.sin(angle-.5)*8);m.lineBetween(ex,ey,ex-Math.cos(angle+.5)*8,ey-Math.sin(angle+.5)*8);}
  document.getElementById('old-stat').textContent=`帧 ${String(Math.floor(state.oldPhase*old.count)+1).padStart(2,'0')}/${old.count} · 相位 ${(state.oldPhase*100).toFixed(1)}%`;
  document.getElementById('new-stat').textContent=`帧 ${String(Math.floor(state.newPhase*clips[state.selected].count)+1).padStart(2,'0')}/${clips[state.selected].count} · 相位 ${(state.newPhase*100).toFixed(1)}%`;
  document.getElementById('motion-stat').textContent=`${sample.speed} 世界像素/秒 × ${state.rate} · 累计位移 ${state.distance.toFixed(1)} px${state.paused?' · 已暂停':' · 镜头跟随'}`;
 }
 update(_time,delta){if(!state.ready)return;state.deltaMs=Math.min(delta,100)*state.rate;if(!state.paused){const c=clips[state.selected],before={...state.world};state.world.x+=c.movement[0]*sample.speed*state.deltaMs/1000;state.world.y+=c.movement[1]*sample.speed*state.deltaMs/1000;const traveled=Math.hypot(state.world.x-before.x,state.world.y-before.y);state.distance+=traveled;state.oldPhase=phaseAdvance(state.oldPhase,traveled,old);state.newPhase=phaseAdvance(state.newPhase,traveled,c);}this.draw();}
}
const game=new Phaser.Game({type:location.protocol==='file:'?Phaser.CANVAS:Phaser.AUTO,parent:stage,width:Math.round(width*density),height:height*density,backgroundColor:'#141e2b',antialias:true,pixelArt:false,scene:Review,loader:{imageLoadType:'HTMLImageElement'},render:{roundPixels:false},scale:{mode:Phaser.Scale.NONE}});
function cssCanvas(){if(game.canvas){game.canvas.style.width=width+'px';game.canvas.style.height=height+'px';}}
game.events.on('ready',cssCanvas);setTimeout(cssCanvas,0);
new ResizeObserver(()=>{width=stage.clientWidth;if(game.canvas&&game.scale){game.scale.resize(Math.round(width*density),height*density);cssCanvas();scene?.resize();}}).observe(stage);
document.querySelectorAll('[data-gait]').forEach(button=>button.addEventListener('click',()=>{state.selected=button.dataset.gait;state.world={x:0,y:0};state.distance=0;state.oldPhase=0;state.newPhase=0;document.querySelectorAll('[data-gait]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));document.getElementById('gait-label').textContent=labels[state.selected];scene?.draw();}));
document.getElementById('pause').addEventListener('click',event=>{state.paused=!state.paused;event.target.textContent=state.paused?'继续播放':'暂停';event.target.setAttribute('aria-pressed',String(state.paused));});
document.getElementById('rate').addEventListener('change',event=>{state.rate=Number(event.target.value);});
document.getElementById('grid').addEventListener('change',event=>{state.grid=event.target.checked;});
window.relativeGaitReview={snapshot:()=>({ ...state,world:{...state.world},density,logicalCanvas:{width,height},renderer:game.renderer?.type,canvas:game.canvas?{width:game.canvas.width,height:game.canvas.height,cssWidth:game.canvas.getBoundingClientRect().width,cssHeight:game.canvas.getBoundingClientRect().height}:null,clips:assets.map(c=>({texture:c.texture,count:c.count,frameSize:c.frameSize,scale:c.displayScale,origin:c.origin,packedFrame:c.packedFrame||null,registered:!!scene?.textures.exists(c.texture),sourceSize:scene?.textures.exists(c.texture)?{width:scene.textures.getFrame(c.texture,'0').realWidth,height:scene.textures.getFrame(c.texture,'0').realHeight}:null})),sprites:scene?.oldSprite?[scene.oldSprite,scene.newSprite].map(s=>({texture:s.texture.key,frame:s.frame.name,scaleX:s.scaleX,scaleY:s.scaleY,originX:s.originX,originY:s.originY,x:s.x,y:s.y})):[]})};
})();
</script></body></html>'''

if __name__ == "__main__":
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(HTML, encoding="utf-8")
    print(OUT)

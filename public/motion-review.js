/* Read-only visual comparison. No gameplay scene, external calls, or source-image edits. */
(async function () {
  const config = globalThis.SILVERWOLF_CONFIG;
  const canvas = document.querySelector('#comparison'), ctx = canvas.getContext('2d');
  const slider = document.querySelector('#phase'), play = document.querySelector('#play');
  const step = document.querySelector('#step'), polish = document.querySelector('#polish');
  let time = 72, playing = false, previous = null, images;
  const low = {...config, blendStrength:0.2, bodyAnimationProfiles:{}};
  const legacy = {...config, blendStrength:0.55, bodyAnimationProfiles:{}};
  const profiles = [
    {label:'旧版 / 55% 叠加', color:'#f0b483', config:legacy, actionId:undefined},
    {label:'备选 / 20% 叠加', color:'#b6b0ff', config:low, actionId:undefined},
    {label:'当前样板 / 无叠加', color:'#8ee6d4', config, actionId:'run_unarmed'},
  ];
  const sources = Array.from({length:6}, (_, i) => {
    const variant = config.frameVariants.run.down_right;
    return `assets/sprites/silverwolf/run/silverwolf_run_down_right_${String(i).padStart(2,'0')}_${variant.version}.png`;
  });
  function samples() {
    return profiles.map(p => SilverWolfBodyAnimation.sample(p.config, 'run', 'down_right', time, config.runCycleMs, p.actionId));
  }
  function draw() {
    const values = samples();
    const size = config.canvasSize, scale = 0.44, width = canvas.width / 3;
    ctx.fillStyle = '#182337'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    profiles.forEach((profile, i) => {
      const left = i * width, x = left + (width - size * scale) / 2, y = 62;
      const sample = values[i];
      ctx.fillStyle = profile.color; ctx.font = 'bold 19px system-ui'; ctx.fillText(profile.label, left + 22, 32);
      ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
      ctx.strokeStyle = '#2c3c54';ctx.lineWidth = 1 / scale;
      for (let g = 0; g <= size; g += 64) {
        ctx.beginPath();ctx.moveTo(g,0);ctx.lineTo(g,size);ctx.moveTo(0,g);ctx.lineTo(size,g);ctx.stroke();
      }
      ctx.save();
      if (polish.checked) {
        const cycle = time / config.runCycleMs * Math.PI * 2;
        const ox = size * config.origin.x, oy = size * config.origin.y;
        ctx.translate(ox,oy);ctx.rotate(Math.sin(cycle)*0.012);
        ctx.scale(1+Math.sin(cycle*2)*0.012,1-Math.sin(cycle*2)*0.01);ctx.translate(-ox,-oy);
      }
      ctx.drawImage(images[sample.frame],0,0);
      if (sample.overlayAlpha > 0) {ctx.globalAlpha=sample.overlayAlpha;ctx.drawImage(images[sample.nextFrame],0,0);}
      ctx.restore();
      ctx.strokeStyle='#c3aa79';ctx.setLineDash([10,10]);ctx.beginPath();ctx.moveTo(0,720);ctx.lineTo(size,720);ctx.stroke();ctx.setLineDash([]);
      const ox=size*config.origin.x,oy=size*config.origin.y;
      ctx.strokeStyle='#8ee6d4';ctx.beginPath();ctx.moveTo(ox-12,oy);ctx.lineTo(ox+12,oy);ctx.moveTo(ox,oy-12);ctx.lineTo(ox,oy+12);ctx.stroke();
      ctx.restore();
      ctx.fillStyle='#cbd7e7';ctx.font='14px system-ui';
      ctx.fillText(`源帧 ${sample.frame} → ${sample.nextFrame} · 叠加 ${(sample.overlayAlpha*100).toFixed(1)}%`,left+22,424);
      if(i){ctx.strokeStyle='#36455c';ctx.beginPath();ctx.moveTo(left,12);ctx.lineTo(left,canvas.height-12);ctx.stroke();}
    });
    slider.value = time;
    document.querySelector('#time').value = `${time.toFixed(2)} ms`;
  }
  function setTime(value) {
    if(!Number.isFinite(value)) throw new Error('Finite phase required');
    time = ((value % config.runCycleMs) + config.runCycleMs) % config.runCycleMs;draw();
  }
  function setPlaying(value) {playing=Boolean(value);previous=null;play.textContent=playing?'暂停':'播放';}
  async function drawIdle() {
    const pose=SilverWolfBodyAnimation.staticPose(config,'idle_unarmed','down_right');
    if(!pose) throw new Error('Missing neutral base configuration');
    const standing=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('站姿加载失败'));img.src=pose.path;});
    const target=document.querySelector('#idle-comparison'),paint=target.getContext('2d'),scale=config.playerScale;
    const registered=SilverWolfBodyAnimation.registration(config,pose);
    const options=[{label:'旧待机 / 跑姿首帧',image:images[0],origin:config.origin},
      {label:'站姿 / 尚未注册',image:standing,origin:config.origin},
      {label:'当前站姿 / 单帧基准',image:standing,origin:registered.origin}];
    paint.fillStyle='#182337';paint.fillRect(0,0,target.width,target.height);
    options.forEach((item,i)=>{
      const x=(i+0.5)*target.width/3,y=244;
      paint.fillStyle='#8ee6d4';paint.font='bold 18px system-ui';paint.fillText(item.label,i*target.width/3+22,31);
      paint.fillStyle='#101827';paint.beginPath();paint.ellipse(x,y+48,58,17,0,0,Math.PI*2);paint.fill();
      paint.drawImage(item.image,x-item.origin.x*768*scale,y-item.origin.y*768*scale,768*scale,768*scale);
      paint.strokeStyle='#6cbbff';paint.lineWidth=1;
      paint.strokeRect(x+(config.bodyCollider.offset.x-config.origin.x*768)*scale,
        y+(config.bodyCollider.offset.y-config.origin.y*768)*scale,config.bodyCollider.width*scale,config.bodyCollider.height*scale);
      paint.strokeStyle='#8ee6d4';paint.beginPath();paint.moveTo(x-5,y);paint.lineTo(x+5,y);paint.moveTo(x,y-5);paint.lineTo(x,y+5);paint.stroke();
      paint.fillStyle='#becde0';paint.font='13px system-ui';paint.fillText(`原点 x=${(item.origin.x*768).toFixed(0)} · alpha=1 · 无叠帧`,i*target.width/3+22,337);
    });
    document.querySelector('#idle-status').textContent='768×768 RGBA 已加载 · 只清理透明杂点并等比缩放 · 原图未裁边 · idle 原点 x=465，碰撞偏移同步 +81 源像素';
    return {texture:pose.texture,source:pose.path,registration:registered,size:[standing.naturalWidth,standing.naturalHeight]};
  }
  try {
    images = await Promise.all(sources.map(src => new Promise((resolve,reject) => {
      const image = new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error(`无法加载 ${src}`));image.src=src;
    })));
    if(images.some(image=>image.naturalWidth!==config.canvasSize||image.naturalHeight!==config.canvasSize)) throw new Error('源画布尺寸与配置不一致');
    images.forEach((image,i)=>{
      const figure=document.createElement('figure'),caption=document.createElement('figcaption');
      image.alt=`右下 run 原始第 ${i} 帧`;caption.textContent=`帧 ${i} · ${i===3?'腿部展开较大':'抬膝跑姿'} · 接触待确认`;
      figure.append(image,caption);document.querySelector('#strip').append(figure);
    });
    play.disabled=false;step.disabled=false;
    play.addEventListener('click',()=>setPlaying(!playing));
    step.addEventListener('click',()=>{setPlaying(false);setTime(time+1000/60);});
    slider.addEventListener('input',()=>{setPlaying(false);setTime(Number(slider.value));});
    polish.addEventListener('change',draw);
    document.addEventListener('visibilitychange',()=>{previous=null;});
    function tick(now){
      if(playing&&!document.hidden&&previous!==null) setTime(time+(now-previous)*Number(document.querySelector('#speed').value));
      previous=now;requestAnimationFrame(tick);
    }
    const idle=await drawIdle();
    globalThis.silverWolfMotionReview={ready:true,idle,setTime,setPlaying,
      setPolish(value){polish.checked=Boolean(value);draw();},
      getState(){return{time,playing,polish:polish.checked,samples:samples(),sources:[...sources],canvasSize:config.canvasSize,scale:0.44};}};
    document.querySelector('#status').textContent='六张 768×768 原图已加载 · 默认暂停在 72 ms · 固定整画布 0.44×，未单独适配轮廓';
    draw();requestAnimationFrame(tick);
  } catch(error){document.querySelector('#status').textContent=error.message;console.error(error);}
})();

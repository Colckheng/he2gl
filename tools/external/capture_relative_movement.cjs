/* M1-01/02 observational baseline: actual CDP keyboard/mouse, unpatched simulation.
 * Only between-case position/camera fixtures are synthetic. No asset-tree snapshot.
 */
const fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto'),{spawn}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const h=require('../harness/capture_silverwolf_baseline.cjs'),q=require('../harness/check_relay_scene.cjs');
const ROOT=path.resolve(__dirname,'../..');
const OUT=path.resolve(process.argv[2]||path.join(ROOT,'references/silverwolf/review/relative_movement_baseline_20260927'));
const RELEASE_PROOF=process.argv.includes('--release-proof'),FIXTURE_Y=RELEASE_PROOF?1380:1200;
const save=(file,value)=>fs.writeFile(file,JSON.stringify(value,null,2)+'\n',{flag:'wx'});
const run=(exe,args)=>new Promise(resolve=>{let error='';const p=spawn(exe,args,{windowsHide:true,stdio:['ignore','ignore','pipe']});p.stderr.on('data',b=>error+=b);p.on('error',e=>resolve({ok:false,error:e.message}));p.on('exit',code=>resolve({ok:code===0,error:code?error.slice(-1500):null}));});
async function record(page,dir){
  await fs.mkdir(dir,{recursive:true});const frames=[];let writes=Promise.resolve();
  const on=f=>{page.send('Page.screencastFrameAck',{sessionId:f.sessionId}).catch(()=>{});
    const file=`${String(frames.length).padStart(5,'0')}.jpg`;frames.push({file,timestamp:f.metadata.timestamp});
    writes=writes.then(()=>fs.writeFile(path.join(dir,file),Buffer.from(f.data,'base64'),{flag:'wx'}));};
  page.on('Page.screencastFrame',on);
  await page.send('Page.startScreencast',{format:'jpeg',quality:90,maxWidth:1280,maxHeight:720,everyNthFrame:3});
  return async()=>{await page.send('Page.stopScreencast');page.off('Page.screencastFrame',on);await writes;
    await save(path.join(dir,'timestamps.json'),frames);
    if(frames.length<2)return {frames:frames.length,ok:false,error:'Less than two captured frames'};
    const lines=['ffconcat version 1.0'];frames.forEach((f,i)=>{lines.push(`file '${f.file}'`);if(i<frames.length-1)lines.push(`duration ${Math.max(.001,frames[i+1].timestamp-f.timestamp).toFixed(6)}`);});
    await fs.writeFile(path.join(dir,'frames.ffconcat'),lines.join('\n')+'\n',{flag:'wx'});
    const video=await run('ffmpeg',['-hide_banner','-loglevel','error','-n','-f','concat','-safe','1','-i',path.join(dir,'frames.ffconcat'),'-fps_mode','vfr','-c:v','libx264','-crf','19','-pix_fmt','yuv420p',path.join(dir,'..',path.basename(dir)+'.mp4')]);
    const duration=frames.at(-1).timestamp-frames[0].timestamp;
    return {...video,frames:frames.length,durationSeconds:duration,meanCaptureFps:(frames.length-1)/duration};};
}
async function installObserver(page,S){
  await h.evaluate(page,`(()=>{const s=${S};window.relativeTrace=[];window.relativeLabel='fixture';window.relativeStage='fixture';window.relativeEvents=[];
    let previous=null;const bullets=new WeakSet();
    for(const type of ['blur','focus'])window.addEventListener(type,()=>relativeEvents.push({type,wall:performance.now(),time:s.simulationTime}));
    document.addEventListener('visibilitychange',()=>relativeEvents.push({type:'visibility',hidden:document.hidden,wall:performance.now(),time:s.simulationTime}));
    s.events.on('postupdate',()=>{const p=s.player,c=s.displayed3D?.clip,b=p.body,cam=s.cameras.main,pt=s.input.activePointer.positionToCamera(cam),pose=s.weaponPose;
      const dx=pt.x-p.x,dy=pt.y-p.y,length=Math.hypot(dx,dy),now=performance.now();
      const newBullets=s.bullets.filter(v=>!bullets.has(v)).map(v=>{bullets.add(v);const speed=Math.hypot(v.vx,v.vy),ux=v.vx/speed,uy=v.vy/speed,tx=pt.x-v.spawn.x,ty=pt.y-v.spawn.y;
        const projection=tx*ux+ty*uy,rayDistance=projection>=0?Math.abs(tx*uy-ty*ux):Math.hypot(tx,ty);
        const gun=pose?{x:pose.muzzle.x-pose.grip.x,y:pose.muzzle.y-pose.grip.y}:null;
        const trail=s.fx.find(f=>f.type==='Line'&&f.geom&&Math.hypot(f.geom.x1-v.spawn.x,f.geom.y1-v.spawn.y)<.01);
        const trailVector=trail?{x:trail.geom.x1-trail.geom.x2,y:trail.geom.y1-trail.geom.y2}:null;
        return {bornAt:v.bornAt,spawn:v.spawn,velocity:{x:v.vx,y:v.vy},pointerAtObservation:pt,forwardProjection:projection,pointToForwardRayDistance:rayDistance,
          trailVector,trailToBulletDegrees:trailVector?Math.atan2(trailVector.x*uy-trailVector.y*ux,trailVector.x*ux+trailVector.y*uy)*180/Math.PI:null,
          gunToBulletDegrees:gun?Math.atan2(gun.x*uy-gun.y*ux,gun.x*ux+gun.y*uy)*180/Math.PI:null};});
      const row={label:relativeLabel,stage:relativeStage,wall:now,time:s.simulationTime,x:p.x,y:p.y,
        actualDelta:previous?{x:p.x-previous.x,y:p.y-previous.y,ms:s.simulationTime-previous.time}:null,
        input:s.readMoveInput(),velocity:{x:b.velocity.x,y:b.velocity.y},pointer:{x:pt.x,y:pt.y,distance:length,vector:length?{x:dx/length,y:dy/length}:null},
        pointerDown:s.input.activePointer.leftButtonDown(),spaceDown:s.keys.space.isDown,hasPointerAim:s.hasPointerAim,
        action:s.activeActionId,direction:s.lastDirection,stance:s.state.stance,texture:p.texture.key,frame:p.frame.name,
        phase:s.locomotionPhase,stride:c?.locomotion?.stridePixels,cycle:c?.cycleMs,desired:s.desired3D?.texture,loading:s.displayed3D?.loading,
        scale:[p.scaleX,p.scaleY],origin:[p.originX,p.originY],rotation:p.rotation,blend:s.playerBlend.alpha,
        stop:s.locomotionStop?{variant:s.locomotionStop.variant,elapsed:s.locomotionStop.elapsed}:null,
        collider:[b.width,b.height],cache:s.ensure3DCache().status(),newBullets,
        muzzle:pose?.muzzle,grip:pose?.grip,weaponAim:pose?.vector,paused:s.mission?.paused||false,
        focus:document.hasFocus(),physicsPaused:s.physics.world.isPaused};
      relativeTrace.push(row);previous=row;
    });})()`);
}
async function pointer(page,S,angle=0,radius=240,type='mouseMoved',held=false){
  const p=await h.evaluate(page,`(()=>{const s=${S},cam=s.cameras.main,rect=s.game.canvas.getBoundingClientRect();
    const wx=s.player.x+Math.cos(${angle})*${radius},wy=s.player.y+Math.sin(${angle})*${radius};
    const point=cam.matrix.transformPoint(wx-cam.scrollX,wy-cam.scrollY);
    const x=rect.left+point.x*rect.width/s.game.scale.gameSize.width,y=rect.top+point.y*rect.height/s.game.scale.gameSize.height;
    return {x,y,target:document.elementFromPoint(x,y)?.tagName};})()`);
  if(type!=='mouseReleased'&&p.target!=='CANVAS')throw new Error('Aim position does not hit canvas: '+JSON.stringify(p));
  delete p.target;
  await page.send('Input.dispatchMouseEvent',{type,...p,button:type==='mouseMoved'?'none':'left',buttons:held?1:0,clickCount:type==='mouseMoved'?0:1});
  return p;
}
async function main(){
  await h.reserveOutput(OUT);
  const report={created:new Date().toISOString(),scope:'M1-01/02; file protocol; real CDP input; no controller, timeline, animation, collision or physics patch.',
    fixture:`Between cases only: body.reset(1300,${FIXTURE_Y}), camera.centerOn, footBefore and locomotionPosition synchronized. Initial stance is default primary. No teleport inside cases. Training help collapsed with actual click. Shared browser helper uses deterministic Math.random seed 7427.`,
    supplementalClearFloorRelease:RELEASE_PROOF,
    capture:'Native CDP every third rendered frame, original timestamps in VFR mp4; not a device performance benchmark.',
    shotObservation:'New surviving bullets observed in postupdate without wrapping fire(). Bullets destroyed in their creation update are not in the sample. Pointer sampled at observation, not independently at exact fire event.',
    sources:[],pages:[]};
  for(const file of ['public/game.js','public/character-3d.js','public/relay-scene.js','public/relay-ui.js','public/assets/data/silverwolf_3d_actions.json']){
    const bytes=await fs.readFile(path.join(ROOT,file));report.sources.push({file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}
  let browser;
  try{browser=await h.launchBrowser();report.browser=browser.executable;
    for(const entry of RELEASE_PROOF?['index']:['training','index']){
      const page=await h.newPage(browser),part={entry,cases:[],errors:page.errors};report.pages.push(part);
      const S=entry==='index'?'neonRelay.getScene()':'silverWolfActionDemo.getScene()';
      const dir=path.join(OUT,entry);await fs.mkdir(dir);
      try{
        await page.send('Page.navigate',{url:pathToFileURL(path.join(ROOT,`public/${entry}.html`)).href});
        await q.wait(page,entry==='index'?'Boolean(window.neonRelay?.getScene()?.ready)':'Boolean(window.silverWolfActionDemo?.getScene()?.player)',30000);
        if(entry==='index')await q.click(page,'relay-primary');
        if(entry==='training')await q.click(page,'guide-toggle');
        await installObserver(page,S);await h.delay(150);
        const fixture=async()=>{for(const k of ['w','a','s','d',' '])await q.key(page,k,false);
          await pointer(page,S,0,240,'mouseReleased');
          await h.evaluate(page,`(()=>{window.relativeLabel='fixture';window.relativeStage='fixture';const s=${S};
            s.player.body.reset(1300,${FIXTURE_Y});s.footBefore={x:1300,y:${FIXTURE_Y}};s.locomotionPosition={x:1300,y:${FIXTURE_Y}};s.cameras.main.centerOn(1300,${FIXTURE_Y});
            document.getElementById('game-root').focus({preventScroll:true});})()`);await h.delay(220);};
        let keys=[],fire=false;
        const set=async(nextKeys,nextFire,angle=0,radius=240)=>{for(const k of keys.filter(k=>!nextKeys.includes(k)))await q.key(page,k,false);
          for(const k of nextKeys.filter(k=>!keys.includes(k)))await q.key(page,k,true);keys=nextKeys;
          await pointer(page,S,angle,radius,nextFire===fire?'mouseMoved':nextFire?'mousePressed':'mouseReleased',nextFire);fire=nextFire;};
        const hold=async(ms,angle=()=>0,radius=()=>240)=>{const start=performance.now();let tick=0;
          while(performance.now()-start<ms){await pointer(page,S,angle(performance.now()-start,tick),radius(tick),'mouseMoved',fire);tick++;await h.delay(55);}};
        const stage=async(name)=>h.evaluate(page,`window.relativeStage=${JSON.stringify(name)}`);
        const perform=async(id,label,fn)=>{if(RELEASE_PROOF&&id!=='09_release_move_fire_held')return;await fixture();keys=[];fire=false;const before=await h.evaluate(page,`${S}.ensure3DCache().status()`);
          await h.evaluate(page,`window.relativeLabel=${JSON.stringify(id)};window.relativeStage='start'`);
          const stop=await record(page,path.join(dir,id));
          try{await fn();
            const shot=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(dir,id+'.png'),Buffer.from(shot.data,'base64'),{flag:'wx'});
            await stage('settle');await set([],false);await hold(260);
          }finally{const video=await stop();part.cases.push({id,label,beforeCache:before,video});console.log(entry,id,JSON.stringify(video));}
        };
        await perform('01_cold_forward_fire','首次向右移动射击，无额外射击预载',async()=>{await stage('moving_fire');await set(['d'],true);await hold(1400);});
        await perform('01b_warm_forward_fire','同输入紧接着重复，用于区分首次加载与动作问题',async()=>{await stage('moving_fire');await set(['d'],true);await hold(1400);});
        await perform('02_forward','瞄准右，向右前进',async()=>{await stage('moving');await set(['d'],false);await hold(1350);});
        await perform('03_backward_fire','瞄准右，向左倒退射击',async()=>{await stage('moving_fire');await set(['a'],true);await hold(1350);});
        await perform('04_left_strafe_fire','瞄准右，向上左侧移射击',async()=>{await stage('moving_fire');await set(['w'],true);await hold(1100);});
        await perform('05_right_strafe_fire','瞄准右，向下右侧移射击',async()=>{await stage('moving_fire');await set(['s'],true);await hold(1000);});
        await perform('06_circular_aim','向右移动，鼠标连续绕身瞄准射击',async()=>{await stage('circle');await set(['d'],true);await hold(1700,t=>t/1700*Math.PI*2);});
        await perform('07_direction_boundary','静止，22.5度方向边界两侧约0.7度往返',async()=>{await stage('jitter');await set([],false,Math.PI/8);await hold(1400,(_,i)=>Math.PI/8+(i%2?1:-1)*.7*Math.PI/180);});
        await perform('08_near_pointer','静止，鼠标在角色注册点左右2px往返并射击',async()=>{await stage('near');await set([],true,0,2);await hold(1300,(_,i)=>i%2?0:Math.PI,()=>2);});
        await perform('09_release_move_fire_held','跑射→松移动键仍按住射击',async()=>{await stage('moving_fire');await set(['d'],true);await hold(750);await stage('release_move');await set([],true);await hold(700);});
        await perform('10_release_fire_move_held','跑射→松射击仍按住移动',async()=>{await stage('moving_fire');await set(['d'],true);await hold(750);await stage('release_fire');await set(['d'],false);await hold(650);});
        if(entry==='index')await perform('11_pause_resume','同时移动射击，Esc暂停，暂停中松键，Esc恢复',async()=>{
          await stage('moving_fire');await set(['d'],true);await hold(450);await stage('paused');await q.tap(page,'Escape');
          await h.delay(200);await set([],false);await h.delay(220);await stage('resumed');await q.tap(page,'Escape');await hold(600);});
        await perform('12_blur_return','同时移动射击，真实切换浏览器目标，外部松键后回到游戏',async()=>{
          await stage('moving_fire');await set(['d'],true);await hold(450);await stage('blurred');
          const other=await h.newPage(browser);await other.send('Page.bringToFront');await h.delay(250);
          for(const k of keys)await q.key(other,k,false);await other.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,x:640,y:360});
          keys=[];fire=false;await h.delay(200);await stage('returned');await page.send('Page.bringToFront');await h.delay(450);
          if(entry==='index'&&await h.evaluate(page,`${S}.mission.paused`)){await stage('resumed');await q.click(page,'relay-primary');await hold(400);}
          await other.send('Page.close');other.close();});
        const trace=await h.evaluate(page,'relativeTrace'),events=await h.evaluate(page,'relativeEvents');
        await save(path.join(dir,'trace.json'),trace);part.events=events;
        for(const c of part.cases){const rows=trace.filter(r=>r.label===c.id),moving=rows.filter(r=>Math.hypot(r.velocity.x,r.velocity.y)>10),shots=rows.flatMap(r=>r.newBullets);
          const changes=rows.reduce((sum,r,i)=>sum+(i&&r.direction!==rows[i-1].direction?1:0),0);
          c.summary={rows:rows.length,actions:[...new Set(rows.map(r=>r.action))],directions:[...new Set(rows.map(r=>r.direction))],directionChanges:changes,
            textures:[...new Set(rows.map(r=>r.texture))],loadingFrames:rows.filter(r=>r.loading).length,
            movingFrames:moving.length,displacement:rows.length?{x:rows.at(-1).x-rows[0].x,y:rows.at(-1).y-rows[0].y}:null,
            observedShots:shots.length,rayMissPx:shots.length?{min:Math.min(...shots.map(s=>s.pointToForwardRayDistance)),max:Math.max(...shots.map(s=>s.pointToForwardRayDistance))}:null,
            trailToBulletMaxDegrees:shots.some(s=>s.trailToBulletDegrees!==null)?Math.max(...shots.filter(s=>s.trailToBulletDegrees!==null).map(s=>Math.abs(s.trailToBulletDegrees))):null,
            scaleConstant:rows.every(r=>r.scale.join(',')===rows[0].scale.join(',')),originConstant:rows.every(r=>r.origin.join(',')===rows[0].origin.join(',')),
            stages:[...new Set(rows.map(r=>r.stage))].map(stage=>{const a=rows.filter(r=>r.stage===stage);return {stage,rows:a.length,firstAction:a[0]?.action,lastAction:a.at(-1)?.action,
              distance:a.reduce((sum,r)=>sum+(r.actualDelta?Math.hypot(r.actualDelta.x,r.actualDelta.y):0),0),shots:a.reduce((sum,r)=>sum+r.newBullets.length,0),paused:a.some(r=>r.paused)};})};
        }
      }catch(e){part.error=e.stack;console.error(e);}finally{await page.send('Page.close').catch(()=>{});page.close();}
    }
  }finally{if(browser){const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close');}catch{}finally{c.close();}if(browser.child.exitCode===null)browser.child.kill();}
    report.toolSuccess=report.pages.length===(RELEASE_PROOF?1:2)&&report.pages.every(p=>!p.error&&p.errors.length===0&&p.cases.every(c=>c.video.ok));
    await save(path.join(OUT,'report.json'),report);
    const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>相对移动实战基线</title><style>body{background:#101823;color:#e6eef8;font:16px system-ui;margin:28px auto;max-width:1100px}section{margin:32px 0}video{width:100%;background:black}h2{font-size:20px}p{color:#b3c4da}nav a{color:#83d7ff;margin-right:18px}</style><h1>相对移动实战基线 · 2026-09-27</h1><p>真实键鼠输入；每段前重置位置，段内无瞬移、时间修改或控制器补丁。已知缺陷作为观察结果保留。点击播放，文件内保留 CDP 原始时间戳；不是设备帧率验收。</p><nav><a href="report.json">汇总报告</a><a href="training/trace.json">训练场逐帧数据</a><a href="index/trace.json">正式任务逐帧数据</a></nav>${report.pages.map(p=>`<h1>${p.entry==='training'?'训练场':'正式任务'}</h1>${p.cases.map(c=>`<section><h2>${c.id} · ${c.label}</h2><video controls preload="none" src="${p.entry}/${c.id}.mp4"></video><p>加载占位 ${c.summary?.loadingFrames??'?'} 帧；${c.summary?.observedShots??'?'} 发弹体；方向切换 ${c.summary?.directionChanges??'?'} 次。</p></section>`).join('')}`).join('')}</html>`;
    await fs.writeFile(path.join(OUT,'index.html'),RELEASE_PROOF?html.replace('<a href="training/trace.json">训练场逐帧数据</a>',''):html,{flag:'wx'});
    console.log(JSON.stringify({out:OUT,toolSuccess:report.toolSuccess,cases:report.pages.map(p=>[p.entry,p.cases.length])}));if(!report.toolSuccess)process.exitCode=1;
  }
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});

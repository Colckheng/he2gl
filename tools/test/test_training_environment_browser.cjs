/* Actual CDP keyboard/mouse checks, plus labelled player/target position fixtures.
 * No controller, simulation clock, collision or damage methods are replaced. */
const fs=require('node:fs/promises'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const h=require('../harness/capture_silverwolf_baseline.cjs'),q=require('../harness/check_relay_scene.cjs');
const ROOT=path.resolve(__dirname,'../..'),S='silverWolfActionDemo.getLiveScene()';
async function main(){
  const out=path.resolve(process.argv[2]||'references/environment/training_v1/review');
  await h.reserveOutput(out);
  const report={scope:'Environment sample, real input with explicit position/target and asset warm-up fixtures',protocols:[]};
  const server=await h.startServer(path.join(ROOT,'public'));let browser;
  try{
    browser=await h.launchBrowser();
    for(const [protocol,url] of [['file',pathToFileURL(path.join(ROOT,'public/training.html')).href],['http',server.url.replace('index.html','training.html')]]){
      const page=await h.newPage(browser),part={protocol,url,checks:[],fixtures:[],errors:page.errors};report.protocols.push(part);
      const check=(id,pass,evidence)=>{part.checks.push({id,pass:!!pass,evidence});if(!pass)throw Error(id);};
      const shot=async name=>{const r=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,`${protocol}_${name}.png`),Buffer.from(r.data,'base64'));};
      const state=()=>h.evaluate(page,`(()=>{const s=${S},p=s.player;return {x:p.x,y:p.y,depth:p.depth,
        footError:Math.abs(p.body.y+p.body.height/2-p.y),centerError:Math.abs(p.body.x+p.body.width/2-p.x),scale:[p.scaleX,p.scaleY],
        time:s.simulationTime,hits:s.hits,action:s.activeActionId,texture:p.texture.key,
        targets:s.targets.map(t=>({x:t.x,y:t.y,hp:t.hp,respawnAt:t.respawnAt})),
        props:s.environmentSprites.map(o=>({id:o.id,depth:o.sprite.depth,scale:o.sprite.scaleX}))};})()`);
      const warp=async(x,y)=>{
        part.fixtures.push({kind:'player-position',x,y});
        await h.evaluate(page,`(()=>{const s=${S};s.player.body.reset(${x},${y});s.player.body.updateFromGameObject();s.footBefore={x:${x},y:${y}};
          s.locomotionPosition={x:${x},y:${y}};s.cameras.main.centerOn(${x}-60,${y}-80);
          document.getElementById('game-root').focus({preventScroll:true});})()`);await h.delay(100);
      };
      const moveFor=async(key,ms)=>{
        const start=(await state()).time;await q.key(page,key,true);
        try{await q.wait(page,`${S}.simulationTime>=${start+ms}`,8000);}finally{await q.key(page,key,false);}
        await h.delay(100);
      };
      const point=async(x,y)=>{
        const screen=await h.evaluate(page,`(()=>{const s=${S},c=s.cameras.main,r=s.game.canvas.getBoundingClientRect();
          const p=c.matrix.transformPoint(${x}-c.scrollX,${y}-c.scrollY);return {x:r.left+p.x*r.width/s.game.scale.gameSize.width,y:r.top+p.y*r.height/s.game.scale.gameSize.height};})()`);
        await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',...screen,button:'none',buttons:0});await h.delay(80);return screen;
      };
      const firing=async(screen,ms)=>{
        const start=(await state()).time;
        await page.send('Input.dispatchMouseEvent',{type:'mousePressed',...screen,button:'left',buttons:1,clickCount:1});
        try{await q.wait(page,`${S}.simulationTime>=${start+ms}`,8000);}finally{
          await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',...screen,button:'left',buttons:0,clickCount:1});}
      };
      const targetAt=async(x,y)=>{
        part.fixtures.push({kind:'target-position',x,y,hp:10});
        await h.evaluate(page,`(()=>{const s=${S};for(const b of s.bullets)b.destroy();s.bullets=[];
          s.targets.forEach((t,i)=>{t.setPosition(i?1900:(${x}),i?1400:(${y}+22));t.hp=10;t.respawnAt=0;});
          window.environmentTrace={shots:[],cover:0};})()`);
      };
      try{
        await page.send('Page.navigate',{url});await q.wait(page,`Boolean(window.silverWolfActionDemo?.getLiveScene()?.environmentReady)`,30000);
        await h.delay(350);await shot('initial');
        const initial=await state();
        check('all_five_blender_modules_loaded',await h.evaluate(page,`Object.values(SILVERWOLF_TRAINING_ASSETS.modules).length===5&&Object.values(SILVERWOLF_TRAINING_ASSETS.modules).every(a=>${S}.textures.exists(a.key))`));
        check('player_uses_fixed_scale_and_foot_registration',initial.footError<1e-6&&initial.centerError<1e-6&&initial.texture.startsWith('sw3d_'),initial);
        check('all_environment_sprites_share_half_scale',initial.props.every(o=>o.scale===.5));
        await h.evaluate(page,`(async()=>{const s=${S};for(const a of ['idle_armed_primary','shoot_stand_primary','run_armed_primary','dash'])
          for(const d of ['up','down','right','up_right'])await s.ensure3DCache().request(SILVERWOLF_3D_ACTIONS.clips[a][d]);
          window.environmentTrace={shots:[],cover:0};
          s.events.on('weaponfire',({shot,trail,flash})=>environmentTrace.shots.push({blocked:!!shot.blockedAt,trail:!!trail,flash:!!flash}));
          s.events.on('combatfeedback',e=>{if(e.kind==='cover')environmentTrace.cover++;});})()`);
        const cover=await h.evaluate(page,`${S}.environmentLayout.objects.find(o=>o.id==='cover-a')`),r=cover.footprint;
        await warp(cover.x,r.y+r.h+105);await moveFor('w',600);
        const blocked=await state();
        check('real_walking_stops_at_cover',blocked.y>=r.y+r.h+20.7&&blocked.y<r.y+r.h+26,blocked);
        await q.key(page,'w',true);await q.tap(page,'Shift');await h.delay(360);await q.key(page,'w',false);
        const dash=await state();check('real_dash_cannot_cross_cover',dash.y>=r.y+r.h+20.7,dash);
        await moveFor('d',450);await moveFor('w',450);
        const around=await state();check('can_walk_around_cover',around.x>r.x+r.w+17&&around.y<r.y+r.h,around);
        await warp(cover.x,r.y-44);await shot('behind_cover');
        const behind=await state();check('player_behind_cover_sorts_below_prop',behind.depth<behind.props.find(o=>o.id==='cover-a').depth,behind);
        await warp(cover.x,r.y+r.h+55);await shot('front_cover');
        const front=await state();check('player_in_front_sorts_above_prop',front.depth>front.props.find(o=>o.id==='cover-a').depth&&JSON.stringify(front.scale)===JSON.stringify(initial.scale),front);
        await warp(r.x-165,r.y+20);await targetAt(r.x+r.w+90,r.y-25);
        let aim=await point(r.x+r.w+90,r.y-25);await firing(aim,600);await h.delay(350);
        const obstructed=await state(),trace=await h.evaluate(page,'environmentTrace');
        check('cover_stops_bullets_before_target',obstructed.targets[0].hp===10&&trace.cover>0&&trace.shots.length>0,{state:obstructed,trace});
        await targetAt(r.x-65,r.y-45);aim=await point(r.x-65,r.y-45);await firing(aim,450);await h.delay(200);
        const clear=await state();check('exposed_target_can_be_hit',clear.targets[0].hp<10,clear);
        await warp(r.x-20,r.y+20);await targetAt(r.x+r.w+90,r.y-25);aim=await point(r.x+r.w+90,r.y-25);await firing(aim,300);
        const close=await h.evaluate(page,'environmentTrace');check('muzzle_cannot_spawn_through_cover',close.shots.some(s=>s.blocked&&!s.trail&&!s.flash),close);
        // Clear target returns at the same location, independent of environment placement.
        await warp(1300,1150);await targetAt(1450,1080);await h.evaluate(page,`${S}.targets[0].hp=1`);
        aim=await point(1450,1080);await firing(aim,100);
        await q.wait(page,`${S}.targets[0].respawnAt>0`,5000);
        const dead=await state();await q.wait(page,`${S}.targets[0].respawnAt===0`,5000);
        const revived=await state();check('target_respawns_at_fixed_station',revived.targets[0].hp===3&&dead.targets[0].x===revived.targets[0].x&&dead.targets[0].y===revived.targets[0].y,{dead,revived});
        await q.click(page,'lab-toggle');await q.click(page,'action-play');
        await q.wait(page,'Boolean(silverWolfActionDemo.getScene().isLab)');
        const frozen=await h.evaluate(page,`${S}.simulationTime`);await h.delay(200);
        check('lab_uses_separate_scene_and_pauses_environment',await h.evaluate(page,`silverWolfActionDemo.getScene()!==${S}&&${S}.simulationTime===${frozen}&&!silverWolfActionDemo.getScene().environmentReady`));
        await q.tap(page,'Escape');await q.wait(page,`silverWolfActionDemo.getScene()===${S}&&${S}.training.phase==='ended'`);
        check('lab_returns_to_environment',await h.evaluate(page,`${S}.environmentReady&&${S}.sys.isVisible()`));
        const spawn=await h.evaluate(page,`${S}.environmentLayout.spawn`);await warp(spawn.x,spawn.y);
        await page.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:2,mobile:false});await h.delay(500);
        const hd=await state();await shot('dpr2');
        check('dpr2_preserves_character_and_environment_scale',JSON.stringify(hd.scale)===JSON.stringify(initial.scale)&&hd.footError<1e-6&&hd.props.every(o=>o.scale===.5),hd);
        check('dpr2_updates_live_text_after_lab_shutdown',await h.evaluate(page,`${S}.actionLabel.style.resolution===2&&${S}.actionLabel.frame.source.resolution===2`));
        await q.click(page,'lab-toggle');await q.click(page,'action-play');
        await q.wait(page,'Boolean(silverWolfActionDemo.getScene().isLab)');
        await page.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1.25,mobile:false});
        await q.wait(page,`${S}.actionLabel.style.resolution===1.25&&silverWolfActionDemo.getScene().actionLabel.style.resolution===1.25`);
        check('resize_updates_paused_live_and_restarted_lab_text',await h.evaluate(page,`${S}.actionLabel.frame.source.resolution===1.25&&silverWolfActionDemo.getScene().actionLabel.frame.source.resolution===1.25`));
        await q.tap(page,'Escape');await q.wait(page,`silverWolfActionDemo.getScene()===${S}`);
        await page.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
        await q.wait(page,`${S}.actionLabel.style.resolution===1`);
        await q.click(page,'training-retry');await q.wait(page,`window.silverWolfActionDemo?.getLiveScene()?.environmentReady&&${S}.training.phase==='running'`);
        const resumed=(await state()).time;await moveFor('d',150);
        check('input_and_rendering_continue_after_repeated_lab_resize',(await state()).time>resumed);
        check('no_browser_errors',page.errors.length===0,page.errors);
      }catch(error){part.failure=error.stack;}
      finally{await page.send('Page.navigate',{url:'about:blank'}).catch(()=>{});page.close();}
    }
  }finally{
    if(browser)browser.child.kill();await server.close();
    report.failed=report.protocols.flatMap(p=>[...p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}:${c.id}`),...(p.failure?[p.failure]:[])]);
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));
  }
  console.log(JSON.stringify({output:out,checks:report.protocols.reduce((n,p)=>n+p.checks.length,0),failed:report.failed}));
  if(report.failed.length)process.exitCode=1;
}
main().catch(error=>{console.error(error);process.exitCode=1;});

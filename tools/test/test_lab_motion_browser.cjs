/* Exercise real lab scenes through file/HTTP; keep fixed-clock and real-render checks distinct. */
const fs=require('node:fs/promises'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const h=require('../harness/capture_silverwolf_baseline.cjs'),ROOT=path.resolve(__dirname,'../..');
async function main(){
  const args=process.argv.slice(2),option=(key,fallback)=>args.includes(key)?args[args.indexOf(key)+1]:fallback;
  const source=path.resolve(ROOT,option('--public-dir','public')),out=path.resolve(ROOT,option('--out',`references/silverwolf/review/travel_${Date.now()}`));
  await h.reserveOutput(out);
  const report={createdAt:new Date().toISOString(),source,sourceHashes:{},protocols:[]};
  for(const file of ['training.html','styles.css','game.js','lab-motion.js','action-lab.js','replay-rules.js','body-animation.js','action-timeline.js','action-rules.js','assets/data/silverwolf_runtime_v1.js'])
    report.sourceHashes[file]=createHash('sha256').update(await fs.readFile(path.join(source,file))).digest('hex');
  await fs.writeFile(path.join(out,'test_runner.cjs'),await fs.readFile(__filename),{flag:'wx'});
  const server=await h.startServer(source);let browser;
  try{
    browser=await h.launchBrowser();
    for(const [protocol,url] of [['file',pathToFileURL(path.join(source,'training.html')).href],['http',new URL('training.html',server.url).href]]){
      const page=await h.newPage(browser),result={protocol,checks:[],errors:page.errors};report.protocols.push(result);
      const evaluate=code=>h.evaluate(page,`(()=>{const api=window.silverWolfActionDemo;${code}})()`);
      const check=(id,pass,evidence)=>{result.checks.push({id,pass:Boolean(pass),evidence});console.log(`${protocol} ${id}: ${pass?'PASS':'FAIL'}`);};
      try{
        await h.navigate(page,url);
        check('default_in_place_and_reset_disabled_in_live',await evaluate(`return api.getPreview().motionMode==='in_place'&&api.getMotion()===null&&document.querySelector('#action-origin').disabled&&api.resetPosition()===false;`));
        const preference=await evaluate(`const live=api.getLiveScene(),before=JSON.stringify(SilverWolfReplay.sample(live));
          document.querySelector('#action-motion').value='travel';document.querySelector('#action-motion').dispatchEvent(new Event('change'));
          return api.getScene()===live&&api.getPreview().motionMode==='travel'&&JSON.stringify(SilverWolfReplay.sample(live))===before;`);
        check('live_mode_selection_changes_preference_only',preference);
        await evaluate(`const live=api.getLiveScene();live.fire('up');live.beginAction('charged_shot_primary');
          window.liveTravelBefore=JSON.stringify({sample:SilverWolfReplay.sample(live),clock:live.simulationTime,camera:[live.cameras.main.scrollX,live.cameras.main.scrollY],velocity:[live.player.body.velocity.x,live.player.body.velocity.y]});
          api.runAction('run_unarmed');api.setDirection('right');
          window.selectMotion=(id='run_unarmed',direction='right')=>{api.runAction(id);api.setDirection(direction);const s=api.getScene();s.replaying=true;s.previewPaused=true;api.resetPosition();return s;};
          window.tickMotion=dt=>{const s=api.getScene();s.previewStepMs=dt;s.update(0,0);};
          window.motionSnapshot=()=>{const s=api.getScene();return {sample:SilverWolfReplay.sample(s),motion:api.getMotion(),camera:[s.cameras.main.scrollX,s.cameras.main.scrollY],body:[s.player.body.x,s.player.body.y,s.player.body.width,s.player.body.height],clock:s.simulationTime};};
          selectMotion();return true;`);
        const allDirections=await evaluate(`const rows=[];for(const direction of RUNTIME.directions){selectMotion('run_unarmed',direction);for(let i=0;i<60;i++)tickMotion(1000/60);rows.push({direction,...api.getMotion()});}return rows;`);
        check('run_315_world_pixels_in_one_second_all_eight_directions',allDirections.every(row=>Math.abs(row.distance-315)<1e-7&&Math.abs(Math.hypot(row.displacement.x,row.displacement.y)-315)<1e-7),allDirections);
        const slow=await evaluate(`const s=selectMotion();s.previewPaused=false;
          document.querySelector('#action-speed').value='0.25';document.querySelector('#action-speed').dispatchEvent(new Event('change'));
          for(let i=0;i<60;i++)s.update(0,1000/60);s.previewPaused=true;
          const a={elapsed:s.previewElapsed,distance:api.getMotion().distance};api.step();s.update(0,9999);return {a,after:api.getMotion().distance,stepElapsed:s.previewElapsed-a.elapsed};`);
        check('quarter_speed_scales_time_and_distance',Math.abs(slow.a.elapsed-250)<1e-7&&Math.abs(slow.a.distance-78.75)<1e-7,slow);
        check('step_is_one_sixtieth_not_multiplied_by_speed',Math.abs(slow.after-slow.a.distance-5.25)<1e-7&&Math.abs(slow.stepElapsed-1000/60)<1e-7,slow);
        const dash=await evaluate(`const rows=[];for(const [id,ms] of [['dash',250],['melee_dash_slash',420]]){selectMotion(id);tickMotion(ms-1);const before=api.getMotion().distance;tickMotion(2);const end=api.getMotion().distance;tickMotion(1000);rows.push({id,ms,before,end,later:api.getMotion().distance,completed:api.getScene().previewCompleted});}return rows;`);
        check('dash_and_melee_dash_stop_at_configured_end',dash.every(row=>Math.abs(row.before-(row.ms-1)*.86)<1e-7&&Math.abs(row.end-row.ms*.86)<1e-7&&row.end===row.later&&row.completed),dash);
        const held=await evaluate(`const rows=[];for(const [id,ms] of [['dash',250],['melee_dash_slash',420]]){const s=selectMotion(id);tickMotion(ms);const phase=s.runPhase,texture=s.player.texture.key;tickMotion(1000);rows.push({id,phase,after:s.runPhase,textureSame:texture===s.player.texture.key,fx:s.fx.length,status:document.querySelector('#motion-status').textContent});}return rows;`);
        check('completed_travel_dash_holds_body_and_stops_spawning_ghosts',held.every(row=>row.phase===row.after&&row.textureSame&&row.fx===0&&row.status.includes('动作结束')),held);
        const frozen=await evaluate(`selectMotion('dash');tickMotion(100);const s=api.getScene();s.fire('right');s.hitTarget(s.targets[0],s.targets[0].x,s.targets[0].y);s.update(0,0);window.travelPaused=motionSnapshot();return travelPaused;`);
        await h.delay(350);
        check('pause_freezes_world_pose_camera_motion_and_effects',JSON.stringify(frozen)===JSON.stringify(await evaluate('return motionSnapshot();')),frozen);
        check('physics_world_stays_paused_no_double_integration',await evaluate('const s=api.getScene();return s.physics.world.isPaused&&s.player.body.velocity.x===0&&s.player.body.velocity.y===0;'));
        const transitions=await evaluate(`const s=selectMotion();tickMotion(500);const position={x:s.player.x,y:s.player.y},distance=api.getMotion().distance;
          api.runAction('idle_unarmed');s.replaying=true;s.previewPaused=true;tickMotion(500);const idle={x:s.player.x,y:s.player.y,distance:api.getMotion().distance};
          api.runAction('run_unarmed');api.setDirection('down');s.previewPaused=true;tickMotion(500);return {position,distance,idle,end:api.getMotion()};`);
        check('action_switch_keeps_position_and_idle_stops',transitions.position.x===transitions.idle.x&&transitions.position.y===transitions.idle.y&&transitions.idle.distance===transitions.distance,transitions);
        check('direction_switch_extends_actual_path_without_reset',Math.abs(transitions.end.distance-315)<1e-7&&Math.abs(transitions.end.displacement.x-157.5)<1e-7&&Math.abs(transitions.end.displacement.y-157.5)<1e-7,transitions.end);
        const reset=await evaluate(`const s=api.getScene();s.fire('right');const hp=s.targets[0].hp;const before=s.actionInstanceId;
          document.querySelector('#action-origin').click();return {motion:api.getMotion(),elapsed:s.previewElapsed,paused:s.previewPaused,fx:s.fx.length,bullets:s.bullets.length,instanceDelta:s.actionInstanceId-before,hpSame:hp===s.targets[0].hp,auto:s.autoPreview};`);
        check('reset_button_restarts_once_clears_transients_and_keeps_pause',reset.motion.distance===0&&reset.motion.position.x===1300&&reset.motion.position.y===900&&reset.elapsed===0&&reset.paused&&reset.fx===0&&reset.bullets===0&&reset.instanceDelta===1&&reset.hpSame&&!reset.auto,reset);
        const mode=await evaluate(`const s=api.getScene();tickMotion(100);document.querySelector('#action-motion').value='in_place';document.querySelector('#action-motion').dispatchEvent(new Event('change'));
          tickMotion(1000);const value={motion:api.getMotion(),elapsed:s.previewElapsed,paused:s.previewPaused};api.setMotionMode('travel');return value;`);
        check('mode_switch_returns_to_origin_and_in_place_never_moves',mode.motion.mode==='in_place'&&mode.motion.distance===0&&mode.motion.position.x===1300&&mode.motion.position.y===900&&mode.paused&&mode.elapsed===1000,mode);
        check('unknown_mode_has_no_side_effects',await evaluate(`const before=JSON.stringify(motionSnapshot());return api.setMotionMode('bad')===false&&before===JSON.stringify(motionSnapshot());`));
        const boundary=await evaluate(`selectMotion('run_unarmed','down_right');tickMotion(10000);const a=api.getMotion();tickMotion(10000);const b=api.getMotion();api.setDirection('up');tickMotion(100);return {a,b,away:api.getMotion(),bounds:SilverWolfLabMotion.bounds(RUNTIME)};`);
        check('world_boundary_stops_no_wrap_or_extra_distance',boundary.a.blocked&&Math.abs(boundary.a.position.y-boundary.bounds.maxY)<1e-7&&boundary.a.distance===boundary.b.distance&&boundary.a.position.x===boundary.b.position.x,boundary);
        check('can_leave_boundary_in_another_direction',!boundary.away.blocked&&Math.abs(boundary.away.distance-boundary.b.distance-31.5)<1e-7,boundary.away);
        const history=await evaluate(`selectMotion();for(let i=0;i<300;i++){api.setDirection(i%2?'left':'right');tickMotion(1000/60);}return api.getMotion();`);
        check('trace_is_bounded_but_distance_is_not_truncated',history.tracePoints===240&&history.traceTruncated&&Math.abs(history.distance-1575)<1e-7&&Math.abs(history.displacement.x)<1e-7,history);
        const hit=await evaluate(`const s=selectMotion('melee_dash_slash');s.targets.forEach(t=>t.setPosition(0,0));const x=s.player.x,y=s.player.y;
          s.player.x=x+860*.2;s.eventProgress=200/420;s.updateWeaponRig('right',true,false,200,'melee_dash_slash',directionToVector('right'));
          const origin=s.weaponPose.rigPoints.slashCenter;s.targets[0].setPosition(origin.x+30,origin.y);s.targets[0].hp=3;s.player.x=x;s.eventProgress=null;
          const original=s.meleeAttack;let sampled=null;s.meleeAttack=function(direction,instance,event){sampled={phase:event.phaseMs,x:this.player.x,y:this.player.y};return original.call(this,direction,instance,event);};
          try{tickMotion(600);return {sampled,end:{x:s.player.x,y:s.player.y},start:{x,y},hp:s.targets[0].hp,hits:s.actionEvents.filter(e=>e.type==='hit'&&e.instanceId===s.previewTimeline.instanceId).length};}finally{s.meleeAttack=original;}`);
        check('coarse_dash_melee_event_samples_along_path_not_at_end',hit.sampled.phase===200&&Math.abs(hit.sampled.x-hit.start.x-172)<1e-7&&Math.abs(hit.end.x-hit.start.x-361.2)<1e-7&&hit.hp===2&&hit.hits===1,hit);
        const attachments=await evaluate(`const s=selectMotion('shoot_run_primary','down_right');tickMotion(1000/60);const p=s.weaponPose,w=s.weaponSprite;
          const dx=(p.weapon.muzzle.x-p.weapon.grip.x)*w.scaleX,dy=(p.weapon.muzzle.y-p.weapon.grip.y)*w.scaleY;
          return {blendDistance:Math.hypot(s.playerBlend.x-s.player.x,s.playerBlend.y-s.player.y),shadow:[s.playerShadow.x-s.player.x,s.playerShadow.y-s.player.y],
            muzzleError:Math.hypot(w.x+dx*Math.cos(w.rotation)-dy*Math.sin(w.rotation)-p.muzzle.x,w.y+dx*Math.sin(w.rotation)+dy*Math.cos(w.rotation)-p.muzzle.y),bullet:s.bullets[0]?.spawn,muzzle:p.muzzle};`);
        check('body_shadow_and_muzzle_move_with_player',attachments.blendDistance===0&&attachments.shadow[0]===0&&attachments.shadow[1]===48&&attachments.muzzleError<1e-7&&Math.hypot(attachments.bullet.x-attachments.muzzle.x,attachments.bullet.y-attachments.muzzle.y)<1e-7,attachments);
        const liveSafe=await evaluate(`const live=api.getLiveScene();const after=JSON.stringify({sample:SilverWolfReplay.sample(live),clock:live.simulationTime,camera:[live.cameras.main.scrollX,live.cameras.main.scrollY],velocity:[live.player.body.velocity.x,live.player.body.velocity.y]});api.stop();
          return {same:after===liveTravelBefore,returned:api.getScene()===live,active:live.sys.isActive(),originDisabled:document.querySelector('#action-origin').disabled};`);
        check('travel_and_reset_leave_live_pose_lock_camera_and_effects_unchanged',liveSafe.same&&liveSafe.returned&&liveSafe.active&&liveSafe.originDisabled,liveSafe);
        const script={version:1,seed:7427,motionMode:'travel',steps:[{actionId:'run_unarmed',direction:'right',frames:60},{actionId:'dash',direction:'down_right',frames:30},{actionId:'idle_unarmed',direction:'down_right',frames:30}]};
        const traces=await evaluate(`const script=${JSON.stringify(script)},a=api.replay(script),b=api.replay(script);return {a,b};`);
        check('travel_replay_is_repeatable_and_exports_model',JSON.stringify(traces.a)===JSON.stringify(traces.b)&&traces.a.frames.length===120&&traces.a.motionMode==='travel'&&traces.a.movementModel==='lab-linear-v1'&&Math.abs(traces.a.frames.at(-1).motion.distance-530)<1e-6,{last:traces.a.frames.at(-1),frames:traces.a.frames.length});
        await fs.writeFile(path.join(out,`${protocol}_travel_replay.json`),JSON.stringify(traces.a,null,2),{flag:'wx'});
        check('invalid_replay_mode_rejected_before_scene_changes',await evaluate(`const s=api.getScene(),before=JSON.stringify(motionSnapshot());let failed=false;try{api.replay({...${JSON.stringify(script)},motionMode:'teleport'});}catch{failed=true;}return failed&&api.getScene()===s&&before===JSON.stringify(motionSnapshot());`));
        const legacy=await evaluate(`api.setMotionMode('travel');const script=${JSON.stringify(script)};delete script.motionMode;const replay=api.replay(script);return {mode:replay.motionMode,allStill:replay.frames.every(frame=>frame.player.x===1300&&frame.player.y===900&&frame.motion.distance===0)};`);
        check('legacy_replay_defaults_in_place_despite_panel_preference',legacy.mode==='in_place'&&legacy.allStill,legacy);
        const realtime=await evaluate(`api.setMotionMode('travel');const s=selectMotion();s.replaying=false;s.previewSpeed=.25;s.previewPaused=false;window.realTravelStart={time:s.previewElapsed,x:s.player.x};return true;`);
        await h.delay(300);
        const real=await evaluate(`api.pause();const s=api.getScene();window.realTravelPaused=motionSnapshot();return {elapsed:s.previewElapsed-realTravelStart.time,distance:s.player.x-realTravelStart.x};`);
        check('real_render_loop_moves_by_scaled_simulation_time',realtime&&real.elapsed>0&&Math.abs(real.distance-real.elapsed*.315)<1e-6,real);
        await h.delay(150);
        const realPaused=await evaluate('return {before:realTravelPaused,after:motionSnapshot()};');
        check('real_pause_stops_camera_and_position',JSON.stringify(realPaused.before)===JSON.stringify(realPaused.after),realPaused);
        await evaluate(`document.querySelector('#action-step').click();return true;`);await h.delay(100);
        check('real_step_button_moves_exactly_5_25_pixels_once',await evaluate('return Math.abs(api.getMotion().distance-realTravelPaused.motion.distance-5.25)<1e-6;'));
        await evaluate(`selectMotion('run_unarmed','right');tickMotion(800);return true;`);
        const screenshot=await page.send('Page.captureScreenshot',{format:'png'});
        await fs.writeFile(path.join(out,`${protocol}_travel_paused.png`),Buffer.from(screenshot.data,'base64'),{flag:'wx'});
        const reentry=await evaluate(`for(let i=0;i<6;i++){api.stop();api.runAction('run_unarmed');api.pause();}const s=api.getScene();const count=s.actionInstanceId;document.querySelector('#action-origin').click();
          return {scenes:api.getLiveScene().game.scene.scenes.length,mode:api.getMotion().mode,distance:api.getMotion().distance,instances:s.actionInstanceId-count,options:document.querySelector('#action-motion').options.length};`);
        check('reentry_keeps_preference_resets_position_and_binds_reset_once',reentry.scenes===2&&reentry.mode==='travel'&&reentry.distance===0&&reentry.instances===1&&reentry.options===2,reentry);
        await evaluate(`api.stop();window.oldTravelApi=api;api.getLiveScene().scene.restart();return true;`);
        for(let i=0;i<100;i++){
          await h.delay(50);
          if(await h.evaluate(page,'Boolean(window.silverWolfActionDemo&&silverWolfActionDemo!==oldTravelApi&&silverWolfActionDemo.getLiveScene().player)'))break;
        }
        check('live_restart_resets_mode_and_keeps_two_scenes',await evaluate(`return api!==oldTravelApi&&api.getPreview().motionMode==='in_place'&&api.getLiveScene().game.scene.scenes.length===2&&document.querySelector('#action-motion').options.length===2;`));
        const restart=await evaluate(`const live=api.getLiveScene(),liveCamera=live.cameras.main;const cameraUnchanged=liveCamera.roundPixels&&liveCamera._follow===live.player;
          api.runAction('run_unarmed');api.setDirection('right');api.pause();const s=api.getScene(),before=s.actionInstanceId;
          document.querySelector('#action-motion').value='travel';document.querySelector('#action-motion').dispatchEvent(new Event('change'));
          const resetOnce=s.actionInstanceId-before===1;document.querySelector('#action-step').click();return {cameraUnchanged,resetOnce};`);
        check('mode_change_listener_not_duplicated_after_restart',restart.resetOnce,restart);
        await h.delay(100);
        check('restarted_step_moves_once_and_live_camera_is_unchanged',restart.cameraUnchanged&&await evaluate('return Math.abs(api.getMotion().distance-5.25)<1e-7;'));
        check('no_browser_errors',page.errors.length===0,page.errors);
      }catch(error){check('unexpected_error',false,error.stack);}finally{page.close();}
    }
  }finally{
    await server.close();if(browser){const control=h.connect(browser.ws);try{await control.opened;await control.send('Browser.close');}catch{}finally{control.close();}await h.delay(200);if(browser.child.exitCode===null)browser.child.kill();}
    report.summary={checks:report.protocols.flatMap(p=>p.checks).length,failed:report.protocols.flatMap(p=>p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}:${c.id}`))};
    if(report.protocols.length!==2)report.summary.failed.push('protocols_incomplete');
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2),{flag:'wx'});console.log(JSON.stringify(report.summary,null,2));if(report.summary.failed.length)process.exitCode=1;
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});

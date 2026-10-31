/* Fixed-clock integration tests against the actual scene, in an isolated Chromium. */
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const h=require('../harness/capture_silverwolf_baseline.cjs');
const ROOT=path.resolve(__dirname,'../..');
async function main() {
  const args=process.argv.slice(2),option=(key,fallback)=>args.includes(key)?args[args.indexOf(key)+1]:fallback;
  const source=path.resolve(ROOT,option('--public-dir','public'));
  const out=path.resolve(ROOT,option('--out',`references/silverwolf/review/events_${Date.now()}`));
  await h.reserveOutput(out);
  await fs.writeFile(path.join(out,'test_runner.cjs'),await fs.readFile(__filename),{flag:'wx'});
  const report={createdAt:new Date().toISOString(),source,sourceHashes:{},protocols:[],
    testScriptSha256:createHash('sha256').update(await fs.readFile(__filename)).digest('hex')};
  for(const file of ['training.html','styles.css','game.js','body-animation.js','lab-motion.js','action-timeline.js','action-rules.js','action-lab.js','replay-rules.js','assets/data/silverwolf_runtime_v1.js','assets/sprites/silverwolf/idle/silverwolf_idle_down_right_00_v1.png'])
    report.sourceHashes[file]=createHash('sha256').update(await fs.readFile(path.join(source,file))).digest('hex');
  const server=await h.startServer(source);let browser;
  try {
    browser=await h.launchBrowser();
    for(const [protocol,url] of [['file',pathToFileURL(path.join(source,'training.html')).href],['http',new URL('training.html',server.url).href]]) {
      const page=await h.newPage(browser), result={protocol,checks:[],errors:page.errors};report.protocols.push(result);
      const evaluate=code=>h.evaluate(page,`(() => {const api=window.silverWolfActionDemo;const s=api.getLiveScene();
        const tick=dt=>s.update(0,dt);const effects=()=>s.actionEvents.filter(e=>['fire','hit','complete','cancel','revive'].includes(e.type));${code}})()`);
      const check=(id,pass,evidence)=>{result.checks.push({id,pass:Boolean(pass),evidence});console.log(`${protocol} ${id}: ${pass?'PASS':'FAIL'}`);};
      const reset=async()=>{
        await h.navigate(page,url);
        await evaluate(`s.game.scene.pause('combat-preview');s.physics.world.pause();s.replaying=true;
          s.hasPointerAim=false;s.lastDirection='right';s.simulationTime=0;s.idlePhase=0;s.runPhase=0;
          s.nextShotAt=0;s.targets.forEach(t=>{t.setPosition(0,0);t.hp=50;});tick(0);return true;`);
      };
      const place=`const origin=s.weaponPose.rigPoints.slashCenter;s.targets[0].setPosition(origin.x+40,origin.y);`;
      try {
        for(const boundary of [799,800,801]) {
          await reset();
          const row=await evaluate(`s.beginAction('charged_shot_primary');s.simulationTime=${boundary};
            const accepted=s.beginAction('hit_light');tick(1000);return {accepted,events:effects(),
            shots:s.actionEvents.filter(e=>e.type==='fire').length};`);
          const names=row.events.filter(e=>e.actionId==='charged_shot_primary').map(e=>e.type);
          check(`charge_hit_boundary_${boundary}`,row.accepted&&row.shots===(boundary<800?0:1)&&
            JSON.stringify(names)===JSON.stringify(boundary<800?['cancel']:['fire','complete']),row);
        }
        await reset();
        const switched=await evaluate(`s.beginAction('charged_shot_primary');tick(799);
          const rejected=!s.selectWeapon(1);s.lastDirection='up';s.eventProgress=1;
          s.updateWeaponRig('up',false,false,800,'charged_shot_primary',{x:0,y:-1});
          const expected={...s.weaponPose.muzzle};s.eventProgress=null;s.simulationTime=800;
          const accepted=s.selectWeapon(1),bullet=s.bullets[0];
          return {rejected,accepted,weapon:s.currentWeaponId,bullet:{weapon:bullet.weaponId,spawn:bullet.spawn,vx:bullet.vx,vy:bullet.vy},
            error:Math.hypot(bullet.spawn.x-expected.x,bullet.spawn.y-expected.y),events:effects()};`);
        check('charge_completes_before_same_tick_weapon_switch',switched.rejected&&switched.accepted&&switched.weapon==='tactical_pistol'&&switched.bullet.weapon==='compact_rifle',switched);
        check('charge_uses_current_aim_and_refreshed_old_weapon_muzzle',switched.error<1e-8&&Math.abs(switched.bullet.vx)<1e-8&&switched.bullet.vy<0,switched);
        await reset();
        const dead=await evaluate(`s.beginAction('death');tick(900);const terminal=s.isDead&&s.hp===0&&s.actionLock===null;
          const rejected=!s.selectWeapon(1);s.beginAction('revive');tick(719);const protectedState=s.isDead&&!s.selectWeapon(1);
          tick(1);tick(1000);const alive=!s.isDead&&s.hp===100&&s.actionLock===null;
          s.hp=70;const rejectsAlive=!s.beginAction('revive');return {terminal,rejected,protectedState,alive,rejectsAlive,hp:s.hp,events:effects()};`);
        check('death_completes_without_unlocking_dead_player',dead.terminal&&dead.rejected,dead);
        check('revive_restores_control_once_at_configured_time',dead.protectedState&&dead.alive&&dead.events.filter(e=>e.type==='revive').length===1,dead);
        check('alive_player_cannot_restart_revive_to_heal',dead.rejectsAlive&&dead.hp===70,dead);

        await reset();
        const melee=await evaluate(`s.beginAction('melee_slash_1');tick(0);${place}
          tick(89);const early=s.hits;tick(1);const first=s.hits;
          s.targets[0].setPosition(origin.x+40,origin.y);tick(30);const repeated=s.hits;
          s.targets[1].setPosition(origin.x+50,origin.y);tick(10);const entrant=s.hits;
          const visible=s.slashOverlay.commandBuffer.length>0;
          tick(59);s.targets[2].setPosition(origin.x+55,origin.y);tick(1);const closed=s.hits;
          tick(120);return {early,first,repeated,entrant,closed,visible,finished:s.hits,
            hidden:s.slashOverlay.commandBuffer.length===0,events:effects()};`);
        check('melee_has_startup_active_window_and_recovery',melee.early===0&&melee.first===1&&melee.closed===2&&melee.finished===2,melee);
        check('melee_deduplicates_targets_but_allows_new_entrants',melee.repeated===1&&melee.entrant===2,melee);
        check('slash_visual_uses_the_same_active_window',melee.visible&&melee.hidden,melee);
        for(const at of [89,90,120]) {
          await reset();
          const cancelled=await evaluate(`s.beginAction('melee_slash_1');tick(0);${place}
            tick(${at});const before=s.hits;s.beginAction('hit_heavy');s.targets[1].setPosition(origin.x+50,origin.y);
            tick(500);return {before,after:s.hits,events:effects()};`);
          check(`melee_interrupt_${at}_suppresses_future_hits`,cancelled.before===(at<90?0:1)&&cancelled.after===cancelled.before&&
            cancelled.events.filter(e=>e.actionId==='melee_slash_1'&&e.type==='cancel').length===1&&
            !cancelled.events.some(e=>e.actionId==='melee_slash_1'&&e.type==='complete'),cancelled);
        }
        await reset();
        const coarse=await evaluate(`s.beginAction('melee_slash_1');tick(0);${place}tick(500);tick(500);return {hits:s.hits,events:effects()};`);
        check('coarse_frame_does_not_skip_or_duplicate_melee_window',coarse.hits===1&&coarse.events.filter(e=>e.type==='complete').length===1,coarse);
        await reset();
        const held=await evaluate(`s.applyStance('melee');s.keys.space.isDown=true;tick(1);tick(0);${place}
          tick(89);const early=s.hits;tick(1);tick(20);const first=s.hits;tick(200);tick(90);
          return {early,first,second:s.hits,instances:s.actionInstanceId,events:effects()};`);
        check('held_melee_uses_full_action_cycles',held.early===0&&held.first===1&&held.second===2&&held.instances===2,held);
        await reset();
        const combo=await evaluate(`s.beginAction('hit_heavy');s.keys.f._justDown=true;tick(0);const rejected=s.meleeCombo;
          tick(390);s.keys.f._justDown=true;tick(0);return {rejected,accepted:s.meleeCombo,action:s.actionLock?.id};`);
        check('rejected_combo_input_does_not_advance_sequence',combo.rejected===0&&combo.accepted===1&&combo.action==='melee_slash_1',combo);

        await reset();
        const equivalent=await evaluate(`s.beginAction('melee_slash_1');tick(0);${place}
          for(const dt of [89,1,30,70,120])tick(dt);
          const select=events=>events.filter(e=>['hit','complete','melee_open','melee_close'].includes(e.type)).map(e=>({type:e.type,phaseMs:e.phaseMs}));
          const live=select(s.actionEvents);api.setDirection('right');api.runAction('melee_slash_1');const p=api.getScene();
          p.replaying=true;p.previewPaused=true;p.targets.forEach(t=>{t.setPosition(0,0);t.hp=50;});p.update(0,0);
          const o=p.weaponPose.rigPoints.slashCenter;p.targets[0].setPosition(o.x+40,o.y);
          for(const dt of [89,1,30,70,120]){p.previewStepMs=dt;p.update(0,0);}
          return {live,preview:select(p.actionEvents)};`);
        check('preview_and_live_share_event_phases',JSON.stringify(equivalent.live)===JSON.stringify(equivalent.preview),equivalent);
        await evaluate(`api.runAction('melee_slash_1');const p=api.getScene();p.replaying=true;p.previewPaused=true;p.previewStepMs=130;p.update(0,0);return true;`);
        const screenshot=await page.send('Page.captureScreenshot',{format:'png'});
        await fs.writeFile(path.join(out,`${protocol}_melee_active.png`),Buffer.from(screenshot.data,'base64'),{flag:'wx'});
        const paused=await evaluate(`api.runAction('charged_shot_primary');const p=api.getScene();p.replaying=true;p.previewPaused=true;
          p.previewStepMs=799;p.update(0,0);const before=p.actionEvents.length;p.update(0,0);
          const stable=before===p.actionEvents.length;p.previewStepMs=1;p.update(0,0);p.update(0,0);
          const shots=p.actionEvents.filter(e=>e.type==='fire').length;return {stable,shots};`);
        check('paused_charge_fires_only_after_step_crosses_event',paused.stable&&paused.shots===1,paused);
        check('logic_sampling_does_not_inflate_render_fps',await evaluate(`const p=api.getScene();const before=p.lastFrameAt;
          for(let i=0;i<100;i++)p.update(0,0);return p.lastFrameAt===before;`));
        const stopped=await evaluate(`api.runAction('charged_shot_primary');const p=api.getScene(),id=p.previewTimeline.instanceId;
          api.stop();return p.actionEvents.filter(e=>e.instanceId===id);`);
        check('leaving_preview_cancels_pending_event_once',stopped.filter(e=>e.type==='cancel').length===1&&!stopped.some(e=>e.type==='fire'),stopped);
        const bounded=await evaluate(`for(let i=0;i<300;i++)api.runAction('charged_shot_primary');
          const p=api.getScene();return {length:p.actionEvents.length,sequence:p.actionEventId};`);
        check('event_history_is_bounded',bounded.length===256&&bounded.sequence>256,bounded);
        check('no_browser_errors',page.errors.length===0,page.errors);
      } finally {page.close();}
    }
  } catch(error) {report.error=error.stack;process.exitCode=1;}
  finally {
    await server.close();
    if(browser){const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close');}catch{}finally{c.close();}
      await h.delay(200);if(browser.child.exitCode===null)browser.child.kill();}
    report.summary={checks:report.protocols.flatMap(p=>p.checks).length,
      failed:report.protocols.flatMap(p=>p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}:${c.id}`))};
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2),{flag:'wx'});
    console.log(JSON.stringify({out,...report.summary,error:report.error},null,2));
    if(report.summary.failed.length)process.exitCode=1;
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});

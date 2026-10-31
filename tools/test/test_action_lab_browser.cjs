/* Local isolated-Chromium integration checks. Never overwrites a prior report. */
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {createHash} = require('node:crypto');
const h = require('../harness/capture_silverwolf_baseline.cjs');
const ROOT = path.resolve(__dirname,'../..');
const API = 'window.silverWolfActionDemo';
async function main() {
  const args=process.argv.slice(2);
  const option=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback;
  const out=path.resolve(ROOT,option('--out',`references/silverwolf/review/lab_${Date.now()}`));
  const source=path.resolve(ROOT,option('--public-dir','public'));
  await h.reserveOutput(out);
  await fs.writeFile(path.join(out,'test_runner.cjs'),await fs.readFile(__filename),{flag:'wx'});
  const sourceHashes={};
  for(const file of ['training.html','styles.css','game.js','body-animation.js','lab-motion.js','action-lab.js','action-rules.js','action-timeline.js','replay-rules.js','assets/data/silverwolf_runtime_v1.js','assets/sprites/silverwolf/idle/silverwolf_idle_down_right_00_v1.png'])
    sourceHashes[file]=createHash('sha256').update(await fs.readFile(path.join(source,file))).digest('hex');
  const report={createdAt:new Date().toISOString(),source,sourceHashes,
    testScriptSha256:createHash('sha256').update(await fs.readFile(__filename)).digest('hex'),protocols:[]};
  const server=await h.startServer(source);
  let browser;
  try {
    browser=await h.launchBrowser();
    for(const [protocol,url] of [['file',pathToFileURL(path.join(source,'training.html')).href],['http',new URL('training.html',server.url).href]]) {
      const page=await h.newPage(browser);
      const result={protocol,checks:[],errors:page.errors};report.protocols.push(result);
      const evaluate=expression=>h.evaluate(page,`(() => {const api=${API};const live=api.getLiveScene();${expression}})()`);
      const waitUntil=async expression=>{
        for(let attempt=0;attempt<120;attempt++) {
          if(await evaluate(`return ${expression};`)) return true;
          await h.delay(50);
        }
        return false;
      };
      const check=(id,pass,evidence)=>{result.checks.push({id,pass:Boolean(pass),evidence});console.log(`${protocol} ${id}: ${pass?'PASS':'FAIL'}`);};
      const snapshot=`s => ({sample:SilverWolfReplay.sample(s),state:{...s.state},lock:s.actionLock?{...s.actionLock}:null,
        clock:s.simulationTime,shotAt:s.nextShotAt,actionPhase:s.actionPhase,idlePhase:s.idlePhase,
        attackPhase:s.attackPhase,slashTime:s.slashTime,recoilTime:s.recoilTime,dead:s.isDead,
        camera:{x:s.cameras.main.scrollX,y:s.cameras.main.scrollY,zoom:s.cameras.main.zoom},
        targetPulses:s.targets.map(t=>t.hitPulse||0),
        velocity:{x:s.player.body.velocity.x,y:s.player.body.velocity.y}})`;
      try {
        await h.navigate(page,url);
        const renderListeners=await evaluate(`return live.game.events.listenerCount('postrender');`);
        await evaluate(`window.labSnapshot=${snapshot};
          live.fire('up');live.bullets[0].life=10000;live.bullets[0].vx=0;live.bullets[0].vy=-10;
          live.hitTarget(live.targets[0],live.targets[0].x,live.targets[0].y);live.addAfterimage();
          live.beginAction('charged_shot_primary');window.liveBefore=labSnapshot(live);
          api.runAction('shoot_stand_primary');api.setDirection('right');return true;`);
        await h.delay(100);
        await evaluate(`const s=api.getScene();const m=s.weaponPose.muzzle;
          s.targets[0].setPosition(m.x+65,m.y);s.targets[0].hp=3;return true;`);
        await h.delay(400);
        const frozen=await evaluate(`return {same:JSON.stringify(liveBefore)===JSON.stringify(labSnapshot(live)),
          paused:live.sys.isPaused(),labHits:api.getScene().hits,liveHits:live.hits,
          disjoint:api.getScene().targets.every(t=>!live.targets.includes(t))};`);
        check('attacks_use_separate_targets_and_stats',frozen.labHits>0&&frozen.disjoint,frozen);
        check('live_world_and_action_timers_frozen',frozen.same&&frozen.paused,frozen);
        const restored=await evaluate(`api.stop();return {same:JSON.stringify(liveBefore)===JSON.stringify(labSnapshot(live)),
          active:api.getScene()===live,paused:live.sys.isPaused()};`);
        check('live_restores_inflight_projectile_fx_and_lock',restored.same&&restored.active&&!restored.paused,restored);
        check('charged_action_continues_after_return',await waitUntil('live.actionLock===null'),
          await evaluate(`return {clock:live.simulationTime,lock:live.actionLock};`));

        await evaluate(`api.runAction('dash');return true;`);await h.delay(100);
        await evaluate(`const s=api.getScene();s.fire('right');s.hitTarget(s.targets[0],s.targets[0].x,s.targets[0].y);
          api.pause();window.labBefore=labSnapshot(s);window.labRenderBefore=s.lastFrameAt;return true;`);
        await h.delay(350);
        const paused=await evaluate(`return {before:labBefore,after:labSnapshot(api.getScene())};`);
        check('pause_freezes_bullets_targets_hit_pulse_and_ghosts',JSON.stringify(paused.before)===JSON.stringify(paused.after),paused);
        check('render_counter_advances_while_preview_clock_paused',await evaluate(`const s=api.getScene();
          return s.lastFrameAt>labRenderBefore&&s.measuredFps>0&&s.simulationTime===labBefore.clock;`));
        await evaluate(`api.step();return true;`);await h.delay(100);
        const stepped=await evaluate(`return api.getScene().previewElapsed-labBefore.sample.elapsedMs;`);
        check('step_advances_exactly_one_sixtieth',Math.abs(stepped-1000/60)<0.00001,stepped);
        const shot=await page.send('Page.captureScreenshot',{format:'png'});
        await fs.writeFile(path.join(out,`${protocol}_isolated_paused.png`),Buffer.from(shot.data,'base64'),{flag:'wx'});
        await evaluate(`api.stop();live.beginAction('death');window.deathBefore=labSnapshot(live);api.runAction('revive');return true;`);
        await h.delay(900);
        check('preview_revive_cannot_revive_live_player',await evaluate(`const same=JSON.stringify(deathBefore)===JSON.stringify(labSnapshot(live));api.stop();return same&&live.isDead&&live.hp===0;`));
        await evaluate(`live.beginAction('revive');window.reviveBefore=labSnapshot(live);api.runAction('death');return true;`);
        await h.delay(900);
        check('live_revive_lock_retains_remaining_time',await evaluate(`const same=JSON.stringify(reviveBefore)===JSON.stringify(labSnapshot(live));api.stop();return same&&live.actionLock.id==='revive';`));
        check('live_revive_finishes_once_after_return',await waitUntil('!live.isDead&&live.hp===100&&live.actionLock===null'));

        const script={version:1,seed:7427,steps:[{actionId:'shoot_stand_primary',direction:'right',frames:60},
          {actionId:'dash',direction:'down_right',frames:40},{actionId:'melee_slash_1',direction:'down',frames:30}]};
        const traces=await evaluate(`window.replayBefore=labSnapshot(live);const script=${JSON.stringify(script)};
          const a=api.replay(script), b=api.replay(script);
          return {a,b,liveSame:JSON.stringify(replayBefore)===JSON.stringify(labSnapshot(live))};`);
        const same=JSON.stringify(traces.a)===JSON.stringify(traces.b);
        check('seeded_replay_is_identical_for_all_samples',same,{frames:traces.a.frames.length});
        check('replay_leaves_live_world_unchanged',traces.liveSame);
        await fs.writeFile(path.join(out,`${protocol}_replay.json`),JSON.stringify(traces.a,null,2),{flag:'wx'});
        const invalid=await evaluate(`const s=api.getScene(),before=JSON.stringify(labSnapshot(s));let rejected=false;
          try{api.replay({version:1,seed:0,steps:[{actionId:'bad',direction:'down',frames:1}]});}catch{rejected=true;}
          return rejected&&api.getScene()===s&&before===JSON.stringify(labSnapshot(s));`);
        check('invalid_replay_is_rejected_before_mutation',invalid);
        const repeated=await evaluate(`for(let i=0;i<12;i++){api.stop();api.runAction('run_unarmed');}api.pause();
          return {scenes:live.game.scene.scenes.length,directions:document.querySelector('#action-direction').options.length,
          paused:api.getScene().previewPaused};`);
        check('repeated_entry_has_two_scenes_and_eight_directions',repeated.scenes===2&&repeated.directions===8&&repeated.paused,repeated);
        await evaluate(`document.querySelector('#action-step').click();return true;`);await h.delay(80);
        check('step_button_is_bound_once',await evaluate(`return Math.abs(api.getScene().previewElapsed-1000/60)<0.001;`));
        await evaluate(`api.stop();return true;`);

        for(const action of ['reload_primary','dash']) {
          await evaluate(`live.beginAction(${JSON.stringify(action)});window.lockBefore=labSnapshot(live);api.runAction('run_unarmed');return true;`);
          await h.delay(450);
          check(`${action}_survives_preview`,await evaluate(`const same=JSON.stringify(lockBefore)===JSON.stringify(labSnapshot(live));api.stop();return same&&live.actionLock?.id===${JSON.stringify(action)};`));
          await waitUntil('live.actionLock===null');
        }
        await evaluate(`api.runAction('run_unarmed');document.querySelector('#action-select').focus();return true;`);
        for(const key of ['r','k','2']) {
          const code=key==='2'?'Digit2':`Key${key.toUpperCase()}`;
          const vk=key.toUpperCase().charCodeAt(0);
          await page.send('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode:vk});
          await page.send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:vk});
        }
        await evaluate(`api.stop();return true;`);await h.delay(100);
        const focusState=await evaluate(`return {dead:live.isDead,lock:live.actionLock,weapon:live.currentWeaponId};`);
        check('panel_keys_do_not_leak_on_live_return',!focusState.dead&&focusState.lock===null&&focusState.weapon==='compact_rifle',focusState);
        const auto=await evaluate(`api.runAction('ultimate_loop');const s=api.getScene();s.previewSpeed=0.25;
          s.autoPreview=true;s.autoPreviewAt=s.simulationTime+1860;
          for(let i=0;i<120;i++)s.update(0,1000/60);
          const value={action:s.previewActionId,elapsed:s.previewElapsed};api.stop();return value;`);
        check('slow_auto_uses_simulation_not_wall_time',auto.action==='ultimate_loop'&&Math.abs(auto.elapsed-500)<0.001,auto);

        for(let i=0;i<3;i++) {
          await evaluate(`window.oldLabApi=api;live.scene.restart();return true;`);
          for(let attempt=0;attempt<60;attempt++) {
            await h.delay(50);
            if(await h.evaluate(page,`Boolean(${API} && ${API}!==window.oldLabApi && ${API}.getLiveScene().player)`))break;
          }
        }
        check('live_scene_restart_cleans_up_controls',await evaluate(`return document.querySelector('#action-direction').options.length===8&&live.game.scene.scenes.length===2;`));
        await evaluate(`api.runAction('run_unarmed');api.pause();document.querySelector('#action-step').click();return true;`);await h.delay(80);
        check('restart_does_not_duplicate_step_listener',await evaluate(`const ok=Math.abs(api.getScene().previewElapsed-1000/60)<0.001;api.stop();return ok;`));
        check('restart_cleans_render_measurement_listener',await evaluate(`return live.game.events.listenerCount('postrender')===${renderListeners};`));
        check('no_browser_errors',page.errors.length===0,page.errors);
      } finally {page.close();}
    }
  } catch(error) {report.error=error.stack;process.exitCode=1;}
  finally {
    await server.close();
    if(browser){const control=h.connect(browser.ws);try{await control.opened;await control.send('Browser.close');}catch{}finally{control.close();}
      await h.delay(200);if(browser.child.exitCode===null)browser.child.kill();}
    report.summary={checks:report.protocols.flatMap(p=>p.checks).length,
      failed:report.protocols.flatMap(p=>p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}:${c.id}`))};
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2),{flag:'wx'});
    console.log(JSON.stringify({out,...report.summary,error:report.error},null,2));
    if(report.summary.failed.length)process.exitCode=1;
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});

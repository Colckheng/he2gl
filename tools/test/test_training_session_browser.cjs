/* Real CDP keys/buttons; explicit target/player positions and asset preload fixtures. */
const fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
const h=require('../harness/capture_silverwolf_baseline.cjs'),q=require('../harness/check_relay_scene.cjs');
const ROOT=path.resolve(__dirname,'../..'),S='silverWolfActionDemo.getLiveScene()';
async function main(){
  const out=path.resolve(process.argv[2]);await h.reserveOutput(out);
  const report={scope:'CDP real keys and buttons; labelled position/preload fixtures; blur uses a synthetic window event, not OS switching',protocols:[]};
  const server=await h.startServer(path.join(ROOT,'public'));let browser;
  try{
    browser=await h.launchBrowser();
    for(const [protocol,url] of [['file',pathToFileURL(path.join(ROOT,'public/training.html')).href],['http',server.url.replace('index.html','training.html')]]){
      const page=await h.newPage(browser),p={protocol,checks:[],errors:page.errors};report.protocols.push(p);
      const evaljs=code=>h.evaluate(page,code);
      const check=(id,pass,evidence)=>{p.checks.push({id,pass:!!pass,evidence});if(!pass)throw Error(id);};
      const state=()=>evaljs(`(()=>{const s=${S};return {round:{...s.training},time:s.simulationTime,hp:s.hp,dead:s.isDead,x:s.player.x,y:s.player.y,dash:s.dashReadyAt,action:s.actionLock?.id,stance:s.state.stance,bullets:s.bullets.map(b=>({x:b.x,y:b.y,life:b.life})),targets:s.targets.map(t=>({x:t.x,y:t.y,hp:t.hp,respawnAt:t.respawnAt})),events:s.actionEvents};})()`);
      const wait=code=>q.wait(page,code,10000);
      const focus=()=>evaljs("document.getElementById('game-root').focus()");
      const restart=async()=>{const g=await evaljs(`${S}.loadGeneration`);await q.click(page,'training-retry');await wait(`window.silverWolfActionDemo?.getLiveScene()?.environmentReady&&${S}.loadGeneration>${g}`);await focus();};
      const screenshot=async name=>{const r=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,`${protocol}_${name}.png`),Buffer.from(r.data,'base64'));};
      try{
        await page.send('Page.navigate',{url});await wait(`Boolean(window.silverWolfActionDemo?.getLiveScene()?.environmentReady)`);
        await evaljs(`(async()=>{const s=${S};for(const a of ['dash','hit_light','reload_primary','melee_slash_1','switch_to_secondary','shoot_stand_primary'])for(const d of ['down','right'])await s.ensure3DCache().request(SILVERWOLF_3D_ACTIONS.clips[a][d]);})()`);
        await focus();
        await q.key(page,'d',true);await h.delay(80);await q.tap(page,'Shift');
        await wait(`${S}.dashReadyAt>0`);await q.key(page,'d',false);
        const first=await state();
        check('dash_uses_movement_and_shared_cooldown',await evaljs(`${S}.dashVector.x===1&&${S}.dashVector.y===0&&SilverWolfRules.combat.dashCooldownMs===1400`));
        await h.delay(280);await q.tap(page,'Shift');
        check('early_second_dash_rejected',(await state()).dash===first.dash);
        await wait(`${S}.simulationTime>=${first.dash}`);await q.tap(page,'Shift');
        check('dash_available_after_cooldown',(await state()).dash>first.dash);
        await q.tap(page,'Escape');const paused=await state();await h.delay(250);await q.tap(page,'Shift');await q.tap(page,'2');
        const still=await state();check('pause_freezes_world_cooldown_and_rejects_inputs',paused.round.phase==='paused'&&paused.time===still.time&&paused.dash===still.dash&&paused.stance===still.stance,{paused,still});
        await screenshot('paused');await q.click(page,'training-pause');await wait(`${S}.training.phase==='running'&&${S}.simulationTime>${paused.time}`);
        check('resume_does_not_replay_paused_keys',(await state()).stance==='primary');
        await restart();
        await q.key(page,' ',true);await wait(`${S}.training.shots>0`);
        await q.tap(page,'r');await wait(`${S}.actionLock?.id==='reload_primary'`);
        await q.key(page,' ',false);let before=await state();
        await q.tap(page,'Shift');check('reload_rejects_dash',(await state()).action==='reload_primary');
        await q.tap(page,'h');await wait(`${S}.actionLock?.id==='hit_light'`);
        check('hit_cancels_reload_and_blocks_held_fire',(await state()).round.shots===before.round.shots);
        await q.tap(page,'2');check('hit_rejects_weapon_switch',(await state()).stance==='primary');
        await wait(`!${S}.actionLock`);await h.delay(100);
        check('rejected_switch_is_not_buffered',(await state()).stance==='primary');
        await q.tap(page,'f');await wait(`${S}.actionLock?.id==='melee_slash_1'`);
        await q.tap(page,'1');check('melee_rejects_switch',(await state()).stance==='melee');
        await q.tap(page,'h');await wait(`${S}.actionLock?.id==='hit_light'`);
        const events=(await state()).events;
        check('interrupted_melee_has_one_cancel',events.filter(e=>e.actionId==='melee_slash_1'&&e.type==='cancel').length===1,events);
        await restart();
        // Isolated exposed target, away from the HUD and physical obstacles.
        await evaljs(`(()=>{const s=${S};s.player.body.reset(1300,1150);s.footBefore={x:1300,y:1150};s.locomotionPosition={x:1300,y:1150};s.targets.forEach((t,i)=>{t.setPosition(i?1800:1450,i?1380:1102);t.hp=i?3:1;t.respawnAt=0;});s.cameras.main.centerOn(1240,1070);window.shotLives=[];s.events.on('weaponfire',e=>shotLives.push(e.bullet.life));})()`);
        await h.delay(150);
        const point=await evaljs(`(()=>{const s=${S},c=s.cameras.main,r=s.game.canvas.getBoundingClientRect(),p=c.matrix.transformPoint(1450-c.scrollX,1080-c.scrollY);return {x:r.left+p.x*r.width/s.game.scale.gameSize.width,y:r.top+p.y*r.height/s.game.scale.gameSize.height};})()`);
        await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point,button:'none',buttons:0});
        await page.send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',buttons:1,clickCount:1});
        await wait(`${S}.training.kills===1`);
        await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',buttons:0,clickCount:1});
        const scored=await state();check('projectile_hit_and_kill_count_once',scored.round.hits===1&&scored.round.shots>=1&&scored.round.kills===1,scored.round);
        check('projectile_lifetime_matches_mission',await evaljs('shotLives.length>0&&shotLives.every(n=>n===950)'));
        await q.click(page,'training-pause');const frozen=await state();await h.delay(350);
        check('pause_freezes_flying_bullets_and_target_respawn',JSON.stringify(await state())===JSON.stringify(frozen));
        await q.click(page,'training-end');const ended=await state();await h.delay(200);await q.tap(page,' ');
        check('end_freezes_score_and_rejects_fire',JSON.stringify((await state()).round)===JSON.stringify(ended.round)&&ended.round.phase==='ended');
        await screenshot('result');await restart();
        const reset=await state(),spawn=await evaljs(`${S}.environmentLayout.spawn`);
        check('retry_resets_player_cooldowns_projectiles_targets_and_score',reset.hp===100&&!reset.dead&&reset.dash===0&&!reset.action&&reset.bullets.length===0&&reset.round.shots===0&&reset.round.hits===0&&reset.round.kills===0&&reset.x===spawn.x&&reset.y===spawn.y&&reset.targets.every(t=>t.hp===3&&!t.respawnAt),reset);
        await evaljs("window.dispatchEvent(new Event('blur'))");
        check('blur_pauses_and_requires_explicit_resume',(await state()).round.phase==='paused');
        await evaljs("window.dispatchEvent(new Event('focus'))");await h.delay(120);
        check('focus_does_not_auto_resume',(await state()).round.phase==='paused');
        await q.click(page,'training-pause');
        await q.click(page,'lab-toggle');await q.click(page,'action-play');await wait('silverWolfActionDemo.getScene().isLab');
        check('lab_ends_scored_round',(await state()).round.phase==='ended');
        const labScore=(await state()).round;await h.delay(150);
        check('lab_does_not_change_live_score',JSON.stringify((await state()).round)===JSON.stringify(labScore));
        await q.tap(page,'Escape');await wait(`silverWolfActionDemo.getScene()===${S}`);await restart();await restart();
        await q.click(page,'training-pause');check('repeated_restarts_do_not_duplicate_ui_listeners',(await state()).round.phase==='paused');
        await q.click(page,'training-pause');await q.key(page,'d',true);const x=(await state()).x;await h.delay(180);await q.key(page,'d',false);
        check('movement_works_after_restarts',(await state()).x>x);
        await screenshot('running');check('no_browser_errors',p.errors.length===0,p.errors);
      }catch(error){p.failure=error.stack;}
      finally{await page.send('Page.navigate',{url:'about:blank'}).catch(()=>{});page.close();}
    }
  }finally{
    if(browser)browser.child.kill();await server.close();
    report.failed=report.protocols.flatMap(p=>[...p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}:${c.id}`),...(p.failure?[p.failure]:[])]);
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));
  }
  console.log(JSON.stringify({out,checks:report.protocols.reduce((n,p)=>n+p.checks.length,0),failed:report.failed}));if(report.failed.length)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});

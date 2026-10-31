/* Full unaccelerated 60-second rounds in both protocols. Real CDP input, no state/clock fixtures. */
const fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
const h=require('../harness/capture_silverwolf_baseline.cjs'),q=require('../harness/check_relay_scene.cjs');
const ROOT=path.resolve(__dirname,'../..'),S='silverWolfActionDemo.getLiveScene()';
async function main(){
  const out=path.resolve(process.argv[2]);await h.reserveOutput(out);
  const report={scope:'Unaccelerated full 60-second challenge per protocol, real buttons and keys; read-only event observer, no game-state or clock fixtures',protocols:[]};
  const server=await h.startServer(path.join(ROOT,'public'));let browser;
  try{
    browser=await h.launchBrowser();
    for(const [protocol,url] of [['file',pathToFileURL(path.join(ROOT,'public/training.html')).href],['http',server.url.replace('index.html','training.html')]]){
      const page=await h.newPage(browser),p={protocol,checks:[],errors:page.errors};report.protocols.push(p);
      const E=code=>h.evaluate(page,code),wait=(code,ms=10000)=>q.wait(page,code,ms);
      const check=(id,pass,evidence)=>{p.checks.push({id,pass:!!pass,evidence});if(!pass)throw Error(id);};
      const state=()=>E(`(()=>{const s=${S};return {round:{...s.training},time:s.simulationTime,x:s.player.x,y:s.player.y,hp:s.hp,stance:s.state.stance,action:s.actionLock?.id,dash:s.dashReadyAt,bullets:s.bullets.map(b=>({x:b.x,y:b.y,life:b.life})),targets:s.targets.map(t=>({x:t.x,y:t.y,hp:t.hp,respawnAt:t.respawnAt}))};})()`);
      const switchMode=async(id,mode)=>{const g=await E(`${S}.loadGeneration`);await q.click(page,id);await wait(`window.silverWolfActionDemo?.getLiveScene()?.environmentReady&&${S}.loadGeneration>${g}&&${S}.training.mode==='${mode}'`);};
      const shot=async name=>{const r=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,`${protocol}_${name}.png`),Buffer.from(r.data,'base64'));};
      try{
        await page.send('Page.navigate',{url});await wait('Boolean(window.silverWolfActionDemo?.getLiveScene()?.environmentReady)');
        await switchMode('training-challenge','challenge');let initial=await state();
        await shot('briefing');check('challenge_opens_frozen_briefing',initial.round.phase==='briefing'&&initial.round.elapsed===0&&initial.round.shots===0);
        await q.key(page,'d',true);await q.key(page,' ',true);await h.delay(150);await q.key(page,'d',false);await q.key(page,' ',false);
        check('briefing_ignores_combat',JSON.stringify(await state())===JSON.stringify(initial));
        await q.click(page,'training-start');await wait(`${S}.training.phase==='countdown'`);await h.delay(250);
        await q.tap(page,'Escape');const pausedCountdown=await state();await h.delay(200);
        check('escape_pauses_countdown',pausedCountdown.round.phase==='paused'&&pausedCountdown.round.resumePhase==='countdown'&&JSON.stringify(await state())===JSON.stringify(pausedCountdown));
        await q.click(page,'training-pause');await wait(`${S}.training.phase==='running'`);
        check('countdown_resumes_without_consuming_challenge_time',(await state()).round.elapsed<150);
        for(const key of ['2','3','q','r','f','h','j','k','c','v','x'])await q.tap(page,key);
        const restricted=await state();check('challenge_restricts_weapon_and_demo_keys',restricted.hp===100&&restricted.stance==='primary'&&!restricted.action&&restricted.round.shots===0,restricted);
        await q.key(page,'d',true);await q.tap(page,'Shift');await q.key(page,'d',false);
        check('movement_and_dash_available',(await state()).dash>0&&(await state()).x>initial.x);
        await q.click(page,'training-end');check('manual_end_is_not_completion',(await state()).round.reason==='manual');
        await switchMode('training-retry','challenge');const retry=await state();
        check('retry_restores_same_layout_and_start',retry.round.phase==='briefing'&&retry.x===initial.x&&retry.y===initial.y&&retry.dash===0&&retry.bullets.length===0&&JSON.stringify(retry.targets)===JSON.stringify(initial.targets),retry);
        await q.click(page,'training-start');await wait(`${S}.training.phase==='running'`);
        const beginWall=Date.now();
        // Observe late-round projectiles without changing gameplay.
        await E(`(()=>{const s=${S};window.challengeTrace={shots:0,lastFlying:null};s.events.on('weaponfire',()=>challengeTrace.shots++);s.events.on('postupdate',()=>{if(s.training.phase==='running'&&s.training.elapsed>59000&&s.bullets.length)challengeTrace.lastFlying={elapsed:s.training.elapsed,bullets:s.bullets.length};});})()`);
        const point=await E(`(()=>{const s=${S},t=s.targets[1],c=s.cameras.main,r=s.game.canvas.getBoundingClientRect(),p=c.matrix.transformPoint(t.x-c.scrollX,t.y-22-c.scrollY);return {x:r.left+p.x*r.width/s.game.scale.gameSize.width,y:r.top+p.y*r.height/s.game.scale.gameSize.height};})()`);
        await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point,button:'none',buttons:0});
        await page.send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',buttons:1,clickCount:1});
        await wait(`${S}.training.kills>0`);await q.tap(page,'Escape');
        const paused=await state();await h.delay(350);
        check('pause_freezes_score_timer_and_projectiles',paused.round.phase==='paused'&&JSON.stringify(await state())===JSON.stringify(paused));
        await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',buttons:0,clickCount:1});
        await q.click(page,'training-pause');await h.delay(100);
        check('resume_does_not_replay_held_fire',(await state()).round.shots===paused.round.shots);
        await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point,button:'none',buttons:0});
        await page.send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',buttons:1,clickCount:1});
        console.log(`${protocol}: full 60-second round running`);
        await wait(`${S}.training.elapsed>=30000`,45000);await shot('mid_round');
        console.log(`${protocol}: 30-second midpoint reached`);
        await wait(`${S}.training.phase==='ended'`,45000);
        const finished=await state(),trace=await E('challengeTrace');p.roundWallMs=Date.now()-beginWall;
        check('full_round_ends_exactly_at_60_seconds',finished.round.reason==='timeout'&&finished.round.elapsed===60000&&p.roundWallMs>=59000,{round:finished.round,wallMs:p.roundWallMs});
        check('real_fire_scored_hits_and_kills',finished.round.shots>0&&finished.round.hits>0&&finished.round.kills>0&&finished.round.hits<=finished.round.shots,finished.round);
        check('every_kill_requires_three_hits_after_respawn',finished.round.kills>=2&&finished.round.kills*3<=finished.round.hits&&finished.targets.every(t=>t.hp>=0),finished.round);
        check('late_round_had_live_projectiles',trace.lastFlying?.elapsed>59000,trace);
        await h.delay(1200);await q.tap(page,' ');await q.tap(page,'Shift');
        check('deadline_freezes_inflight_bullets_and_rejects_late_scoring',JSON.stringify(await state())===JSON.stringify(finished));
        await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',buttons:0,clickCount:1});
        await shot('completed');check('completion_is_visible',await E("document.getElementById('training-phase').textContent==='挑战完成'&&document.getElementById('training-stats').textContent.includes('剩余 0 秒')"));
        await switchMode('training-retry','challenge');check('completed_retry_clears_score',(await state()).round.shots===0&&(await state()).round.phase==='briefing');
        await q.click(page,'training-start');await wait(`${S}.training.phase==='running'`);
        await q.click(page,'lab-toggle');await q.click(page,'action-play');await wait('silverWolfActionDemo.getScene().isLab');
        check('laboratory_aborts_challenge',(await state()).round.reason==='lab');
        await q.tap(page,'Escape');await wait(`silverWolfActionDemo.getScene()===${S}`);
        await switchMode('training-free','free');await q.tap(page,'2');await wait(`${S}.state.stance==='secondary'`);
        check('free_mode_restores_demo_controls',(await state()).round.phase==='running'&&(await state()).round.duration===0);
        check('no_browser_errors',p.errors.length===0,p.errors);
      }catch(e){p.failure=e.stack;}
      finally{await page.send('Page.navigate',{url:'about:blank'}).catch(()=>{});page.close();}
    }
  }finally{if(browser)browser.child.kill();await server.close();
    report.failed=report.protocols.flatMap(p=>[...p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}:${c.id}`),...(p.failure?[p.failure]:[])]);
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));}
  console.log(JSON.stringify({out,checks:report.protocols.reduce((n,p)=>n+p.checks.length,0),failed:report.failed}));if(report.failed.length)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});

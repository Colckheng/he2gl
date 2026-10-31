/* Real CDP buttons, movement, aim and firing. No clock, HP, position or enemy fixtures. */
const fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
const h=require('../harness/capture_silverwolf_baseline.cjs'),q=require('../harness/check_relay_scene.cjs');
const ROOT=path.resolve(__dirname,'../..'),S='silverWolfActionDemo.getLiveScene()';
async function main(){
  const out=path.resolve(process.argv[2]);await h.reserveOutput(out);const report={protocols:[]};
  const server=await h.startServer(path.join(ROOT,'public'));let browser;
  try{browser=await h.launchBrowser();
    for(const [protocol,url] of [['file',pathToFileURL(path.join(ROOT,'public/training.html')).href],['http',server.url.replace('index.html','training.html')]]){
      const page=await h.newPage(browser),p={protocol,checks:[],errors:page.errors};report.protocols.push(p);
      const E=c=>h.evaluate(page,c),wait=(c,ms=10000)=>q.wait(page,c,ms);
      const check=(id,pass,evidence)=>{p.checks.push({id,pass:!!pass,evidence});if(!pass)throw Error(id);};
      const state=()=>E(`(()=>{const s=${S};return {round:{...s.training},time:s.simulationTime,x:s.player.x,y:s.player.y,scale:s.player.scaleX,hp:s.hp,shots:s.enemyShots.map(b=>({x:b.x,y:b.y,life:b.life})),targets:s.targets.map(t=>({x:t.x,y:t.y,hp:t.hp,windup:t.windup,spawnAt:t.spawnAt}))};})()`);
      const restart=async(id='training-retry')=>{const g=await E(`${S}.loadGeneration`);await q.click(page,id);await wait(`window.silverWolfActionDemo?.getLiveScene()?.environmentReady&&${S}.loadGeneration>${g}`);};
      const shot=async(name)=>{const r=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,`${protocol}_${name}.png`),Buffer.from(r.data,'base64'));};
      try{
        await page.send('Page.navigate',{url});await wait('Boolean(window.silverWolfActionDemo?.getLiveScene()?.environmentReady)');
        const initial=await state();await E("document.getElementById('game-root').focus()");
        await q.key(page,'a',true);await wait(`${S}.player.x<550`);await q.key(page,'a',false);
        check('expanded_left_area_is_walkable',(await state()).x<660);
        await q.key(page,'d',true);await wait(`${S}.player.x>2020`,12000);await q.key(page,'d',false);
        check('expanded_right_area_is_walkable',(await state()).x>1940);
        await q.key(page,'s',true);await wait(`${S}.player.y>1510`);await q.key(page,'s',false);
        check('expanded_depth_preserves_character_scale',(await state()).y>1430&&(await state()).scale===initial.scale);await shot('expanded');
        await restart('training-drone');const briefing=await state();
        check('two_drones_and_briefing_ready',briefing.round.phase==='briefing'&&briefing.targets.length===2&&briefing.hp===100);await shot('briefing');
        await q.click(page,'training-start');await wait(`${S}.training.phase==='running'`);
        await wait(`${S}.targets.some(e=>e.windup)`);await shot('warning');
        check('real_drones_show_attack_warning',true);
        await wait(`${S}.enemyShots.length>0`);await q.tap(page,'Escape');const paused=await state();await h.delay(250);
        check('pause_freezes_drones_and_hostile_projectiles',paused.round.phase==='paused'&&JSON.stringify(await state())===JSON.stringify(paused));
        await q.click(page,'training-pause');await wait(`${S}.hp<100`);
        check('real_enemy_projectiles_damage_player',(await state()).round.damageTaken>0&&(await state()).hp<100);
        console.log(`${protocol}: waiting for real defeat`);
        await wait(`${S}.training.phase==='ended'`,45000);const lost=await state();
        check('lethal_damage_ends_round',lost.round.reason==='lost'&&lost.hp===0&&lost.round.damageTaken===100);
        await wait(`${S}.outcomeAnimationElapsed>=SILVERWOLF_3D_ACTIONS.clips.death[${S}.lastDirection].cycleMs`);
        check('defeat_animation_finishes_without_resuming_combat',await E(`${S}.activeActionId==='death'&&${S}.simulationTime===${lost.time}&&!document.getElementById('player-notice').textContent.includes('按 L')`));
        await shot('lost');await h.delay(250);
        check('defeat_freezes_combat',JSON.stringify(await state())===JSON.stringify(lost));
        await restart();const clean=await state();check('retry_restores_drones_hp_and_projectiles',clean.hp===100&&clean.shots.length===0&&clean.round.kills===0&&JSON.stringify(clean.targets)===JSON.stringify(briefing.targets));
        const gen=await E(`${S}.loadGeneration`);await q.click(page,'training-assisted');await wait(`window.silverWolfActionDemo?.getLiveScene()?.environmentReady&&${S}.loadGeneration>${gen}`);
        check('assistance_is_visible',await E(`${S}.training.assisted&&document.getElementById('training-phase').textContent.includes('无敌辅助')`));
        await q.click(page,'training-start');await wait(`${S}.training.phase==='running'`);await h.delay(5500);
        check('assistance_prevents_damage',(await state()).hp===100&&(await state()).round.damageTaken===0);
        // Aim at the active drone with real mouse events, tracking its unmodified motion.
        const deadline=Date.now()+20000;
        while(Date.now()<deadline&&(await state()).round.phase==='running'){
          const point=await E(`(()=>{const s=${S},t=s.targets.find(t=>t.active&&t.spawnAt<=s.simulationTime);if(!t)return null;const c=s.cameras.main,r=s.game.canvas.getBoundingClientRect(),p=c.matrix.transformPoint(t.x-c.scrollX,t.y-28-c.scrollY);return {x:r.left+p.x*r.width/s.game.scale.gameSize.width,y:r.top+p.y*r.height/s.game.scale.gameSize.height};})()`);
          if(point){await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point,button:'none',buttons:0});await page.send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',buttons:1,clickCount:1});}
          await h.delay(120);
        }
        await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:700,y:350,button:'left',buttons:0,clickCount:1});
        const won=await state();check('real_fire_defeats_all_drones',won.round.reason==='won'&&won.round.kills===2&&won.targets.length===0&&won.round.hits===9,won);await shot('won');await h.delay(250);
        check('victory_freezes_combat',JSON.stringify(await state())===JSON.stringify(won));
        await restart();check('assisted_retry_preserves_conditions',(await state()).round.assisted&&(await state()).targets.length===2);
        // Select three drones using keyboard on the native select, then rebuild through its change event.
        await q.click(page,'training-drone-count');await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
        await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
        await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
        await wait(`window.silverWolfActionDemo?.getLiveScene()?.environmentReady&&${S}.training.targetCount===3`);
        check('count_selection_builds_three_drones',(await state()).targets.length===3);
        await restart('training-free');check('switching_to_free_removes_enemies',(await state()).round.mode==='free'&&(await state()).shots.length===0&&await E(`${S}.targets.every(t=>t.hp===3&&!t.windup)`));
        check('no_browser_errors',p.errors.length===0,p.errors);
      }catch(e){p.failure=e.stack;}
      finally{await page.send('Page.navigate',{url:'about:blank'}).catch(()=>{});page.close();}
    }
  }finally{if(browser)browser.child.kill();await server.close();report.failed=report.protocols.flatMap(p=>[...p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}:${c.id}`),...(p.failure?[p.failure]:[])]);await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));}
  console.log(JSON.stringify({out,checks:report.protocols.reduce((n,p)=>n+p.checks.length,0),failed:report.failed}));if(report.failed.length)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});

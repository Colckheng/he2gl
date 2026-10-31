/* Mission integration: real keyboard/mouse playthrough, then labelled collision fixtures. */
const fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const h=require('../harness/capture_silverwolf_baseline.cjs'),q=require('../harness/check_relay_scene.cjs');
const S=q.S,ROOT=path.resolve(__dirname,'../..');
async function main(){
  const out=path.resolve(process.argv[2]||'references/silverwolf/review/neon_relay_gameplay_20260915_v1');
  await h.reserveOutput(out);
  const server=await h.startServer(path.join(ROOT,'public'));
  const report={scope:'Real keyboard route and mouse combat; direct state fixtures separately named. Not human difficulty or performance acceptance.',sourceHashes:{},protocols:[]};
  for(const file of ['index.html','relay.css','relay-rules.js','relay-ui.js','relay-scene.js','drone-combat.js','game.js','assets/world/neon-relay/floor_v1.png'])
    report.sourceHashes[file]=createHash('sha256').update(await fs.readFile(path.join(ROOT,'public',file))).digest('hex');
  await fs.copyFile(__filename,path.join(out,'test_runner.cjs'),1);
  let browser;
  try{
    browser=await h.launchBrowser();
    for(const [protocol,url] of [['file',pathToFileURL(path.join(ROOT,'public/index.html')).href],['http',server.url]]){
      const page=await h.newPage(browser),part={protocol,url,checks:[],samples:[]};report.protocols.push(part);
      const check=(id,pass,evidence)=>{part.checks.push({id,pass:!!pass,evidence});if(!pass)throw new Error(id);};
      const shot=async name=>{const r=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,`${protocol}_${name}.png`),Buffer.from(r.data,'base64'),{flag:'wx'});};
      const state=()=>h.evaluate(page,`(()=>{const s=${S};return {mission:s.mission,x:s.player.x,y:s.player.y,time:s.simulationTime,bullets:s.bullets.length,enemyShots:s.enemyShots.length,
        pointerFireActive:s.pointerFireActive,children:s.children.length,colliders:s.physics.world.colliders.getActive().length,texture:s.player.texture.key,offset:{x:s.player.body.offset.x,y:s.player.body.offset.y},
        targets:s.targets.map(e=>({id:e.targetId,x:e.x,y:e.y-28,hp:e.hp,active:e.active,spawnAt:e.spawnAt,blocked:NeonRelayRules.firstCover({x:s.player.x,y:s.player.y-8},{x:e.x,y:e.y-28})!==null})),scroll:{x:s.cameras.main.scrollX,y:s.cameras.main.scrollY}}})()`);
      const walk=async(k,expression)=>{await q.key(page,k,true);try{await q.wait(page,expression,12000);}finally{await q.key(page,k,false);}await h.delay(60);};
      try{
        await page.send('Page.navigate',{url});await q.wait(page,`Boolean(window.neonRelay?.getScene()?.ready)`);
        check('floor_texture_loaded',await h.evaluate(page,`${S}.textures.exists('relay_floor')`));
        await q.click(page,'relay-primary');
        for(const [k,p] of [['d',`${S}.player.x>=795`],['w',`${S}.player.y<=890`],['d',`${S}.player.x>=1290`]])await walk(k,p);
        await q.tap(page,'e');await q.wait(page,`${S}.mission.phase==='upload'`);await shot('wave_start');
        // No damage/kill/timing/position writes here: aim and fire with real CDP input.
        const wallStart=Date.now();let nextLog=0,held=new Set(),mouseDown=false;
        while(Date.now()-wallStart<160000){
          const s=await state();
          if(s.mission.phase==='extract'||s.mission.phase==='lost')break;
          if(Date.now()>nextLog){part.samples.push(s);console.log(`${protocol}: ${Math.round(s.time/1000)}s, hp ${s.mission.hp}, kills ${s.mission.kills}, alive ${s.targets.length}`);nextLog=Date.now()+10000;}
          const visible=s.targets.filter(e=>e.active&&!e.blocked&&e.spawnAt<s.time&&e.x-s.scroll.x>20&&e.x-s.scroll.x<1120&&e.y-s.scroll.y>20&&e.y-s.scroll.y<700);
          visible.sort((a,b)=>Math.hypot(a.x-s.x,a.y-s.y)-Math.hypot(b.x-s.x,b.y-s.y));
          if(visible.length){
            const e=visible[0],p={x:e.x-s.scroll.x,y:e.y-s.scroll.y};
            await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'none',buttons:mouseDown?1:0,...p});
            // UI/blur can legally release gameplay input while this driver still thinks the mouse is held.
            if(!mouseDown||!s.pointerFireActive){
              if(mouseDown)await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...p});
              await page.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...p});mouseDown=true;
            }
          }
          // Slow orbit in the clear central lane; this is input, not teleporting.
          const phase=(s.time/1000)%12;
          const wanted=phase<3?'d':phase<6?'s':phase<9?'a':'w';
          const constraints={d:s.x<1500,s:s.y<1250,a:s.x>1180,w:s.y>895};
          const next=new Set(constraints[wanted]?[wanted]:[]);
          // When the remaining enemy is behind a device, leave the old fixed orbit
          // and walk a collision-safe path toward it using ordinary key input.
          if(!visible.length&&s.targets.length){
            const target=[...s.targets].sort((a,b)=>Math.hypot(a.x-s.x,a.y-s.y)-Math.hypot(b.x-s.x,b.y-s.y))[0];
            const route=await h.evaluate(page,`NeonRelayRules.route({x:${s.x},y:${s.y}},{x:${target.x},y:${target.y+28}},40)`);
            const waypoint=route[0];
            if(waypoint){next.clear();if(Math.abs(waypoint.x-s.x)>6)next.add(waypoint.x>s.x?'d':'a');if(Math.abs(waypoint.y-s.y)>6)next.add(waypoint.y>s.y?'s':'w');}
          }
          for(const k of held)if(!next.has(k))await q.key(page,k,false);
          for(const k of next)if(!held.has(k))await q.key(page,k,true);
          held=next;await h.delay(75);
        }
        for(const k of held)await q.key(page,k,false);
        await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,x:640,y:500});
        const fought=await state();part.combatEnd=fought;await shot('combat_end');
        check('actual_mouse_combat_clears_both_waves',fought.mission.phase==='extract'&&fought.mission.kills===10,fought);
        // Route south/east around cooling machinery, then north to extraction.
        if(fought.y<1275)await walk('s',`${S}.player.y>=1275`);
        if(fought.x<1990)await walk('d',`${S}.player.x>=1990`);
        await walk('w',`${S}.player.y<=360`);
        await walk('d',`${S}.player.x>=2140||${S}.mission.phase==='won'`);
        await q.wait(page,`${S}.mission.phase==='won'`);await shot('won');
        check('actual_route_reaches_win',true,await state());
        const won=await state();await h.delay(200);check('result_world_is_frozen',(await state()).time===won.time);
        // Restart three times, using actual buttons; labelled damage fixture reaches loss.
        const sizes=[];
        for(let i=0;i<3;i++){
          await q.click(page,'relay-primary');await q.wait(page,`${S}.ready&&${S}.mission.phase==='briefing'`);
          check(`restart_${i+1}_fresh_state`,await h.evaluate(page,`${S}.hp===100&&${S}.targets.length===0&&${S}.bullets.length===0&&${S}.enemyShots.length===0&&${S}.mission.elapsed===0`));
          sizes.push({children:(await state()).children,colliders:(await state()).colliders});
          await q.click(page,'relay-primary');
          // Controlled projectile fixture: actual collision path and damage, no reducer bypass.
          await h.evaluate(page,`(()=>{const s=${S},b=s.add.circle(s.player.x-60,s.player.y-25,7,0xff0000);Object.assign(b,{vx:240,vy:0,life:1000,bornAt:s.simulationTime});s.enemyShots.push(b)})()`);
          await q.wait(page,`${S}.hp===88`);check(`restart_${i+1}_real_projectile_hurts`,true);
          await h.delay(850);
          // Lifecycle loss test is direct damage, explicitly not a natural death playthrough.
          await h.evaluate(page,`${S}.dispatch({type:'damage',amount:100})`);
          await q.wait(page,`${S}.mission.phase==='lost'`);await h.delay(100);
          if(i===0)await shot('lost');
        }
        check('restart_resource_counts_stable',sizes.every(s=>JSON.stringify(s)===JSON.stringify(sizes[0])),sizes);
        await q.click(page,'relay-primary');await q.wait(page,`${S}.ready&&${S}.mission.phase==='briefing'`);await q.click(page,'relay-primary');
        // Real keyboard collision against supply crate: fixture starts below it.
        await h.evaluate(page,`(()=>{const s=${S};s.player.body.reset(540,1140);s.footBefore={x:540,y:1140+s.footOffset()}})()`);
        await q.key(page,'w',true);await h.delay(750);await q.key(page,'w',false);
        const stop=await state();check('foot_collision_blocks_walking',stop.y>=1125,stop);
        await q.key(page,'w',true);await q.tap(page,'Shift');await h.delay(400);await q.key(page,'w',false);
        check('foot_collision_blocks_dash',(await state()).y>=1125,await state());
        // Swept projectile fixture crosses a device within one update, endpoints outside.
        const covered=await h.evaluate(page,`(()=>{const s=${S};const b=s.add.circle(400,1040,5);Object.assign(b,{vx:10000,vy:0,life:1000,bornAt:s.simulationTime-100});s.bullets.push(b);s.updateBullets(60);return !s.bullets.includes(b)})()`);
        check('swept_bullet_hits_device',covered);
        const pre=await state();await page.send('Runtime.evaluate',{expression:`window.dispatchEvent(new Event('blur'))`});await h.delay(150);
        check('blur_pauses_and_clears_input',await h.evaluate(page,`${S}.mission.paused&&${S}.player.body.velocity.length()===0`),pre);
        check('no_browser_errors',page.errors.length===0,page.errors);
      }catch(error){part.error=error.stack;part.lastState=await state().catch(()=>null);await shot('failure').catch(()=>{});}finally{page.close();}
    }
  }finally{
    await server.close();if(browser){const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close');}catch{}finally{c.close();}await h.delay(200);if(browser.child.exitCode===null)browser.child.kill();}
    report.summary={checks:report.protocols.flatMap(p=>p.checks).length,failed:report.protocols.flatMap(p=>p.error?[`${p.protocol}:${p.error}`]:[])};
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report.summary));if(report.summary.failed.length)process.exitCode=1;
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});

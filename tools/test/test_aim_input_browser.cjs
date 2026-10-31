/* Real CDP keys/pointer/tab switch. Position and warmed assets are explicit fixtures. */
const fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
const h=require('../harness/capture_silverwolf_baseline.cjs'),q=require('../harness/check_relay_scene.cjs');
const ROOT=path.resolve(__dirname,'../..');
const OUT=path.resolve(process.argv[2]||'references/silverwolf/review/m1_batch_b_input_20260927');
async function aim(page,S,degrees=0,radius=210,type='mouseMoved',buttons=0){
  const p=await h.evaluate(page,`(()=>{const s=${S},cam=s.cameras.main,r=s.game.canvas.getBoundingClientRect();
    const point=cam.matrix.transformPoint(s.player.x+Math.cos(${degrees}*Math.PI/180)*${radius}-cam.scrollX,s.player.y+Math.sin(${degrees}*Math.PI/180)*${radius}-cam.scrollY);
    const x=r.left+point.x*r.width/s.game.scale.gameSize.width,y=r.top+point.y*r.height/s.game.scale.gameSize.height;
    return {x,y,target:document.elementFromPoint(x,y)?.tagName};})()`);
  if(p.target!=='CANVAS')throw Error('Aim misses canvas '+JSON.stringify(p));delete p.target;
  await page.send('Input.dispatchMouseEvent',{type,...p,button:type==='mouseMoved'?'none':'left',buttons,clickCount:type==='mouseMoved'?0:1});
  await h.delay(60);return p;
}
async function main(){
  await h.reserveOutput(OUT);const report={date:new Date().toISOString(),scope:'file protocol; actual CDP keyboard/pointer/tab switching; no gameplay controller or clock patches',
    fixtures:'Before each page: warm rifle stand/run/shoot and charged clips; player/camera placed at clear floor (1300,1380). Shots observed after update; destroyed projectiles excluded. Headless Chromium tab visibility is tested; native OS Alt-Tab is not.',pages:[]};
  let browser;
  try{browser=await h.launchBrowser();
    for(const entry of ['training','index']){
      const page=await h.newPage(browser),S=entry==='index'?'neonRelay.getScene()':'silverWolfActionDemo.getScene()';
      const part={entry,checks:[],errors:page.errors};report.pages.push(part);
      const check=(id,pass,evidence)=>{part.checks.push({id,pass:!!pass,evidence});if(!pass)throw Error(id);};
      const state=()=>h.evaluate(page,`(()=>{const s=${S};return {x:s.player.x,y:s.player.y,vx:s.player.body.velocity.x,vy:s.player.body.velocity.y,aim:s.aimState,dir:s.lastDirection,action:s.activeActionId,valid:s.pointerAimValid,held:s.pointerFireActive,suspended:s.inputSuspended,shots:inputTrace.flatMap(t=>t.shots),paused:s.mission?.paused||false}})()`);
      const label=async name=>h.evaluate(page,`window.inputLabel=${JSON.stringify(name)}`);
      const rows=()=>h.evaluate(page,'inputTrace');
      try{
        await page.send('Page.navigate',{url:pathToFileURL(path.join(ROOT,`public/${entry}.html`)).href});
        await q.wait(page,entry==='index'?'Boolean(window.neonRelay?.getScene()?.ready)':'Boolean(window.silverWolfActionDemo?.getScene()?.player)',30000);
        if(entry==='index')await q.click(page,'relay-primary');else await q.click(page,'guide-toggle');
        await h.evaluate(page,`(async()=>{const s=${S};for(const action of ['run_armed_primary','idle_armed_primary','shoot_run_primary','shoot_stand_primary','charged_shot_primary'])
          for(const direction of ['right','down_right','left'])await s.ensure3DCache().request(SILVERWOLF_3D_ACTIONS.clips[action][direction]);
          s.player.body.reset(1300,1380);s.footBefore={x:1300,y:1380};s.locomotionPosition={x:1300,y:1380};s.cameras.main.centerOn(1300,1380);
          document.getElementById('game-root').focus({preventScroll:true});
          window.inputLabel='start';window.inputTrace=[];window.visibilityEvents=[];const seen=new WeakSet();
          document.addEventListener('visibilitychange',()=>visibilityEvents.push(document.hidden));
          s.events.on('postupdate',()=>{inputTrace.push({label:inputLabel,time:s.simulationTime,x:s.player.x,y:s.player.y,vx:s.player.body.velocity.x,vy:s.player.body.velocity.y,
            direction:s.lastDirection,aim:JSON.parse(JSON.stringify(s.aimState)),valid:s.pointerAimValid,held:s.pointerFireActive,suspended:s.inputSuspended,
            action:s.activeActionId,phase:s.locomotionPhase,scale:[s.player.scaleX,s.player.scaleY],origin:[s.player.originX,s.player.originY],
            shots:s.bullets.filter(b=>!seen.has(b)).map(b=>{seen.add(b);return {vx:b.vx,vy:b.vy,bornAt:b.bornAt};})});});})()`);
        await label('first_keyboard');await q.key(page,'d',true);await q.key(page,' ',true);await h.delay(230);
        await q.key(page,'d',false);await q.key(page,' ',false);await h.delay(80);
        let data=await rows(),shots=data.filter(r=>r.label==='first_keyboard').flatMap(r=>r.shots);
        check('first_keyboard_shot_uses_new_move_direction',shots.length>0&&shots.every(b=>b.vx>0&&Math.abs(b.vy)<1e-6),shots);
        await aim(page,S);await label('boundary');
        for(let i=0;i<12;i++)await aim(page,S,i%2?23.2:21.8);
        data=await rows();let sample=data.filter(r=>r.label==='boundary');
        check('sector_boundary_jitter_does_not_flip_body',sample.length>10&&sample.every(r=>r.direction==='right'),{samples:sample.length,directions:[...new Set(sample.map(r=>r.direction))]});
        let s=await state();check('continuous_aim_is_not_quantized',Math.abs(Math.atan2(s.aim.vector.y,s.aim.vector.x)*180/Math.PI-23.2)<.2,s.aim);
        await aim(page,S,28);check('intentional_turn_crosses_hysteresis',(await state()).dir==='down_right');
        await aim(page,S,23);check('reverse_boundary_holds_new_sector',(await state()).dir==='down_right');
        await aim(page,S,16);check('intentional_reverse_turns_back',(await state()).dir==='right');
        await aim(page,S);await label('near');
        for(let i=0;i<10;i++)await aim(page,S,i%2?180:0,2);
        await aim(page,S,180,20);s=await state();check('near_cursor_crossing_holds_aim',s.dir==='right'&&s.aim.near&&s.aim.vector.x>.999&&!s.aim.target,s.aim);
        await aim(page,S,180,25);check('near_zone_exits_at_world_radius_24',(await state()).dir==='left');
        await aim(page,S);await aim(page,S,0,210,'mousePressed',1);await q.key(page,'d',true);await h.delay(250);
        await q.key(page,'d',false);await h.delay(50);await label('release_move');const fixed=await state();await h.delay(330);
        data=(await rows()).filter(r=>r.label==='release_move');shots=data.flatMap(r=>r.shots);
        check('release_move_stops_but_keeps_fire',data.length>5&&data.every(r=>Math.hypot(r.x-fixed.x,r.y-fixed.y)<1e-6&&r.vx===0&&r.vy===0)&&shots.length>0,{samples:data.length,shots:shots.length});
        await q.key(page,'d',true);await h.delay(120);await aim(page,S,0,210,'mouseReleased');await label('release_fire');const moving=await state();await h.delay(250);
        data=(await rows()).filter(r=>r.label==='release_fire');
        check('release_fire_preserves_movement_without_extra_shot',data.length>5&&data.every(r=>r.vx>0)&&data.flatMap(r=>r.shots).length===0&&(await state()).x>moving.x,{samples:data.length});
        await aim(page,S,0,210,'mousePressed',1);await h.delay(150);await label('ui_release');
        const ui=entry==='index'?'relay-pause':'guide-toggle';
        const p=await h.evaluate(page,`(()=>{const r=document.getElementById('${ui}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
        await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',...p,button:'none',buttons:1});await h.delay(70);
        s=await state();check('enter_ui_releases_keyboard_mouse_and_target',s.vx===0&&s.vy===0&&!s.held&&!s.valid&&!s.aim.target&&s.suspended,s);
        await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'d',code:'KeyD',windowsVirtualKeyCode:68,autoRepeat:true});await h.delay(60);
        check('os_repeat_cannot_restore_released_key',(await state()).vx===0);
        await q.key(page,'d',false);await aim(page,S,0,210,'mouseMoved',1);await label('reenter_held_button');await h.delay(220);
        data=(await rows()).filter(r=>r.label==='reenter_held_button');check('reenter_with_old_mouse_button_does_not_fire',data.length>5&&data.flatMap(r=>r.shots).length===0&&data.every(r=>r.vx===0));
        await aim(page,S,0,210,'mouseReleased');await q.key(page,'d',true);await aim(page,S,0,210,'mousePressed',1);await h.delay(200);
        await label('tab_return');const other=await h.newPage(browser);await other.send('Page.bringToFront');await h.delay(200);
        await q.key(other,'d',false);await other.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:500,y:300,button:'left',buttons:0,clickCount:1});
        await page.send('Page.bringToFront');await h.delay(180);s=await state();
        check('hidden_tab_releases_all_input',s.vx===0&&s.vy===0&&!s.valid&&!s.held&&s.suspended,{state:s,visibility:await h.evaluate(page,'visibilityEvents')});
        if(entry==='index'){check('mission_auto_pauses_on_hidden_tab',s.paused);await q.click(page,'relay-primary');}
        await label('return_idle');await h.delay(300);data=(await rows()).filter(r=>r.label==='return_idle');
        check('return_resume_requires_fresh_input',data.length>5&&data.every(r=>r.vx===0&&r.vy===0)&&data.flatMap(r=>r.shots).length===0);other.close();
        await aim(page,S);await q.key(page,'d',true);await h.delay(100);check('fresh_input_resumes_movement',(await state()).vx>0);await q.key(page,'d',false);
        if(entry==='training'){
          await aim(page,S);await q.tap(page,'c');await aim(page,S,180,2);await q.wait(page,`${S}.actionEvents.some(e=>e.actionId==='charged_shot_primary'&&e.type==='fire')`,5000);
          const events=await h.evaluate(page,`${S}.actionEvents.filter(e=>e.actionId==='charged_shot_primary'&&e.type==='fire')`);
          check('action_timeline_uses_same_near_protected_aim',events.length>0&&events.every(e=>e.direction==='right'&&e.vector.x>.999&&Math.abs(e.vector.y)<1e-6),events);
          await q.wait(page,`!${S}.actionLock`,4000);
        }else{
          await aim(page,S);await q.key(page,'d',true);await aim(page,S,0,210,'mousePressed',1);await h.delay(150);await q.tap(page,'Escape');
          const paused=await h.evaluate(page,`${S}.simulationTime`);await q.key(page,'d',false);await h.delay(150);
          check('pause_freezes_clock',await h.evaluate(page,`${S}.mission.paused&&${S}.simulationTime===${paused}`));
          await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27,autoRepeat:true});await h.delay(60);
          check('holding_escape_does_not_toggle_pause',await h.evaluate(page,`${S}.mission.paused&&${S}.simulationTime===${paused}`));
          await q.tap(page,'Escape');await label('pause_resumed');await h.delay(250);data=(await rows()).filter(r=>r.label==='pause_resumed');
          check('pause_resume_does_not_restore_move_or_fire',data.length>5&&data.every(r=>r.vx===0&&r.vy===0)&&data.flatMap(r=>r.shots).length===0);
          await aim(page,S,0,210,'mouseReleased');
        }
        await page.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:2,mobile:false});await h.delay(300);
        await aim(page,S);await aim(page,S,180,15);s=await state();check('dpr2_near_enter_uses_world_pixels',s.aim.near&&s.dir==='right',s.aim);
        await aim(page,S,180,25);s=await state();check('dpr2_near_exit_uses_world_pixels',!s.aim.near&&s.dir==='left',s.aim);
        data=await rows();check('sprite_scale_origin_remain_constant',data.every(r=>JSON.stringify(r.scale)===JSON.stringify(data[0].scale)&&JSON.stringify(r.origin)===JSON.stringify(data[0].origin)));
        check('no_browser_runtime_errors',page.errors.length===0,page.errors);
        const shot=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(OUT,entry+'.png'),Buffer.from(shot.data,'base64'));
      }catch(error){part.error=error.stack;const shot=await page.send('Page.captureScreenshot',{format:'png'}).catch(()=>null);if(shot)await fs.writeFile(path.join(OUT,entry+'_failure.png'),Buffer.from(shot.data,'base64'));}
      finally{part.trace=await rows().catch(()=>[]);await fs.writeFile(path.join(OUT,entry+'_trace.json'),JSON.stringify(part.trace,null,2));delete part.trace;page.close();}
    }
  }finally{
    if(browser){const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close');}catch{}finally{c.close();}if(browser.child.exitCode===null)browser.child.kill();}
    report.summary={checks:report.pages.flatMap(p=>p.checks).length,failed:report.pages.flatMap(p=>p.error?[p.entry+': '+p.error]:p.checks.filter(c=>!c.pass).map(c=>p.entry+': '+c.id))};
    await fs.writeFile(path.join(OUT,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report.summary));if(report.summary.failed.length)process.exitCode=1;
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});

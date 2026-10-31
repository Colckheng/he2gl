/* M1-06: targeted real-input feedback checks, on the normal Phaser clock.
 * Explicit fixtures position actors, quiet existing enemies, and create hostile
 * projectiles. No input, controller, damage, collision, or timing method is patched.
 * Audio evidence is context/voice accounting only, not a human listening test.
 */
const fs=require('node:fs/promises'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const h=require('../harness/capture_silverwolf_baseline.cjs');
const q=require('../harness/check_relay_scene.cjs');
const ROOT=path.resolve(__dirname,'../..');
const args=process.argv.slice(2);
const option=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback;

async function pointer(page,S,point,type='mouseMoved'){
  const p=await h.evaluate(page,`(()=>{const s=${S},c=s.cameras.main,r=s.game.canvas.getBoundingClientRect(),p=${JSON.stringify(point)};
    const v=c.matrix.transformPoint(p.x-c.scrollX,p.y-c.scrollY);
    const x=r.left+v.x*r.width/s.game.scale.gameSize.width,y=r.top+v.y*r.height/s.game.scale.gameSize.height;
    return {x,y,tag:document.elementFromPoint(x,y)?.tagName};})()`);
  if(p.tag!=='CANVAS')throw Error('Pointer fixture is obscured: '+JSON.stringify(p));
  delete p.tag;
  await page.send('Input.dispatchMouseEvent',{type,...p,button:type==='mouseMoved'?'none':'left',buttons:type==='mousePressed'?1:0,clickCount:type==='mouseMoved'?0:1});
  return p;
}
async function mouse(page,p,down){await page.send('Input.dispatchMouseEvent',{type:down?'mousePressed':'mouseReleased',...p,button:'left',buttons:down?1:0,clickCount:1});}
async function shotImage(page,out,name){
  const r=await page.send('Page.captureScreenshot',{format:'png'});
  await fs.writeFile(path.join(out,name+'.png'),Buffer.from(r.data,'base64'),{flag:'wx'});
}
async function audit(page,entry,protocol,url,out){
  const mission=entry==='index',S=mission?'neonRelay.getScene()':'silverWolfActionDemo.getScene()';
  const part={entry,protocol,url,checks:[],fixtures:[],audioEvidence:'Web Audio context and voice accounting only; no subjective listening claim.'};
  const check=(id,pass,evidence)=>part.checks.push({id,pass:!!pass,evidence});
  const ev=expression=>h.evaluate(page,expression);
  const events=label=>ev(`feedbackTrace.events.filter(e=>e.label===${JSON.stringify(label)})`);
  const stamp=label=>ev(`feedbackLabel=${JSON.stringify(label)}`);
  const read=()=>ev(`(()=>{const s=${S};return {time:s.simulationTime,hp:s.hp,mission:s.mission,action:s.activeActionId,lock:s.actionLock?.id||null,
    player:{x:s.player.x,y:s.player.y,vx:s.player.body.velocity.x,vy:s.player.body.velocity.y},held:s.pointerFireActive,
    bullets:s.bullets.length,stats:SilverWolfFeedback.stats,settings:SilverWolfFeedback.settings,
    shake:s.cameras.main.shakeEffect.isRunning,targets:s.targets.map(e=>({id:e.targetId,x:e.x,y:e.y,hp:e.hp}))};})()`);
  const advance=async(ms)=>{const t=await ev(`${S}.simulationTime`);await q.wait(page,`${S}.simulationTime>=${t+ms}`,15000);};
  const observe=()=>ev(`(()=>{const s=${S};window.feedbackLabel='setup';window.feedbackTrace??={events:[],frames:[]};
    const record=e=>feedbackTrace.events.push({...e,label:feedbackLabel,observedTime:s.simulationTime});
    const frame=()=>{if(!s.player)return;feedbackTrace.frames.push({label:feedbackLabel,time:s.simulationTime,action:s.activeActionId,lock:s.actionLock?.id||null,
      x:s.player.x,y:s.player.y,hp:s.hp,shake:s.cameras.main.shakeEffect.isRunning});};
    s.events.on('combatfeedback',record);s.events.on('postupdate',frame);
    s.events.once('shutdown',()=>{s.events.off('combatfeedback',record);s.events.off('postupdate',frame);});})()`);
  const position=async(x=1300,y=1380)=>{
    part.fixtures.push({type:'player_position',x,y});
    await ev(`(()=>{const s=${S};s.player.body.reset(${x},${y});s.footBefore={x:${x},y:${y}+(s.footOffset?.()||0)};
      s.locomotionPosition={x:${x},y:${y}};s.cameras.main.centerOn(${x},${y});document.getElementById('game-root').focus({preventScroll:true});})()`);
    await advance(80);
  };
  const targets=async(points,hp=5)=>{
    part.fixtures.push({type:'quiet_target_positions',points,hp,notes:'Enemy routes and attack deadlines are fixture data; updateTargets and collision stay live.'});
    await ev(`(()=>{const s=${S},points=${JSON.stringify(points)};
      for(const b of s.bullets)b.destroy();s.bullets=[];for(const e of s.targets)e.destroy();s.targets=[];
      if(s.isMission&&points.length){s.spawnWave(1);while(s.targets.length>points.length)s.targets.pop().destroy();
        s.targets.forEach((e,i)=>{e.setPosition(points[i].x,points[i].y+28);Object.assign(e,{hp:${hp},maxHp:${hp},spawnAt:0,nextAttack:Infinity,route:[],repathAt:Infinity,windup:null});});
      }else points.forEach((p,i)=>{const e=s.add.circle(p.x,p.y,25,0xff8866);Object.assign(e,{hp:${hp},radius:32,pulse:0,hitPulse:0,targetId:9000+i});s.targets.push(e);});
    })()`);
  };
  const shoot=async(label,point,settle=370)=>{
    await q.wait(page,`${S}.simulationTime>=${S}.nextShotAt`,5000);
    const p=await pointer(page,S,point);await advance(45);await stamp(label);await mouse(page,p,true);
    try{await q.wait(page,`feedbackTrace.events.some(e=>e.label===${JSON.stringify(label)}&&e.kind==='shot')`,5000);}
    finally{await mouse(page,p,false);}
    await advance(settle);return events(label);
  };
  const hostile=async(label,hp=null)=>{
    part.fixtures.push({type:'two_overlapping_hostile_projectiles',label,hp,damage:12,notes:'Live enemyShots collision; simultaneous second hit exercises invulnerability.'});
    await stamp(label);
    await ev(`(()=>{const s=${S};${hp===null?'':`s.mission.hp=${hp};s.hp=${hp};s.mission.invulnerable=0;`}
      for(let i=0;i<2;i++){const b=s.add.circle(s.player.x-45,s.player.y-25,6,0xff907d);Object.assign(b,{vx:360,vy:0,life:500,bornAt:s.simulationTime});s.enemyShots.push(b);}})()`);
    await q.wait(page,`feedbackTrace.events.some(e=>e.label===${JSON.stringify(label)}&&e.kind==='hurt')`,5000);
  };
  const settingInput=async(name,value)=>ev(`(()=>{const n=document.querySelector('[data-feedback-setting="${name}"]');
    if(!n)throw Error('Missing feedback control ${name}');if(n.type==='checkbox')n.checked=${JSON.stringify(value)};else n.value=${JSON.stringify(value)};
    n.dispatchEvent(new Event('input',{bubbles:true}));return SilverWolfFeedback.settings;})()`);
  try{
    await page.send('Page.navigate',{url});
    await q.wait(page,mission?'Boolean(window.neonRelay?.getScene()?.ready&&window.SilverWolfFeedback)':'Boolean(window.silverWolfActionDemo?.getScene()?.player&&window.SilverWolfFeedback)',30000);
    await ev(`window.feedbackUiTrace=[];document.addEventListener('click',e=>feedbackUiTrace.push({id:e.target.id,phase:${S}.mission?.phase,ready:${S}.ready,generation:${S}.loadGeneration}),true)`);
    const controls=await ev(`(()=>{const p=document.querySelector('[data-feedback-panel]');return {count:document.querySelectorAll('[data-feedback-panel]').length,
      protected:!!p?.closest('[data-game-ui]'),inputs:p?.querySelectorAll('[data-feedback-setting]').length,collapsed:!document.getElementById('feedback-training-settings')?.open,stats:SilverWolfFeedback.stats};})()`);
    check('feedback_controls_ready',controls.count===1&&controls.protected&&controls.inputs===4&&(mission||controls.collapsed),controls);
    if(mission)await q.click(page,'relay-primary');else await q.click(page,'guide-toggle');
    await ev(`SilverWolfFeedback.setSettings({volume:.45,muted:false,shake:true,intensity:.55})`);
    await observe();await targets([]);
    await ev(`(async()=>{const s=${S};for(const a of ['idle_armed_primary','shoot_stand_primary','shoot_run_primary','run_armed_primary','hit_light'])
      for(const d of ['right','up_right','down_right']){const clip=globalThis.SILVERWOLF_3D_ACTIONS?.clips[a]?.[d];if(clip)await s.ensure3DCache().request(clip);}})()`);
    part.fixtures.push({type:'asset_warming',actions:['idle','shoot_stand','shoot_run','run','hit_light'],directions:['right','up_right','down_right']});
    await position();
    const beforeAudio=(await read()).stats;
    let e=await shoot('miss',{x:1540,y:1380});
    let state=await read();
    check('real_mouse_empty_floor_emits_shot_only_and_audio_runs',e.filter(x=>x.kind==='shot').length===1&&!e.some(x=>['hit','kill','cover','hurt'].includes(x.kind))&&state.stats.contextState==='running'&&state.stats.played>beforeAudio.played,{events:e,before:beforeAudio,after:state.stats});
    await targets([{x:1530,y:1380}],mission?5:2);
    e=await shoot('hit',{x:1530,y:1380});state=await read();
    const hitEvents=e;
    const trainingKill=mission?[]:await shoot('training_kill',{x:1530,y:1380});
    check(mission?'real_mouse_enemy_hit_feedback':'training_hit_and_kill_feedback',hitEvents.some(x=>x.kind==='hit')&&(mission?state.targets[0]?.hp===4:trainingKill.filter(x=>x.kind==='kill').length===1),{events:hitEvents,trainingKill,state});

    if(!mission){
      await ev(`document.getElementById('feedback-training-settings').open=true;document.querySelector('[data-feedback-setting="volume"]').focus()`);
      const volume=await settingInput('volume',31),shotsBefore=await ev(`feedbackTrace.events.filter(e=>e.kind==='shot').length`);
      await q.key(page,' ',true);await advance(150);await q.key(page,' ',false);
      const ui=await ev(`({settings:SilverWolfFeedback.settings,stored:JSON.parse(localStorage.getItem('silverwolf.feedback.v1')),shots:feedbackTrace.events.filter(e=>e.kind==='shot').length})`);
      check('settings_ui_updates_persists_and_blocks_game_input',volume.volume===.31&&ui.stored.volume===.31&&ui.shots===shotsBefore,ui);
      await shotImage(page,out,`${protocol}_${entry}_settings`);
    }else{
      await targets([{x:1530,y:1380}],1);
      part.fixtures.push({type:'mission_kill_counter',phase:'upload',wave:1,remaining:4});
      await ev(`${S}.mission.phase='upload';${S}.mission.wave=1;${S}.mission.remaining=4;${S}.spawnedWave=1`);
      const kills=(await read()).mission.kills;e=await shoot('kill',{x:1530,y:1380});state=await read();
      check('enemy_kill_is_emitted_and_counted_once',e.filter(x=>x.kind==='kill').length===1&&state.mission.kills===kills+1&&state.targets.length===0,{events:e,mission:state.mission});
      await ev(`${S}.mission.phase='approach'`);
      await targets([]);await position(800,1140);e=await shoot('cover',{x:1050,y:1140});
      check('cover_contact_has_cover_feedback_without_enemy_hit',e.some(x=>x.kind==='cover')&&!e.some(x=>x.kind==='hit'||x.kind==='kill'),e);
      await position(650,1140);await targets([{x:883,y:1112}],5);e=await shoot('push_cover_boundary',{x:883,y:1112});
      const push=await ev(`(()=>{const s=${S},e=s.targets[0];return {x:e.x,y:e.y,events:feedbackTrace.events.filter(e=>e.label==='push_cover_boundary'),
        safe:NeonRelayRules.map.obstacles.every(r=>!(e.x>r.x-33.9&&e.x<r.x+r.w+33.9&&e.y>r.y-33.9&&e.y<r.y+r.h+33.9))};})()`);
      check('hit_push_respects_expanded_obstacle',e.some(x=>x.kind==='hit')&&push.safe&&push.x>=883&&push.x<=886.1,push);
      await targets([]);await position();await hostile('hurt');
      const hurtNow=await read();await q.key(page,'d',true);await advance(80);await q.key(page,'d',false);
      const movedDuringHit=await read();await advance(250);const hurtEvents=await events('hurt');
      check('one_hostile_impact_deducts_12_and_starts_hit_light',hurtNow.hp===88&&hurtNow.mission.hp===88&&await ev(`feedbackTrace.frames.some(f=>f.label==='hurt'&&f.action==='hit_light')`),{state:hurtNow,events:hurtEvents});
      check('overlapping_hostile_impacts_only_emit_one_hurt',hurtEvents.filter(e=>e.kind==='hurt').length===1&&(await read()).hp===88,hurtEvents);
      check('player_can_move_during_hit_light',movedDuringHit.player.x>hurtNow.player.x+5&&await ev(`feedbackTrace.frames.some(f=>f.label==='hurt'&&f.action==='hit_light'&&f.x>${hurtNow.player.x}+5)`),{hurtNow,movedDuringHit});
      await q.wait(page,`${S}.actionLock===null`,5000);
      const recoveryStart=await read();await q.key(page,'d',true);await advance(220);await q.key(page,'d',false);state=await read();
      check('hit_light_finishes_and_movement_recovers',state.lock===null&&state.player.x>recoveryStart.player.x+15,{before:recoveryStart,after:state});

      await q.click(page,'relay-pause');
      const mutedSettings=await settingInput('muted',true);
      await q.click(page,'relay-primary');await position();
      const suppressions=[];
      for(const [name,patch] of [['muted',{muted:true,volume:.45,intensity:.55}],['volume_zero',{muted:false,volume:0,intensity:.55}],['intensity_zero',{muted:false,volume:.45,intensity:0}]]){
        await ev(`SilverWolfFeedback.setSettings(${JSON.stringify(patch)})`);
        const before=await read();e=await shoot(name,{x:1540,y:1380});const after=await read();
        suppressions.push({name,pass:e.some(x=>x.kind==='shot')&&after.stats.played===before.stats.played&&after.stats.suppressed>before.stats.suppressed&&after.stats.active===0,
          before:before.stats,after:after.stats,events:e});
      }
      check('muted_volume_zero_and_intensity_zero_suppress_audio',mutedSettings.muted&&suppressions.every(x=>x.pass),suppressions);
      await ev(`SilverWolfFeedback.setSettings({volume:.45,muted:false,shake:false,intensity:.55})`);
      await advance(800);await hostile('shake_off');await advance(180);
      const noShake=await ev(`feedbackTrace.frames.filter(f=>f.label==='shake_off').every(f=>!f.shake)`);
      await ev(`SilverWolfFeedback.setSettings({shake:true,intensity:0})`);
      await advance(800);await hostile('intensity_off');await advance(180);
      const noIntensity=await ev(`feedbackTrace.frames.filter(f=>f.label==='intensity_off').every(f=>!f.shake)&&!${S}.fx.some(f=>f.combatFeedbackFx)`);
      check('shake_off_and_zero_intensity_disable_camera_shake',noShake&&noIntensity,{noShake,noIntensity});
      await ev(`SilverWolfFeedback.setSettings({intensity:.55})`);

      let p=await pointer(page,S,{x:1540,y:1380});await stamp('pause');await mouse(page,p,true);
      await q.wait(page,`feedbackTrace.events.some(e=>e.label==='pause'&&e.kind==='shot')`,5000);
      await q.tap(page,'Escape');const paused=await read();await h.delay(120);const pausedLater=await read();
      check('pause_silences_voices_and_releases_fire',paused.mission.paused&&paused.stats.active===0&&!paused.held&&paused.time===pausedLater.time,{paused,pausedLater});
      await mouse(page,p,false);await q.click(page,'relay-primary');const count=await ev(`feedbackTrace.events.length`);await advance(330);
      check('resume_does_not_resume_held_fire',await ev(`feedbackTrace.events.length===${count}&&!${S}.pointerFireActive`));
      p=await pointer(page,S,{x:1540,y:1380});await stamp('blur');await mouse(page,p,true);
      await q.wait(page,`feedbackTrace.events.some(e=>e.label==='blur'&&e.kind==='shot')`,5000);
      part.fixtures.push({type:'window_blur_lifecycle_event',notes:'Dispatches browser blur event; actual input remains CDP keyboard/mouse.'});
      await ev(`window.dispatchEvent(new Event('blur'))`);state=await read();
      check('blur_silences_voices_pauses_and_releases_fire',state.mission.paused&&!state.held&&state.stats.active===0,state);
      await mouse(page,p,false);await q.click(page,'relay-primary');const afterBlur=await ev(`feedbackTrace.events.length`);await advance(330);
      check('focus_resume_does_not_auto_fire',await ev(`feedbackTrace.events.length===${afterBlur}&&!${S}.pointerFireActive`));

      await hostile('lethal',12);await q.wait(page,`${S}.mission.phase==='lost'`,5000);
      const generation=await ev(`${S}.loadGeneration`);await q.click(page,'relay-primary');
      await q.wait(page,`${S}.ready&&${S}.loadGeneration>${generation}&&${S}.mission.phase==='briefing'`,30000);
      const restarted=await ev(`({settings:SilverWolfFeedback.settings,panels:document.querySelectorAll('[data-feedback-panel]').length,controls:document.querySelectorAll('[data-feedback-setting]').length,stats:SilverWolfFeedback.stats})`);
      check('restart_retains_one_settings_panel_and_silence',restarted.panels===1&&restarted.controls===4&&restarted.stats.active===0,restarted);
      await q.click(page,'relay-primary');await q.wait(page,`${S}.mission.phase==='approach'`,3000);await observe();await position();
      const restartAudio=(await read()).stats;e=await shoot('restarted_shot',{x:1540,y:1380});state=await read();
      check('restart_does_not_duplicate_feedback_binding',e.filter(x=>x.kind==='shot').length===1&&state.stats.played-restartAudio.played===1,{events:e,before:restartAudio,after:state.stats});
      await q.click(page,'relay-pause');await shotImage(page,out,`${protocol}_${entry}_settings`);
    }
    check('no_runtime_errors',page.errors.length===0,page.errors);
    part.events=await ev(`feedbackTrace.events`);part.final=await read();
  }catch(error){part.error=error.stack;part.lastState=await read().catch(()=>null);part.uiTrace=await ev('feedbackUiTrace').catch(()=>[]);await shotImage(page,out,`${protocol}_${entry}_failure`).catch(()=>{});}
  finally{
    part.errors=page.errors;
    // Closing only the CDP websocket leaves Phaser rendering in the old target.
    await page.send('Page.navigate',{url:'about:blank'}).catch(()=>{});
    await page.send('Page.close').catch(()=>{});page.close();
  }
  return part;
}
async function main(){
  const protocol=option('--protocol','both'),entry=option('--entry','both');
  if(!['both','file','http'].includes(protocol)||!['both','index','training'].includes(entry))throw Error('Use --protocol both|file|http and --entry both|index|training');
  const protocols=protocol==='both'?['file','http']:[protocol],entries=entry==='both'?['index','training']:[entry];
  const out=path.resolve(option('--out',`references/silverwolf/review/feedback_runtime_${new Date().toISOString().replace(/[:.]/g,'-')}`));
  await h.reserveOutput(out);
  const report={created:new Date().toISOString(),scope:'M1-06 targeted feedback in file and HTTP, real input plus explicit collision fixtures; normal simulation clock.',sourceHashes:{},pages:[]};
  for(const f of ['public/game.js','public/relay-scene.js','public/combat-feedback.js','public/combat-feedback.css','public/relay-ui.js','public/index.html','public/training.html','tools/test_feedback_runtime_browser.cjs']){
    try{report.sourceHashes[f]=createHash('sha256').update(await fs.readFile(path.join(ROOT,f))).digest('hex');}catch(error){if(error.code!=='ENOENT')throw error;}
  }
  await fs.copyFile(__filename,path.join(out,'test_runner.cjs'),1);
  let browser,server;
  try{
    if(protocols.includes('http'))server=await h.startServer(path.join(ROOT,'public'));
    browser=await h.launchBrowser();
    for(const protocol of protocols)for(const entry of entries){
      const page=await h.newPage(browser),url=protocol==='file'?pathToFileURL(path.join(ROOT,`public/${entry}.html`)).href:new URL(`${entry}.html`,server.url).href;
      const part=await audit(page,entry,protocol,url,out);report.pages.push(part);
      console.log(JSON.stringify({protocol,entry,checks:part.checks.length,failed:part.checks.filter(c=>!c.pass).map(c=>c.id),error:part.error||null}));
    }
  }catch(error){report.error=error.stack;}
  finally{
    if(server)await server.close();
    if(browser){const control=h.connect(browser.ws);try{await control.opened;await control.send('Browser.close');}catch{}finally{control.close();}if(browser.child.exitCode===null)browser.child.kill();}
    report.summary={checks:report.pages.reduce((n,p)=>n+p.checks.length,0),failed:report.pages.flatMap(p=>[...p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}/${p.entry}: ${c.id}`),...(p.error?[`${p.protocol}/${p.entry}: ${p.error}`]:[])])};
    if(report.error)report.summary.failed.push(report.error);
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    console.log(JSON.stringify({out,...report.summary},null,2));if(report.summary.failed.length)process.exitCode=1;
  }
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});

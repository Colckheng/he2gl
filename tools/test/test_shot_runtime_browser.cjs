/* Real CDP input; weaponfire observes creation before same-frame collision cleanup.
 * Only asset warming and explicitly labelled position/target fixtures write game state.
 * No controller, collision, clock, input, damage, or firing methods are replaced.
 */
const fs = require('node:fs/promises'), path = require('node:path');
const {createHash} = require('node:crypto');
const {pathToFileURL} = require('node:url');
const h = require('../harness/capture_silverwolf_baseline.cjs');
const q = require('../harness/check_relay_scene.cjs');
const ROOT = path.resolve(__dirname, '../..');
const args = process.argv.slice(2);
const option = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const unit = v => {const n=Math.hypot(v.x,v.y);return {x:v.x/n,y:v.y/n};};
const subtract = (a,b) => ({x:a.x-b.x,y:a.y-b.y});
const dot = (a,b) => a.x*b.x+a.y*b.y;
const cross = (a,b) => a.x*b.y-a.y*b.x;

async function pointer(page,S,point,type='mouseMoved',buttons=0) {
  const screen=await h.evaluate(page,`(() => {
    const s=${S},cam=s.cameras.main,r=s.game.canvas.getBoundingClientRect(),p=${JSON.stringify(point)};
    const v=cam.matrix.transformPoint(p.x-cam.scrollX,p.y-cam.scrollY);
    const x=r.left+v.x*r.width/s.game.scale.gameSize.width,y=r.top+v.y*r.height/s.game.scale.gameSize.height;
    return {x,y,element:document.elementFromPoint(x,y)?.tagName};
  })()`);
  if(screen.element!=='CANVAS')throw Error('Pointer fixture misses canvas: '+JSON.stringify(screen));
  delete screen.element;
  await page.send('Input.dispatchMouseEvent',{type,...screen,button:type==='mouseMoved'?'none':'left',buttons,clickCount:type==='mouseMoved'?0:1});
  return screen;
}
async function mouse(page,screen,down) {
  await page.send('Input.dispatchMouseEvent',{type:down?'mousePressed':'mouseReleased',...screen,button:'left',buttons:down?1:0,clickCount:1});
}
async function screenshot(page,out,name) {
  const data=await page.send('Page.captureScreenshot',{format:'png'});
  await fs.writeFile(path.join(out,name+'.png'),Buffer.from(data.data,'base64'),{flag:'wx'});
}
function alignment(shot) {
  const velocity=unit(shot.bullet.velocity),from=shot.shot.origin;
  const forward=shot.flash&&unit(subtract(shot.flash.to,shot.flash.from));
  const trail=shot.trail&&unit(subtract(shot.trail.from,shot.trail.to));
  return {spawnError:shot.pose?.muzzle?distance(shot.bullet.spawn,shot.pose.muzzle):null,originError:distance(from,shot.bullet.spawn),
    velocityError:distance(velocity,shot.shot.vector),speedError:Math.abs(Math.hypot(shot.bullet.velocity.x,shot.bullet.velocity.y)-shot.weapon.bulletSpeed),
    trailOriginError:shot.trail?distance(shot.trail.from,from):null,flashOriginError:shot.flash?distance(shot.flash.from,from):null,
    trailDirectionError:trail?distance(trail,velocity):null,flashDirectionError:forward?distance(forward,velocity):null,
    targetDirectionError:shot.shot.target?distance(unit(subtract(shot.shot.target,from)),velocity):null};
}
function aligned(shot,targetRequired=true) {
  const a=alignment(shot);
  return !shot.shot.blockedAt&&shot.trail&&shot.flash&&Object.entries(a)
    .filter(([key])=>targetRequired||key!=='targetDirectionError').every(([,value])=>value!==null&&value<1e-6);
}

async function audit(page,entry,protocol,url,out) {
  const S=entry==='index'?'neonRelay.getScene()':'silverWolfActionDemo.getScene()';
  const part={entry,protocol,url,checks:[],errors:page.errors,fixtures:[]};
  const prefix=protocol+'_'+entry;
  const check=(id,pass,evidence)=>{part.checks.push({id,pass:!!pass,evidence});};
  const label=name=>h.evaluate(page,`window.shotLabel=${JSON.stringify(name)}`);
  const shots=name=>h.evaluate(page,`shotTrace.shots.filter(r=>r.label===${JSON.stringify(name)})`);
  const state=()=>h.evaluate(page,`(() => {const s=${S};return {time:s.simulationTime,x:s.player.x,y:s.player.y,
    vx:s.player.body.velocity.x,vy:s.player.body.velocity.y,hits:s.hits,hp:s.hp,nextShotAt:s.nextShotAt,paused:s.mission?.paused||false,
    held:s.pointerFireActive,aim:s.aimState,muzzle:s.weaponPose?.muzzle,
    bullets:s.bullets.map(b=>({x:b.x,y:b.y,life:b.life,bornAt:b.bornAt})),
    targets:s.targets.map(e=>({id:e.targetId,x:e.x,y:e.y,hp:e.hp,active:e.active})),
    enemyShots:(s.enemyShots||[]).map(b=>({x:b.x,y:b.y,life:b.life,bornAt:b.bornAt})),count:shotTrace.shots.length};})()`);
  const position=async(x=1300,y=1380)=>{
    part.fixtures.push({type:'player_position',x,y});
    await h.evaluate(page,`(() => {const s=${S};s.player.body.reset(${x},${y});s.footBefore={x:${x},y:${y}+(s.footOffset?.()||0)};
      s.locomotionPosition={x:${x},y:${y}};s.cameras.main.centerOn(${x},${y});document.getElementById('game-root').focus({preventScroll:true});})()`);
    await h.delay(120);
  };
  const aimRelative=async(dx,dy)=>{
    const s=await state();const p=await pointer(page,S,{x:s.x+dx,y:s.y+dy});await h.delay(60);return p;
  };
  const warm=async direction=>{
    await h.evaluate(page,`(async()=>{const s=${S};for(const action of ['idle_armed_primary','shoot_stand_primary','shoot_run_primary'])
      await s.ensure3DCache().request(SILVERWOLF_3D_ACTIONS.clips[action][${JSON.stringify(direction)}]);})()`);
  };
  const hold=async(name,screen,duration=410)=>{
    const start=(await state()).time;
    await label(name);await mouse(page,screen,true);
    // Observe natural simulation progress; slow rendering is not missing shots.
    try{await q.wait(page,`${S}.simulationTime>=${start+duration}`,10000);}finally{await mouse(page,screen,false);}
    await h.delay(70);return shots(name);
  };
  const single=async(name,screen)=>{
    await q.wait(page,`${S}.simulationTime>=${S}.nextShotAt`,5000);
    await label(name);await mouse(page,screen,true);
    try{await q.wait(page,`shotTrace.shots.some(r=>r.label===${JSON.stringify(name)})`,3000);}
    finally{await mouse(page,screen,false);}
    return shots(name);
  };
  const targetFixture=async(points)=>{
    part.fixtures.push({type:'stationary_targets',points,hp:10,notes:'Real scene targets; no movement route or attacks in this isolated collision fixture.'});
    await h.evaluate(page,`(() => {const s=${S},points=${JSON.stringify(points)};
      for(const b of s.bullets)b.destroy();s.bullets=[];
      for(const e of s.targets)e.destroy();s.targets=[];
      if(s.isMission){s.spawnWave(1);while(s.targets.length>points.length)s.targets.pop().destroy();
        s.targets.forEach((e,i)=>{e.setPosition(points[i].x,points[i].y+28);Object.assign(e,{hp:10,maxHp:10,spawnAt:0,nextAttack:Infinity,route:[],repathAt:Infinity,windup:null});});
      }else points.forEach((p,i)=>{const e=s.add.circle(p.x,p.y,25,0xff8866);Object.assign(e,{hp:10,radius:32,pulse:0,hitPulse:0,targetId:9000+i});s.targets.push(e);});
    })()`);
  };
  try {
    await page.send('Page.navigate',{url});
    await q.wait(page,entry==='index'?'Boolean(window.neonRelay?.getScene()?.ready)':'Boolean(window.silverWolfActionDemo?.getScene()?.player)',30000);
    if(entry==='index')await q.click(page,'relay-primary');else await q.click(page,'guide-toggle');
    await h.evaluate(page,`(async()=>{const s=${S};
      for(const action of ['idle_armed_primary','run_armed_primary','shoot_stand_primary','shoot_run_primary','charged_shot_primary'])
        for(const direction of ['right','down_right','left'])await s.ensure3DCache().request(SILVERWOLF_3D_ACTIONS.clips[action][direction]);
      for(const e of s.targets)e.destroy();s.targets=[];
      window.shotLabel='setup';window.shotTrace={shots:[],frames:[]};
      const clone=v=>v==null?null:JSON.parse(JSON.stringify(v)),tracked=new Map();let sequence=0;
      s.events.on('weaponfire',({bullet,trail,flash,shot})=>{
        const record={id:++sequence,label:shotLabel,time:s.simulationTime,frame:s.game.loop.frame,
          player:{x:s.player.x,y:s.player.y,vx:s.player.body.velocity.x,vy:s.player.body.velocity.y},
          action:s.activeActionId,displayFrame:s.displayed3D?.frame,aim:clone(s.aimState),
          pose:clone({muzzle:s.weaponPose?.muzzle,grip:s.weaponPose?.grip,vector:s.weaponPose?.vector,frame:s.weaponPose?.runFrame}),
          weapon:clone({id:s.currentWeaponId,shotInterval:SILVERWOLF_CONFIG.weapons[s.currentWeaponId].shotInterval,
            bulletSpeed:SILVERWOLF_CONFIG.weapons[s.currentWeaponId].bulletSpeed||SILVERWOLF_CONFIG.bulletSpeed}),
          bullet:{spawn:clone(bullet.spawn),position:{x:bullet.x,y:bullet.y},velocity:{x:bullet.vx,y:bullet.vy},bornAt:bullet.bornAt,life:bullet.life,visible:bullet.visible},
          shot:clone(shot),trail:trail?{from:{x:trail.geom.x1,y:trail.geom.y1},to:{x:trail.geom.x2,y:trail.geom.y2}}:null,
          flash:clone(flash?.shotLine)};
        shotTrace.shots.push(record);tracked.set(bullet,record);
      });
      s.events.on('postupdate',()=>{
        for(const [bullet,record] of tracked)if(!s.bullets.includes(bullet)){
          record.removed={time:s.simulationTime,frame:s.game.loop.frame,sameFrame:s.game.loop.frame===record.frame};tracked.delete(bullet);
        }
        shotTrace.frames.push({label:shotLabel,time:s.simulationTime,frame:s.game.loop.frame,x:s.player.x,y:s.player.y,
          vx:s.player.body.velocity.x,vy:s.player.body.velocity.y,action:s.activeActionId,displayFrame:s.displayed3D?.frame,
          muzzle:clone(s.weaponPose?.muzzle),hits:s.hits,paused:s.mission?.paused||false,held:s.pointerFireActive,
          targets:s.targets.map(e=>({id:e.targetId,hp:e.hp})),bullets:s.bullets.length});
      });
    })()`);
    part.fixtures.push({type:'asset_warming_and_empty_floor',actions:['idle','run','shoot_stand','shoot_run','charged'],directions:['right','down_right','left'],notes:'Down-facing shots are warmed on demand to respect the runtime texture cache limit.'});
    await position();await warm('right');

    let screen=await aimRelative(260,0),sample=await hold('offset_standing',screen);
    check('standing_muzzle_origin_and_all_effects_share_target_ray',sample.length>=2&&sample.every(r=>aligned(r)),sample.map(r=>({id:r.id,reason:r.shot.reason,errors:alignment(r)})));
    check('standing_fixture_exposes_player_to_muzzle_offset',sample.some(r=>r.shot.target&&Math.abs(cross(unit(subtract(r.shot.target,r.player)),r.shot.vector))>.01),sample.map(r=>({player:r.player,muzzle:r.pose.muzzle,target:r.shot.target})));
    screen=await aimRelative(230,Math.tan(23*Math.PI/180)*230);sample=await hold('oblique_standing',screen);
    check('oblique_shot_keeps_continuous_target_ray',sample.length>=2&&sample.every(r=>aligned(r))&&sample.some(r=>Math.abs(r.shot.vector.y)>.05),sample.map(r=>({id:r.id,errors:alignment(r),vector:r.shot.vector})));

    await position();screen=await aimRelative(260,30);await q.key(page,'d',true);
    sample=await hold('moving_fire',screen,530);await q.key(page,'d',false);await h.delay(140);
    check('running_fire_uses_each_current_frame_muzzle',sample.length>=3&&sample.every(r=>aligned(r))&&sample.some(r=>r.player.vx>0)&&
      new Set(sample.map(r=>r.displayFrame)).size>1&&distance(sample[0].player,sample[sample.length-1].player)>20,
      sample.map(r=>({id:r.id,action:r.action,frame:r.displayFrame,player:r.player,muzzle:r.pose.muzzle,errors:alignment(r)})));

    await position();await aimRelative(260,0);screen=await aimRelative(-2,0);sample=await hold('near_fallback',screen);
    check('near_cursor_preserves_forward_continuous_aim',sample.length>=2&&sample.every(r=>r.aim.near&&!r.shot.target&&dot(r.shot.vector,r.aim.vector)>.999999&&aligned(r,false)),sample.map(r=>({id:r.id,reason:r.shot.reason,aim:r.aim,vector:r.shot.vector,errors:alignment(r)})));
    await aimRelative(260,0);screen=await aimRelative(25,0);sample=await hold('behind_muzzle_fallback',screen);
    check('cursor_behind_muzzle_never_reverses_fire',sample.length>=2&&sample.every(r=>dot(r.shot.vector,r.aim.vector)>.999999&&aligned(r,false))&&
      sample.some(r=>r.aim.target&&dot(subtract(r.aim.target,r.pose.muzzle),r.aim.vector)<=0),
      sample.map(r=>({id:r.id,reason:r.shot.reason,aim:r.aim,muzzle:r.pose.muzzle,vector:r.shot.vector,errors:alignment(r)})));

    screen=await aimRelative(260,0);await label('rapid_release_press');
    for(let i=0;i<15;i++){await mouse(page,screen,true);await h.delay(23);await mouse(page,screen,false);await h.delay(19);}
    sample=await shots('rapid_release_press');
    const intervals=sample.slice(1).map((r,i)=>({from:sample[i].id,to:r.id,elapsed:r.bullet.bornAt-sample[i].bullet.bornAt,required:r.weapon.shotInterval}));
    check('rapid_release_press_respects_weapon_interval',sample.length>=3&&intervals.every(r=>r.elapsed+1e-6>=r.required),{count:sample.length,intervals});

    if(entry==='training'){
      await q.wait(page,`!${S}.actionLock`);screen=await aimRelative(250,60);await label('charged_shot');await q.tap(page,'c');
      await q.wait(page,`shotTrace.shots.some(r=>r.label==='charged_shot')`,7000);sample=await shots('charged_shot');
      const events=await h.evaluate(page,`${S}.actionEvents.filter(e=>e.actionId==='charged_shot_primary'&&e.type==='fire')`);
      check('charged_event_uses_real_projectile_vector',sample.length===1&&aligned(sample[0])&&events.length===1&&
        distance(events[0].vector,sample[0].shot.vector)<1e-6&&distance(events[0].muzzle,sample[0].bullet.spawn)<1e-6,{shots:sample.map(r=>({id:r.id,errors:alignment(r),shot:r.shot})),events});
      await q.wait(page,`!${S}.actionLock`,7000);
    }else{
      screen=await aimRelative(260,0);await label('pause_start');await mouse(page,screen,true);await q.key(page,'d',true);
      await q.wait(page,`shotTrace.shots.some(r=>r.label==='pause_start')`);await q.tap(page,'Escape');
      const paused=await state();await label('paused');await h.delay(240);const frozen=await state();
      check('formal_pause_freezes_simulation_and_projectiles',paused.paused&&frozen.paused&&paused.time===frozen.time&&
        paused.nextShotAt===frozen.nextShotAt&&JSON.stringify(paused.bullets)===JSON.stringify(frozen.bullets)&&paused.count===frozen.count,{paused,frozen});
      await q.key(page,'d',false);await q.tap(page,'Escape');await label('pause_resumed');await h.delay(320);const resumed=await state();
      check('formal_resume_does_not_restore_old_fire_or_movement',!resumed.paused&&resumed.time>frozen.time&&resumed.count===frozen.count&&!resumed.held&&
        resumed.vx===0&&resumed.vy===0&&distance(resumed,frozen)<1e-6,resumed);
      await mouse(page,screen,false);

      await position(1000,1275);await warm('down');screen=await aimRelative(0,200);sample=await single('fire_away_from_cover',screen);
      check('exposed_muzzle_can_fire_away_from_cover',sample.length===1&&!sample[0].shot.blockedAt&&sample[0].bullet.visible&&aligned(sample[0]),
        sample.map(r=>({id:r.id,player:r.player,pose:r.pose,shot:r.shot,errors:alignment(r)})));

      await position(800,1150);await warm('right');await targetFixture([{x:1230,y:1100}]);
      screen=await pointer(page,S,{x:1230,y:1100});await h.delay(70);let before=await state();sample=await single('wall_travel',screen);
      await q.wait(page,`${S}.bullets.length===0`,3000);await h.delay(200);let after=await state();
      check('wall_blocks_real_mouse_projectile_before_target',sample.length===1&&!sample[0].shot.blockedAt&&after.hits===before.hits&&after.targets[0].hp===10,
        {shots:await shots('wall_travel'),before,after});

      await position(900,1140);await targetFixture([{x:1230,y:1080}]);
      screen=await pointer(page,S,{x:1230,y:1080});await h.delay(70);before=await state();sample=await single('muzzle_in_cover',screen);
      await q.wait(page,`${S}.bullets.length===0`,3000);await h.delay(120);after=await state();sample=await shots('muzzle_in_cover');
      check('obstructed_muzzle_has_no_flash_trail_or_damage',sample.length===1&&sample[0].shot.blockedAt&&!sample[0].bullet.visible&&
        sample[0].bullet.life===0&&sample[0].trail===null&&sample[0].flash===null&&after.hits===before.hits&&after.targets[0].hp===10,
        {shots:sample,before,after});
      check('creation_observer_captures_same_frame_destroyed_bullet',sample.length===1&&sample[0].removed?.sameFrame,sample.map(r=>({id:r.id,createdFrame:r.frame,removed:r.removed})));

      await position();await targetFixture([]);
      // Projectile fixtures use actual update/collision/damage and natural frame time.
      // A 1 ms projectile at 240 px/s can move 0.24 px, short of the 5 px hit gap.
      for(const life of [1,100]){
        const before=await state(),fixture=await h.evaluate(page,`(() => {const s=${S};
          const b=s.add.circle(s.player.x-30,s.player.y-25,7,0xff9580);
          Object.assign(b,{vx:240,vy:0,life:${life},bornAt:s.simulationTime});s.enemyShots.push(b);
          return {life:b.life,bornAt:b.bornAt,x:b.x,y:b.y,vx:b.vx,vy:b.vy,player:{x:s.player.x,y:s.player.y},hitGap:5};})()`);
        part.fixtures.push({type:'enemy_projectile_lifetime',...fixture});
        await q.wait(page,`${S}.enemyShots.length===0`,3000);await h.delay(200);const after=await state();
        check(life===1?'expired_enemy_bullet_cannot_travel_past_remaining_life':'live_enemy_bullet_deals_damage_once',
          after.hp===before.hp-(life===1?0:12)&&after.enemyShots.length===0,{fixture,before,after});
      }
    }

    await position();await targetFixture([{x:1510,y:1330},{x:1510,y:1330}]);
    screen=await pointer(page,S,{x:1510,y:1330});await h.delay(70);const beforeHit=await state();sample=await single('single_hit_two_targets',screen);
    await q.wait(page,`${S}.bullets.length===0`,3000);await h.delay(450);const afterHit=await state();
    check('one_projectile_settles_exactly_one_hit_on_overlapping_targets',sample.length===1&&afterHit.hits-beforeHit.hits===1&&
      afterHit.targets.map(t=>t.hp).sort((a,b)=>a-b).join(',')==='9,10',
      {shots:await shots('single_hit_two_targets'),before:beforeHit,after:afterHit});
    check('no_browser_runtime_errors',page.errors.length===0,page.errors);
    await screenshot(page,out,prefix);
  }catch(error){part.error=error.stack;part.lastState=await state().catch(()=>null);await screenshot(page,out,prefix+'_failure').catch(()=>{});}
  finally{
    const trace=await h.evaluate(page,'window.shotTrace||{shots:[],frames:[]}').catch(()=>({shots:[],frames:[]}));
    part.traceFile=prefix+'_trace.json';part.shotCount=trace.shots.length;part.frameCount=trace.frames.length;
    await fs.writeFile(path.join(out,part.traceFile),JSON.stringify(trace,null,2)+'\n',{flag:'wx'});
    // Disconnecting CDP alone leaves a live Phaser scene rendering in the tab.
    await page.send('Page.navigate',{url:'about:blank'}).catch(()=>{});page.close();
  }
  return part;
}

async function main() {
  const out=path.resolve(ROOT,option('--out',`references/silverwolf/review/shot_runtime_20261001_${Date.now()}`));
  const protocol=option('--protocol','both');
  if(!['both','file','http'].includes(protocol))throw Error('--protocol must be both, file, or http');
  const protocols=protocol==='both'?['file','http']:[protocol];
  const entry=option('--entry','both');
  if(!['both','training','index'].includes(entry))throw Error('--entry must be both, training, or index');
  const entries=entry==='both'?['training','index']:[entry];
  await h.reserveOutput(out);
  const report={date:new Date().toISOString(),scope:'M1-05 real keyboard/mouse firing in training and formal mission; creation-time weaponfire event and postupdate observations',
    exclusions:'No controller/clock/collision patches; no 64-combination matrix; stationary enemies and player positions are explicit fixtures, not a natural mission playthrough.',sourceHashes:{},pages:[]};
  for(const file of ['public/game.js','public/relay-scene.js','public/aim-input.js','public/action-rules.js','public/relay-rules.js','tools/test_shot_runtime_browser.cjs'])
    report.sourceHashes[file]=createHash('sha256').update(await fs.readFile(path.join(ROOT,file))).digest('hex');
  await fs.copyFile(__filename,path.join(out,'test_runner.cjs'),1);
  let browser,server;
  try {
    if(protocols.includes('http'))server=await h.startServer(path.join(ROOT,'public'));
    browser=await h.launchBrowser();
    for(const protocol of protocols)for(const entry of entries){
      const page=await h.newPage(browser),url=protocol==='file'?pathToFileURL(path.join(ROOT,`public/${entry}.html`)).href:new URL(entry+'.html',server.url).href;
      const part=await audit(page,entry,protocol,url,out);report.pages.push(part);
      console.log(JSON.stringify({entry,protocol,checks:part.checks.length,failed:part.checks.filter(c=>!c.pass).map(c=>c.id),error:part.error||null}));
    }
  }catch(error){report.error=error.stack;}
  finally{
    if(server)await server.close();
    if(browser){const control=h.connect(browser.ws);try{await control.opened;await control.send('Browser.close');}catch{}finally{control.close();}if(browser.child.exitCode===null)browser.child.kill();}
    report.summary={checks:report.pages.reduce((sum,p)=>sum+p.checks.length,0),shots:report.pages.reduce((sum,p)=>sum+p.shotCount,0),
      failed:report.pages.flatMap(p=>[...p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}/${p.entry}: ${c.id}`),...(p.error?[`${p.protocol}/${p.entry}: ${p.error}`]:[])])};
    if(report.error)report.summary.failed.push(report.error);
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    console.log(JSON.stringify({out,...report.summary},null,2));if(report.summary.failed.length)process.exitCode=1;
  }
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={alignment,aligned};

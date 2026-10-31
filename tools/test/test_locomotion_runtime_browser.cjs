/* Actual keyboard locomotion trace; no controller/timing behavior is patched. */
const fs = require('node:fs/promises'), path = require('node:path');
const {pathToFileURL} = require('node:url');
const h = require('../harness/capture_silverwolf_baseline.cjs'), q = require('../harness/check_relay_scene.cjs');
const ROOT = path.resolve(__dirname, '../..');
const DIRECTIONS = {right:['d'],up_right:['w','d'],up:['w'],up_left:['w','a'],left:['a'],down_left:['s','a'],down:['s'],down_right:['s','d']};
const args = process.argv.slice(2);
const option = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
async function screenshot(page,out,name) {
  const r=await page.send('Page.captureScreenshot',{format:'png'});
  await fs.writeFile(path.join(out,`${name}.png`),Buffer.from(r.data,'base64'));
}
async function main() {
  const out = path.resolve(ROOT, option('--out', `references/silverwolf/review/locomotion_runtime_${Date.now()}`));
  await h.reserveOutput(out);
  const report = {scope:'Actual WASD keyboard, eight directions, release and rapid restart; postupdate observations only', pages:[]};
  const protocols = option('--protocol','file') === 'both' ? ['file','http'] : [option('--protocol','file')];
  const server = protocols.includes('http') ? await h.startServer(path.join(ROOT,'public')) : null;
  const browser = await h.launchBrowser();
  try {
    for (const protocol of protocols) for (const entry of ['training','index']) {
      const page = await h.newPage(browser), part = {protocol, entry, errors:page.errors}; report.pages.push(part);
      const imagePrefix = `${protocol}_${entry}`;
      const S = entry === 'index' ? 'neonRelay.getScene()' : 'silverWolfActionDemo.getScene()';
      try {
        const url = protocol === 'file' ? pathToFileURL(path.join(ROOT, `public/${entry}.html`)).href
          : new URL(`${entry}.html`,server.url).href;
        await page.send('Page.navigate', {url});
        await q.wait(page, entry === 'index' ? 'Boolean(window.neonRelay?.getScene()?.ready)' : 'Boolean(window.silverWolfActionDemo?.getScene()?.player)');
        if (entry === 'index') await q.click(page,'relay-primary');
        await h.evaluate(page, `(() => {
          const s=${S}; window.locomotionTrace=[]; window.locomotionLabel='initial';
          s.events.on('postupdate', () => {
            const p=s.player, c=s.displayed3D?.clip, b=p.body, f=p.frame;
            const sockets=c?.weaponFrames[s.displayed3D?.frame], pose=s.weaponPose;
            const k=c ? c.displayScale*c.frameSize/c.logicalSize : 0;
            const socketError=sockets&&pose ? Math.hypot(
              pose.muzzle.x-pose.grip.x-(sockets.muzzle.x-sockets.grip.x)*k,
              pose.muzzle.y-pose.grip.y-(sockets.muzzle.y-sockets.grip.y)*k) : null;
            locomotionTrace.push({label:locomotionLabel,time:s.simulationTime,action:s.activeActionId,stance:s.state.stance,
              direction:s.lastDirection,x:p.x,y:p.y,vx:b.velocity.x,vy:b.velocity.y,
              elapsed:s.bodyActionElapsed,phase:s.locomotionPhase??null,cycle:c?.cycleMs,
              stride:c?.locomotion?.stridePixels||null,
              stop:s.locomotionStop?{elapsed:s.locomotionStop.elapsed,variant:s.locomotionStop.variant}:null,
              stopMisses:s.locomotionStopMisses||0,
              texture:p.texture.key,frame:p.frame.name,loading:s.displayed3D?.loading,
              scale:[p.scaleX,p.scaleY],origin:[p.originX,p.originY],rotation:p.rotation,
              blend:s.playerBlend.alpha,bullets:s.bullets.length,shadow:[s.playerShadow.x-p.x,s.playerShadow.y-p.y],
              collider:[b.width,b.height],cache:s.ensure3DCache().status().loaded,
              sourceSize:[f.realWidth,f.realHeight],expectedSourceSize:c?.frameSize,
              trim:c?.packedFrame ? [f.x,f.y,f.width,f.height] : null,
              expectedTrim:c?.packedFrame ? [c.packedFrame.x,c.packedFrame.y,c.packedFrame.width,c.packedFrame.height] : null,
              footOffset:(b.offset.y+b.sourceHeight/2-p.originY*p.height)*p.scaleY,
              socketError});
          });
          document.activeElement?.blur();
        })()`);
        const stage = async (label, keys, ms, previous=[]) => {
          await h.evaluate(page, `window.locomotionLabel=${JSON.stringify(label)}`);
          await Promise.all(previous.filter(k=>!keys.includes(k)).map(k=>q.key(page,k,false)));
          await Promise.all(keys.filter(k=>!previous.includes(k)).map(k=>q.key(page,k,true)));
          await h.delay(ms);
        };
        await h.delay(70);
        let last=[];
        for (const [direction,keys] of Object.entries(DIRECTIONS)) {
          await stage(direction,keys,180,last); last=keys;
          if (direction === 'right' || direction === 'up') await screenshot(page,out,`${imagePrefix}_${direction}`);
        }
        await stage('stop',[],240,last);
        await screenshot(page,out,`${imagePrefix}_stop`);
        await stage('restart',['d'],110);
        await stage('short_stop',[],65,['d']);
        await stage('short_restart',['d'],150);
        await stage('settle',[],300,['d']);
        if (option('--expect','before') === 'after') {
          // Asset preload fixture isolates input cancellation from first-use shooting downloads.
          await h.evaluate(page, `(async () => {const s=${S};for(const action of ['shoot_stand_primary','shoot_run_primary'])
            await s.ensure3DCache().request(SILVERWOLF_3D_ACTIONS.clips[action].right);})()`);
          await stage('attack_prep',['d'],180);
          await stage('attack_stop',[],45,['d']);
          await stage('stop_attack',[' '],110);
          await stage('shoot_move',[' ','d'],150,[' ']);
          await stage('run_after_shoot',['d'],150,[' ','d']);
          await stage('attack_settle',[],200,['d']);
        }
        if (entry === 'training' && option('--expect','before') === 'after') {
          for (const [stance,key] of [['unarmed','x'],['secondary','2'],['melee','3']]) {
            await q.tap(page,key);
            await q.wait(page,`${S}.state.stance==='${stance}'&&!${S}.actionLock`);
            for (const [direction,keys] of Object.entries(DIRECTIONS)) {
              await stage(`${stance}_${direction}`,keys,150);
              await stage(`${stance}_${direction}_stop`,[],170,keys);
            }
          }
        }
        if (entry === 'index') {
          // Explicit fixture below a supply crate; only the positioning is synthetic.
          await h.evaluate(page, `(() => {const s=${S};s.player.body.reset(540,1180);s.footBefore={x:540,y:1180};})()`);
          await stage('wall_approach',['w'],350);
          await stage('wall_hold',['w'],350,['w']);
          await stage('wall_release',[],150,['w']);
        }
        part.trace=await h.evaluate(page,'locomotionTrace');
        const runs=part.trace.filter(r=>r.action?.includes('run'));
        part.summary={frames:part.trace.length,runFrames:runs.length,loadingRunFrames:runs.filter(r=>r.loading).length,
          loadingSimulationMs:part.trace.reduce((n,r,i)=>n+(r.loading&&r.action?.includes('run')&&i?Math.max(0,r.time-part.trace[i-1].time):0),0),
          directions:[...new Set(runs.map(r=>r.direction))],
          constantScale:part.trace.every(r=>JSON.stringify(r.scale)===JSON.stringify(part.trace[0].scale)),
          zeroRotationBlend:part.trace.every(r=>r.rotation===0&&r.blend===0),
          idleAfterStop:part.trace.filter(r=>r.label==='stop').at(-1)?.action,
          stopFrames:part.trace.filter(r=>r.stop).length,stopMisses:part.trace.at(-1)?.stopMisses};
        if (option('--expect','before') === 'after') {
          const checks=part.checks=[];
          const check=(id,pass,evidence)=>{checks.push({id,pass:Boolean(pass),evidence});};
          check('eight_directions_have_no_loading_fallback',part.summary.loadingRunFrames===0&&part.summary.directions.length===8,part.summary);
          check('no_scale_rotation_or_overlay_change',part.summary.constantScale&&part.summary.zeroRotationBlend);
          const registered=part.trace.filter(r=>r.expectedSourceSize);
          check('trimmed_atlas_preserves_virtual_canvas_and_registration',registered.length>20&&registered.every(r=>
            r.sourceSize.every(v=>v===r.expectedSourceSize)&&JSON.stringify(r.trim)===JSON.stringify(r.expectedTrim)
            &&JSON.stringify(r.collider)===JSON.stringify(registered[0].collider)
            &&Math.abs(r.footOffset-registered[0].footOffset)<1e-7),
            {sourceSize:registered[0]?.sourceSize,trim:registered[0]?.trim,collider:registered[0]?.collider,footOffset:registered[0]?.footOffset});
          const socketErrors=registered.map(r=>r.socketError).filter(v=>v!==null);
          check('weapon_sockets_keep_logical_coordinates_after_crop',socketErrors.length>20&&Math.max(...socketErrors)<1e-7,
            {samples:socketErrors.length,maxError:Math.max(...socketErrors)});
          check('every_release_has_a_ready_settle_clip',part.summary.stopMisses===0,{misses:part.summary.stopMisses});
          const phaseErrors=[];
          for(let i=2;i<part.trace.length;i++) {
            const r=part.trace[i],p=part.trace[i-1],p2=part.trace[i-2];
            if(!r.action?.includes('run')||!p.action?.includes('run')||!r.stride)continue;
            const distance=Math.hypot(p.x-p2.x,p.y-p2.y);
            if(distance>30)continue; // Ignore explicitly marked positioning fixtures.
            const expected=(p.phase+distance/r.stride)%1;
            const difference=Math.abs(expected-r.phase);
            phaseErrors.push(Math.min(difference,1-difference));
          }
          check('distance_driven_phase_survives_turns_and_actions',phaseErrors.length>20&&Math.max(...phaseErrors)<1e-6,{samples:phaseErrors.length,maxError:Math.max(...phaseErrors)});
          const stops=part.trace.filter(r=>r.label==='stop'&&r.stop);
          check('release_uses_authored_stop_before_idle',stops.length>0&&part.summary.idleAfterStop==='idle_armed_primary',stops.map(r=>({elapsed:r.stop.elapsed,frame:r.frame})));
          check('stop_never_adds_physical_velocity',stops.every(r=>r.vx===0&&r.vy===0));
          const restart=part.trace.filter(r=>r.label==='short_restart'&&r.vx>0);
          check('short_restart_cancels_stop_on_first_movement_frame',restart.length>0&&restart.every(r=>!r.stop&&r.action==='run_armed_primary'));
          const attackStop=part.trace.filter(r=>r.label==='attack_stop'&&r.stop);
          const attack=part.trace.filter(r=>r.label==='stop_attack'&&r.action==='shoot_stand_primary');
          // Mission projectiles can hit a nearby crate and disappear in the same frame.
          check('shoot_input_cancels_active_settle_without_lock',attackStop.length>0&&attack.length>0&&attack.every(r=>!r.stop),
            {settleFrames:attackStop.length,attackFrames:attack.length});
          if(entry==='training') for(const stance of ['unarmed','secondary','melee']) {
            const rows=part.trace.filter(r=>r.stance===stance&&r.action?.includes('run'));
            check(`${stance}_eight_directions_ready`,new Set(rows.map(r=>r.direction)).size===8&&rows.every(r=>!r.loading));
            const stopped=part.trace.filter(r=>r.stance===stance&&r.stop);
            // Real diagonal key releases may arrive on adjacent render frames, so a
            // final cardinal step and its authored stop are valid input behavior.
            check(`${stance}_all_eight_movement_releases_play_stop`,Object.keys(DIRECTIONS).every(direction=>
              stopped.some(r=>r.label===`${stance}_${direction}_stop`))&&stopped.every(r=>r.vx===0&&r.vy===0),
              {releaseStages:[...new Set(stopped.map(r=>r.label))],stopDirections:[...new Set(stopped.map(r=>r.direction))]});
          }
          if(entry==='index'){
            const wall=part.trace.filter(r=>r.label==='wall_hold').slice(5);
            check('wall_contact_freezes_distance_driven_gait',wall.length>2&&Math.max(...wall.map(r=>r.phase))-Math.min(...wall.map(r=>r.phase))<1e-7,wall.slice(-3));
          }
        }
        console.log(protocol,entry,JSON.stringify(part.summary));
        if(part.checks)console.log(part.checks.map(c=>`${c.pass?'PASS':'FAIL'} ${c.id}`).join('\n'));
      } catch(error) {part.error=error.stack; console.error(error);}
      finally {page.close();}
    }
  } finally {
    if(server)await server.close();
    const c=h.connect(browser.ws);try {await c.opened;await c.send('Browser.close');}catch{}finally{c.close();}
    if(browser.child.exitCode===null)browser.child.kill();
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));
    if(report.pages.some(p=>p.error||p.errors.length||p.checks?.some(c=>!c.pass)))process.exitCode=1;
    console.log(out);
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});

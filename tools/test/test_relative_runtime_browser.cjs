/* Real CDP input acceptance for the 64 facing/movement pairs.
 * Only initial position/camera and explicitly recorded asset prewarming are fixtures.
 * Controller, collision, animation clocks, input state and phase are never patched.
 */
const fs=require('node:fs/promises'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const h=require('../harness/capture_silverwolf_baseline.cjs'),q=require('../harness/check_relay_scene.cjs');
const ROOT=path.resolve(__dirname,'../..'),args=process.argv.slice(2);
const option=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback;
const OUT=path.resolve(ROOT,option('--out','references/silverwolf/review/m1_batch_c_20260930'));
const KEYS={right:['d'],down_right:['s','d'],down:['s'],down_left:['s','a'],left:['a'],up_left:['w','a'],up:['w'],up_right:['w','d']};
const DIRS=Object.keys(KEYS),ANGLE=Object.fromEntries(DIRS.map((d,i)=>[d,i*Math.PI/4]));
const save=(name,value)=>fs.writeFile(path.join(OUT,name),JSON.stringify(value,null,2)+'\n',{flag:'wx'});
const circular=(a,b)=>Math.min(Math.abs(a-b),1-Math.abs(a-b));
async function mouse(page,S,body){
  const a=ANGLE[body];
  const p=await h.evaluate(page,`(()=>{const s=${S},c=s.cameras.main,r=s.game.canvas.getBoundingClientRect();
    const p=c.matrix.transformPoint(s.player.x+Math.cos(${a})*100-c.scrollX,s.player.y+Math.sin(${a})*100-c.scrollY);
    const x=r.left+p.x*r.width/s.game.scale.gameSize.width,y=r.top+p.y*r.height/s.game.scale.gameSize.height;
    return {x,y,tag:document.elementFromPoint(x,y)?.tagName};})()`);
  if(p.tag!=='CANVAS')throw new Error('Pointer target is not canvas: '+JSON.stringify(p));
  delete p.tag;await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'none',buttons:0,...p});
}
async function observer(page,S){
  await h.evaluate(page,`(()=>{const s=${S};window.relativeRows=[];window.relativeLabel='fixture';
    s.events.on('postupdate',()=>{if(relativeLabel==='fixture')return;
      const p=s.player,b=p.body,c=s.displayed3D?.clip,f=p.frame,d=s.desired3D,l=s.locomotionPosition;
      relativeRows.push({label:relativeLabel,wall:performance.now(),time:s.simulationTime,
        action:s.activeActionId,body:s.lastDirection,move:s.relativeMovementDirection,
        x:p.x,y:p.y,vx:b.velocity.x,vy:b.velocity.y,input:s.readMoveInput(),
        phase:s.locomotionPhase,phasePosition:l?{x:l.x,y:l.y}:null,
        desired:d?.texture,desiredBody:d?.bodyDirection,desiredMove:d?.movementDirection,
        stride:d?.locomotion?.stridePixels,clip:c?.texture,clipBody:c?.bodyDirection,clipMove:c?.movementDirection,
        loading:s.displayed3D?.loading,frame:s.displayed3D?.frame,
        stop:s.locomotionStop?{clip:s.locomotionStop.clip.texture,body:s.locomotionStop.direction,
          move:s.locomotionStop.movementDirection,elapsed:s.locomotionStop.elapsed,variant:s.locomotionStop.variant}:null,
        scale:[p.scaleX,p.scaleY],origin:[p.originX,p.originY],source:[f.realWidth,f.realHeight],
        collider:[b.width,b.height],rotation:p.rotation,blend:s.playerBlend.alpha,
        cache:s.ensure3DCache().status().loaded,loadError:s.clipLoadError||null});
    });})()`);
}
async function main(){
  await h.reserveOutput(OUT);
  const report={created:new Date().toISOString(),scope:'M1-04 real CDP keyboard and pointer; file protocol; 64 pairs on training and mission, run and shoot_run.',
    fixtures:'Between cases only: body.reset, footBefore/locomotionPosition synchronization, camera.centerOn. Warm matrix cases use real asset cache requests; cold loading measured separately. No controller, phase, timing, collision or input-state patches. Helper fixes Math.random seed only.',
    timing:'Each warm pair has 160ms run, 160ms shoot, 50ms release-fire, 120ms release-move observation. CDP/asset loading overhead is additional. Browser samples are not a device performance benchmark.',
    pages:[],sources:[]};
  for(const file of ['public/game.js','public/character-3d.js','public/relay-scene.js','public/assets/data/silverwolf_relative_gaits.json']){
    const b=await fs.readFile(path.join(ROOT,file));report.sources.push({file,sha256:createHash('sha256').update(b).digest('hex')});
  }
  const browser=await h.launchBrowser();
  try{for(const entry of (option('--entry','both')==='both'?['training','index']:[option('--entry','both')])){
    const page=await h.newPage(browser),S=entry==='index'?'neonRelay.getScene()':'silverWolfActionDemo.getScene()';
    const part={entry,checks:[],pairs:[],cold:null,errors:page.errors};report.pages.push(part);
    const check=(id,pass,evidence)=>part.checks.push({id,pass:Boolean(pass),evidence});
    let held=[];
    const keys=async next=>{await Promise.all(held.filter(k=>!next.includes(k)).map(k=>q.key(page,k,false)));
      await Promise.all(next.filter(k=>!held.includes(k)).map(k=>q.key(page,k,true)));held=next;};
    const label=async value=>h.evaluate(page,`window.relativeLabel=${JSON.stringify(value)}`);
    const hold=async(ms,body)=>{const start=performance.now();do{await mouse(page,S,body);await h.delay(Math.min(35,Math.max(1,ms-(performance.now()-start))));}while(performance.now()-start<ms);};
    const fixture=async(x=1300,y=1380)=>{await label('fixture');await keys([]);await h.delay(140);
      await h.evaluate(page,`(()=>{const s=${S};s.player.body.reset(${x},${y});s.footBefore={x:${x},y:${y}};
        s.locomotionPosition={x:${x},y:${y}};s.cameras.main.centerOn(${x},${y});document.getElementById('game-root').focus({preventScroll:true});})()`);await h.delay(50);};
    const warm=async(body,move)=>h.evaluate(page,`(async()=>{const s=${S},m=SILVERWOLF_RELATIVE_GAITS,c=s.ensure3DCache();
      const clips=[m.clips.run_armed_primary.${body}.${move},m.clips.shoot_run_primary.${body}.${move},m.stops.${body}.${move},SILVERWOLF_3D_ACTIONS.clips.shoot_stand_primary.${body}];
      await Promise.all(clips.map(v=>c.request(v,true)));return clips.map(v=>({texture:v.texture,ready:c.has(v)}));})()`);
    const rows=async prefix=>h.evaluate(page,`relativeRows.filter(r=>r.label.startsWith(${JSON.stringify(prefix)}))`);
    try{
      // Aim 100 world pixels away: safely outside near protection, but inside
      // the mission camera bounds even at the end of downward travel.
      await page.send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
      await page.send('Page.navigate',{url:pathToFileURL(path.join(ROOT,`public/${entry}.html`)).href});
      await q.wait(page,entry==='index'?'Boolean(window.neonRelay?.getScene()?.ready)':'Boolean(window.silverWolfActionDemo?.getScene()?.player)',30000);
      if(entry==='index')await q.click(page,'relay-primary');else await q.click(page,'guide-toggle');
      await observer(page,S);await fixture();await mouse(page,S,'up_left');await h.delay(50);
      await label('cold');await keys(['d',' ']);await hold(400,'up_left');await keys([]);await label('fixture');
      const cold=await rows('cold');part.cold={samples:cold.length,loadingSamples:cold.filter(r=>r.loading).length,
        initialDesired:cold[0]?.desired,readySamples:cold.filter(r=>!r.loading&&r.clip?.startsWith('swrel_shoot')).length,
        firstReadyAfterMs:cold.find(r=>!r.loading&&r.clip?.startsWith('swrel_shoot'))?.wall-cold[0]?.wall,
        note:'A separate un-prewarmed pair, not a zero-wait claim; fallback is expected during image decode.'};
      for(const body of DIRS)for(const move of DIRS){
        const id=`${body}/${move}`,record={body,move};part.pairs.push(record);
        await fixture();await mouse(page,S,body);await h.delay(50);record.prewarm=await warm(body,move);
        await label(id+'/run');await keys(KEYS[move]);await hold(160,body);
        await label(id+'/shoot');await keys([...KEYS[move],' ']);await hold(160,body);
        await label(id+'/release_fire');await keys(KEYS[move]);await hold(50,body);
        await label(id+'/stop');await keys([]);await hold(120,body);await label('fixture');
        const sample=await rows(id+'/');
        for(const [stage,action] of [['run','run_armed_primary'],['shoot','shoot_run_primary']]){
          const all=sample.filter(r=>r.label===id+'/'+stage),a=all.filter(r=>r.wall-all[0]?.wall>=40);
          const good=a.length>=2&&a.every(r=>r.action===action&&r.desiredBody===body&&r.desiredMove===move&&
            r.clipBody===body&&r.clipMove===move&&!r.loading);
          check(id+'/'+stage,good,{samples:a.length,actions:[...new Set(a.map(r=>r.action))],
            desired:[...new Set(a.map(r=>r.desired))],displayed:[...new Set(a.map(r=>r.clip))],loading:a.filter(r=>r.loading).length});
        }
        const phaseErrors=[];
        for(let i=1;i<sample.length;i++){
          const r=sample[i],p=sample[i-1];
          if(!r.action?.includes('run')||!p.action?.includes('run')||!r.stride||!r.phasePosition||!p.phasePosition)continue;
          const distance=Math.hypot(r.phasePosition.x-p.phasePosition.x,r.phasePosition.y-p.phasePosition.y);
          phaseErrors.push(circular((p.phase+distance/r.stride)%1,r.phase));
        }
        record.phase={samples:phaseErrors.length,maxError:Math.max(0,...phaseErrors)};
        check(id+'/distance_phase',phaseErrors.length>=3&&record.phase.maxError<1e-6,record.phase);
        const registered=sample.filter(r=>!r.loading);
        const reference=registered[0];
        check(id+'/registration',registered.length>=4&&registered.every(r=>r.source[0]===768&&r.source[1]===768&&
          r.scale.every(v=>Math.abs(v-.5463414634146342)<1e-9)&&r.origin[0]===.5&&r.origin[1]===.7&&
          r.collider.every((v,i)=>Math.abs(v-reference.collider[i])<1e-6)&&r.rotation===0&&r.blend===0),
          {samples:registered.length,source:reference?.source,scale:reference?.scale,origin:reference?.origin,collider:reference?.collider});
        const stopped=sample.filter(r=>r.label===id+'/stop'&&r.stop);
        const firstStop=sample.indexOf(stopped[0]);
        const lastRun=sample.slice(0,firstStop).reverse().find(r=>r.action?.includes('run')&&r.clipMove);
        // Two real diagonal keys may release on adjacent physics frames. The
        // settle must join the last displayed moving pose, including that step.
        const finalMove=lastRun?.clipMove;
        check(id+'/authored_stop',stopped.length>0&&stopped.every(r=>r.stop.body===body&&r.stop.move===finalMove&&
          r.stop.clip===`swrel_stop_${body}_${finalMove}`&&r.vx===0&&r.vy===0),
          {samples:stopped.length,heldMovement:move,finalDisplayedMovement:finalMove,clips:[...new Set(stopped.map(r=>r.stop.clip))],lastAction:sample.at(-1)?.action});
        record.samples=sample.length;
      }
      // Fast stop cancellation: physical input interrupts an in-progress authored settle.
      await fixture();await mouse(page,S,'right');await warm('right','right');
      await label('restart_prep');await keys(['d']);await hold(160,'right');
      await label('short_stop');await keys([]);await hold(40,'right');
      await label('restart');await keys(['d']);await hold(120,'right');
      await label('fire_stop');await keys([]);await hold(40,'right');
      await label('fire_interrupt');await keys([' ']);await hold(140,'right');await keys([]);await label('fixture');
      const short=await rows('short_stop'),restart=(await rows('restart')).filter(r=>r.label==='restart'&&r.vx>0);
      check('restart_interrupts_settle',short.some(r=>r.stop)&&restart.length>1&&restart.every(r=>!r.stop&&r.action==='run_armed_primary'),{settleSamples:short.filter(r=>r.stop).length,movingSamples:restart.length});
      const beforeFire=await rows('fire_stop'),fire=(await rows('fire_interrupt')).filter(r=>r.action==='shoot_stand_primary');
      check('fire_interrupts_settle',beforeFire.some(r=>r.stop)&&fire.length>1&&fire.every(r=>!r.stop),{settleSamples:beforeFire.filter(r=>r.stop).length,shootSamples:fire.length});
      // Rotate body while retaining physical rightward movement and normalized phase.
      await fixture();await warm('right','right');await warm('up_right','right');await mouse(page,S,'right');
      await label('turn');await keys(['d']);await hold(150,'right');await hold(180,'up_right');await keys([]);await label('fixture');
      const turns=await rows('turn'),errors=[];
      for(let i=1;i<turns.length;i++){const r=turns[i],p=turns[i-1];if(!r.stride||!p.action?.includes('run')||!r.action?.includes('run'))continue;
        const distance=Math.hypot(r.phasePosition.x-p.phasePosition.x,r.phasePosition.y-p.phasePosition.y);
        errors.push(circular((p.phase+distance/r.stride)%1,r.phase));}
      check('body_turn_keeps_distance_phase',new Set(turns.filter(r=>r.action?.includes('run')).map(r=>r.desiredBody)).has('up_right')&&errors.length>3&&Math.max(...errors)<1e-6,
        {bodies:[...new Set(turns.map(r=>r.desiredBody))],samples:errors.length,maxError:Math.max(0,...errors)});
      if(entry==='index'){
        await fixture(540,1180);await mouse(page,S,'up');await warm('up','up');
        await label('wall_approach');await keys(['w']);await hold(350,'up');
        await label('wall_hold');await hold(350,'up');await keys([]);await label('fixture');
        const wall=(await rows('wall_hold')).slice(3),phaseRange=wall.length?Math.max(...wall.map(r=>r.phase))-Math.min(...wall.map(r=>r.phase)):null;
        check('collision_freezes_phase',wall.length>=3&&phaseRange<1e-7&&Math.hypot(wall.at(-1).x-wall[0].x,wall.at(-1).y-wall[0].y)<1e-7,
          {samples:wall.length,phaseRange,last:wall.slice(-2)});
      }
      const all=await h.evaluate(page,'relativeRows');await save(entry+'_trace.json',all);
      part.summary={pairs:part.pairs.length,checks:part.checks.length,failed:part.checks.filter(c=>!c.pass).map(c=>c.id),samples:all.length,
        cacheMax:Math.max(...all.map(r=>r.cache)),loadErrors:[...new Set(all.map(r=>r.loadError).filter(Boolean))]};
      const screenshot=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(OUT,entry+'.png'),Buffer.from(screenshot.data,'base64'));
    }catch(e){part.error=e.stack;await save(entry+'_partial_trace.json',await h.evaluate(page,'window.relativeRows||[]').catch(()=>[]));}
    finally{await page.send('Page.close').catch(()=>{});page.close();await save(entry+'_report.json',part);console.log(JSON.stringify({entry,summary:part.summary,error:part.error}));}
  }}finally{
    const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close');}catch{}finally{c.close();}if(browser.child.exitCode===null)browser.child.kill();
    report.summary={pairs:report.pages.reduce((n,p)=>n+p.pairs.length,0),checks:report.pages.reduce((n,p)=>n+p.checks.length,0),
      failed:report.pages.flatMap(p=>[...(p.error?[`${p.entry}: ${p.error}`]:[]),...p.checks.filter(c=>!c.pass).map(c=>`${p.entry}/${c.id}`),...p.errors.map(e=>`${p.entry}: ${JSON.stringify(e)}`)])};
    await save('report.json',report);console.log(JSON.stringify({out:OUT,...report.summary}));if(report.summary.failed.length)process.exitCode=1;
  }
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});

/* Isolated file/HTTP checks and optional 60 Hz offline BODY comparison video. */
const fs=require('node:fs/promises'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const h=require('./capture_silverwolf_baseline.cjs');
const ROOT=path.resolve(__dirname,'..');
async function main(){
  const args=process.argv.slice(2),option=(key,fallback)=>args.includes(key)?args[args.indexOf(key)+1]:fallback;
  const source=path.resolve(ROOT,option('--public-dir','public'));
  const out=path.resolve(ROOT,option('--out',`references/silverwolf/review/motion_${Date.now()}`));
  await h.reserveOutput(out);
  const report={createdAt:new Date().toISOString(),source,sourceHashes:{},protocols:[],video:{status:'not_requested'}};
  await fs.writeFile(path.join(out,'test_runner.cjs'),await fs.readFile(__filename),{flag:'wx'});
  for(const file of ['index.html','styles.css','game.js','body-animation.js','motion-review.html','motion-review.js','assets/data/silverwolf_runtime_v1.js',
    ...Array.from({length:6},(_,i)=>`assets/sprites/silverwolf/run/silverwolf_run_down_right_0${i}_v2.png`)])
    report.sourceHashes[file]=createHash('sha256').update(await fs.readFile(path.join(source,file))).digest('hex');
  const server=await h.startServer(source);let browser;
  try{
    browser=await h.launchBrowser();
    for(const [protocol,base] of [['file',pathToFileURL(path.join(source,'index.html')).href],['http',server.url]]){
      const page=await h.newPage(browser),result={protocol,checks:[],errors:page.errors};report.protocols.push(result);
      const check=(id,pass,evidence)=>{result.checks.push({id,pass:Boolean(pass),evidence});console.log(`${protocol} ${id}: ${pass?'PASS':'FAIL'}`);};
      const evaluate=code=>h.evaluate(page,code);
      try{
        await page.send('Page.navigate',{url:new URL('motion-review.html',base).href});
        let ready=false;
        for(let i=0;i<100;i++){if(await evaluate('Boolean(window.silverWolfMotionReview?.ready)')){ready=true;break;}await h.delay(50);}
        check('review_loads_six_fixed_canvas_sources',ready&&await evaluate(`silverWolfMotionReview.getState().sources.length===6&&silverWolfMotionReview.getState().canvasSize===768`));
        if(!ready) throw new Error('Motion review not ready');
        let state=await evaluate('silverWolfMotionReview.getState()');
        check('default_paused_and_no_procedural_transforms',!state.playing&&!state.polish&&state.time===72,state);
        check('three_columns_share_phase_but_different_overlay',state.samples[0].overlayAlpha>state.samples[1].overlayAlpha&&state.samples[1].overlayAlpha>0&&state.samples[2].overlayAlpha===0&&state.samples.every(s=>s.frame===state.samples[0].frame),state.samples);
        await h.delay(160);
        check('paused_phase_does_not_advance',await evaluate('silverWolfMotionReview.getState().time===72'));
        await evaluate(`document.querySelector('#step').click()`);
        check('step_advances_one_sixtieth',Math.abs((await evaluate('silverWolfMotionReview.getState().time'))-72-1000/60)<1e-8);
        check('phase_wraps_at_loop_seam',await evaluate(`silverWolfMotionReview.setTime(480);const a=silverWolfMotionReview.getState();silverWolfMotionReview.setTime(-1);return a.time===0&&silverWolfMotionReview.getState().time===479;`));
        await evaluate(`document.querySelector('#play').click()`);await h.delay(100);
        state=await evaluate('silverWolfMotionReview.getState()');
        check('play_advances_phase',state.playing&&state.time!==479,state.time);
        await evaluate(`document.querySelector('#phase').value=72;document.querySelector('#phase').dispatchEvent(new Event('input'));`);
        check('scrub_pauses_and_sets_exact_phase',await evaluate(`const s=silverWolfMotionReview.getState();s.time===72&&!s.playing`));
        // Above evaluates a block with no return only if changed accidentally; use explicit expression.
        result.checks.at(-1).pass=await evaluate('silverWolfMotionReview.getState().time===72&&!silverWolfMotionReview.getState().playing');
        const screenshot=await page.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,
          clip:{x:0,y:0,width:1280,height:Math.ceil(await evaluate('document.documentElement.scrollHeight')),scale:1}});
        await fs.writeFile(path.join(out,`${protocol}_review.png`),Buffer.from(screenshot.data,'base64'),{flag:'wx'});
        if(protocol==='file'&&args.includes('--video')){
          const frameDir=path.join(out,'frames');await fs.mkdir(frameDir);
          const clip=await evaluate(`(() => {const r=document.querySelector('#comparison').getBoundingClientRect();return{x:r.x+1,y:r.y+1,width:1120,height:440,scale:1};})()`);
          const trace=[];
          for(let frame=0;frame<288;frame++){
            await evaluate(`silverWolfMotionReview.setTime(${frame*1000/60});`);
            trace.push({frame,atMs:frame*1000/60,...await evaluate('silverWolfMotionReview.getState()')});
            const png=await page.send('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true});
            await fs.writeFile(path.join(frameDir,`${String(frame).padStart(4,'0')}.png`),Buffer.from(png.data,'base64'),{flag:'wx'});
            if(frame%72===0) console.log(`Offline body capture ${frame}/288`);
          }
          await fs.writeFile(path.join(out,'video_samples.json'),JSON.stringify(trace,null,2),{flag:'wx'});
          const file=path.join(out,'run_comparison_60hz_offline.mp4');
          const encoded=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-n','-framerate','60','-i',path.join(frameDir,'%04d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',file],{windowsHide:true,encoding:'utf8',timeout:60000});
          if(encoded.status!==0) throw new Error(`ffmpeg: ${encoded.error||encoded.stderr}`);
          const probe=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,avg_frame_rate,nb_frames,duration','-of','json',file],{windowsHide:true,encoding:'utf8',timeout:10000});
          if(probe.status!==0) throw new Error(`ffprobe: ${probe.stderr}`);
          report.video={status:'encoded',kind:'offline-body-comparison',fps:60,frames:288,durationSeconds:4.8,polish:false,
            note:'Deterministic 60 Hz body rendering, ten 480 ms loops. Not live gameplay, performance proof, or 60 unique art frames.',probe:JSON.parse(probe.stdout)};
        }
        await h.navigate(page,base);
        const evidence=await evaluate(`(() => {
          const api=window.silverWolfActionDemo;api.runAction('run_unarmed');api.setDirection('down_right');
          const s=api.getScene();s.replaying=true;s.previewPaused=true;s.runPhase=72;s.update(0,0);
          const first={texture:s.player.texture.key,alpha:s.playerBlend.alpha,action:s.activeActionId};
          const phases=[];for(let i=0;i<480;i+=4){s.runPhase=i;s.update(0,0);phases.push(s.playerBlend.alpha);}
          api.runAction('run_armed_primary');s.replaying=true;s.previewPaused=true;s.runPhase=72;s.update(0,0);
          const armed=s.playerBlend.alpha;api.runAction('run_unarmed');api.setDirection('right');s.replaying=true;s.previewPaused=true;s.runPhase=130;s.update(0,0);
          const otherDirection=s.playerBlend.alpha;api.stop();
          const live=api.getLiveScene();live.game.scene.pause('combat-preview');live.physics.world.pause();
          live.beginAction('holster_weapon');live.update(0,400);live.keys.d.isDown=true;live.keys.s.isDown=true;live.runPhase=72;live.update(0,0);
          return{first,allCrisp:phases.every(x=>x===0),armed,otherDirection,live:{action:live.activeActionId,direction:live.lastDirection,alpha:live.playerBlend.alpha,texture:live.player.texture.key}};
        })()`);
        check('lab_unarmed_run_has_no_overlay_through_full_loop',evidence.first.action==='run_unarmed'&&evidence.first.alpha===0&&evidence.allCrisp,evidence);
        check('armed_and_other_directions_keep_legacy_blending',evidence.armed>0&&evidence.otherDirection>0,evidence);
        check('live_uses_same_scoped_profile_as_lab',evidence.live.action==='run_unarmed'&&evidence.live.direction==='down_right'&&evidence.live.alpha===0&&evidence.live.texture===evidence.first.texture,evidence.live);
        check('no_browser_errors',page.errors.length===0,page.errors);
      }finally{page.close();}
    }
  }catch(error){report.error=error.stack;process.exitCode=1;}
  finally{
    await server.close();
    if(browser){const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close');}catch{}finally{c.close();}await h.delay(200);if(browser.child.exitCode===null)browser.child.kill();}
    report.summary={checks:report.protocols.flatMap(p=>p.checks).length,failed:report.protocols.flatMap(p=>p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}:${c.id}`))};
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2),{flag:'wx'});
    if(report.summary.failed.length) process.exitCode=1;console.log(JSON.stringify({out,...report.summary,error:report.error}));
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});

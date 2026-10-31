/* Actual Phaser origins and Arcade bodies, both protocols, with immutable evidence. */
const fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto'),h=require('../harness/capture_silverwolf_baseline.cjs');
const ROOT=path.resolve(__dirname,'../..');
const close=(a,b)=>a.length===b.length&&a.every((n,i)=>Math.abs(n-b[i])<1e-7);
async function main(){
  const args=process.argv.slice(2),option=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
  const source=path.resolve(ROOT,option('--public-dir','public'));
  const out=path.resolve(ROOT,option('--out',`references/silverwolf/review/body_registration_${Date.now()}`));
  await h.reserveOutput(out);
  const report={createdAt:new Date().toISOString(),source,sourceHashes:{},protocols:[]};
  for(const name of ['training.html','game.js','body-animation.js','assets/data/silverwolf_runtime_v1.js'])
    report.sourceHashes[name]=createHash('sha256').update(await fs.readFile(path.join(source,name))).digest('hex');
  await fs.copyFile(__filename,path.join(out,'test_runner.cjs'),1);
  const server=await h.startServer(source);let browser;
  try{
    browser=await h.launchBrowser();
    for(const [protocol,url] of [['file',pathToFileURL(path.join(source,'training.html')).href],['http',new URL('training.html',server.url).href]]){
      const page=await h.newPage(browser),result={protocol,checks:[],errors:page.errors};report.protocols.push(result);
      const check=(id,pass,evidence)=>{result.checks.push({id,pass:Boolean(pass),evidence});console.log(`${protocol} ${id}: ${pass?'PASS':'FAIL'}`);};
      try{
        await h.navigate(page,url);
        const data=await h.evaluate(page,`(()=>{
          const api=silverWolfActionDemo;api.runAction('run_unarmed');
          const s=api.getScene();s.replaying=true;s.previewPaused=true;s.physics.world.pause();
          const snap=()=>({origin:[s.player.originX,s.player.originY],offset:[s.player.body.offset.x,s.player.body.offset.y],
            body:[s.player.body.x,s.player.body.y,s.player.body.width,s.player.body.height],position:[s.player.x,s.player.y],
            velocity:[s.player.body.velocity.x,s.player.body.velocity.y],scale:[s.player.scaleX,s.player.scaleY],
            texture:s.player.texture.key,overlay:s.playerBlend.alpha});
          const rows=[],inflight=[],blends=[];
          for(const direction of RUNTIME.directions){
            const v=RUNTIME.frameVariants.run[direction]||RUNTIME.frameVariants.run.default,w=RUNTIME.frameWeights[v.count],total=w.reduce((a,b)=>a+b,0);
            const entry=RUNTIME.runBodyRegistrations[direction];
            for(const scale of [0.28,0.32,0.45]){
              s.player.setScale(scale).setRotation(0);s.setCharacterTexture('run_down_right_0');s.player.body.updateFromGameObject();
              s.player.body.setVelocity(123,-45);const base=snap();let cursor=0;
              for(let frame=0;frame<v.count;frame++){
                const phase=(cursor+w[frame]/2)/total*480;cursor+=w[frame];
                s.setCharacterAnimation('run',direction,phase,480);s.syncPlayerBlend();const immediate=snap();
                s.player.body.updateFromGameObject();const synced=snap();
                const expected=entry?[(entry.anchorXs[frame]-entry.targetOffsetX)/768,0.7]:[0.5,0.7];
                s.setCharacterTexture('run_'+direction+'_'+frame);const fallback=snap();
                rows.push({direction,frame,scale,expected,base,immediate,synced,fallback});
                // Simulate an already integrated physics step which render coordinates have not caught up to.
                s.player.body.position.x+=3.5;s.player.body.position.y-=2.5;const before=snap();
                const idle=RUNTIME.standingBodyPoses[direction];s.setCharacterTexture(idle.texture,idle);const idleAfter=snap();
                s.setCharacterAnimation('run',direction,phase,480);const runAfter=snap();
                inflight.push({direction,frame,scale,before,idleAfter,runAfter});s.player.body.updateFromGameObject();
              }
            }
          }
          const strength=RUNTIME.blendStrength,profiles=RUNTIME.bodyAnimationProfiles;
          try{
            RUNTIME.blendStrength=0.55;RUNTIME.bodyAnimationProfiles={};
            for(const direction of RUNTIME.directions){
              const v=RUNTIME.frameVariants.run[direction]||RUNTIME.frameVariants.run.default,w=RUNTIME.frameWeights[v.count];
              s.setCharacterAnimation('run',direction,480*w[0]/w.reduce((a,b)=>a+b,0)*0.9,480);s.syncPlayerBlend();
              const expected=SilverWolfBodyAnimation.registration(RUNTIME,SilverWolfBodyAnimation.runPose(RUNTIME,direction,1)).origin;
              const sample={direction,alpha:s.playerBlend.alpha,texture:s.playerBlend.texture.key,
                actual:[s.playerBlend.originX,s.playerBlend.originY],expected:[expected.x,expected.y]};
              const idle=RUNTIME.standingBodyPoses[direction];s.setCharacterTexture(idle.texture,idle);s.syncPlayerBlend();
              sample.cleared=s.playerBlend.alpha===0&&s.blendBodyPose===null;blends.push(sample);
            }
          }finally{RUNTIME.blendStrength=strength;RUNTIME.bodyAnimationProfiles=profiles;}
          api.stop();return{rows,inflight,blends,restored: RUNTIME.blendStrength===0};
        })()`);
        for(const direction of ['right','up_right','up','up_left','left','down_left','down','down_right']){
          const rows=data.rows.filter(r=>r.direction===direction);
          check(`${direction}_each_frame_has_reviewed_origin_and_no_overlay`,rows.every(r=>close(r.immediate.origin,r.expected)&&r.immediate.overlay===0&&r.immediate.texture===`run_${direction}_${r.frame}`),rows);
          check(`${direction}_registration_preserves_position_velocity_and_geometry`,rows.every(r=>close(r.base.body,r.immediate.body)&&close(r.base.body,r.synced.body)
            &&close(r.base.position,r.synced.position)&&close(r.base.velocity,r.synced.velocity)&&close(r.base.scale,r.synced.scale)));
          check(`${direction}_placeholder_texture_uses_same_registration`,rows.every(r=>close(r.fallback.origin,r.expected)&&close(r.fallback.body,r.synced.body)));
        }
        check('all_34_frames_tested_at_three_scales',data.rows.length===102);
        check('idle_run_switch_does_not_reset_inflight_physics',data.inflight.every(r=>[r.idleAfter,r.runAfter].every(s=>close(s.body,r.before.body)&&close(s.position,r.before.position)&&close(s.velocity,r.before.velocity))),data.inflight);
        check('optional_overlay_uses_its_own_next_frame_origin',data.blends.every(r=>r.alpha>0&&r.texture===`run_${r.direction}_1`&&close(r.actual,r.expected)),data.blends);
        check('static_pose_clears_overlay_registration',data.blends.every(r=>r.cleared));
        check('fixture_restores_disabled_runtime_overlay',data.restored);
        check('no_browser_errors',page.errors.length===0,page.errors);
      }catch(error){check('unexpected_error',false,error.stack);}finally{page.close();}
    }
  }finally{
    await server.close();if(browser){const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close');}catch{}finally{c.close();}await h.delay(200);if(browser.child.exitCode===null)browser.child.kill();}
    report.summary={checks:report.protocols.flatMap(p=>p.checks).length,failed:report.protocols.flatMap(p=>p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}:${c.id}`))};
    if(report.protocols.length!==2)report.summary.failed.push('protocols_incomplete');
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report.summary));if(report.summary.failed.length)process.exitCode=1;
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});

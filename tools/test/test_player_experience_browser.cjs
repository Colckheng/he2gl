/* Real keyboard/pointer edges for the player-facing feedback regression. */
const fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto'),h=require('../harness/capture_silverwolf_baseline.cjs');
const ROOT=path.resolve(__dirname,'../..');
const directions={right:['d'],up_right:['w','d'],up:['w'],up_left:['w','a'],left:['a'],down_left:['s','a'],down:['s'],down_right:['s','d']};
async function key(page,key,down){
  const special={Escape:['Escape',27],' ':['Space',32]},[code,vk]=special[key]||[/^\d$/.test(key)?`Digit${key}`:`Key${key.toUpperCase()}`,key.toUpperCase().charCodeAt(0)];
  await page.send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});
}
async function tap(page,value){await key(page,value,true);await h.delay(35);await key(page,value,false);}
async function click(page,id){
  const p=await h.evaluate(page,`(()=>{const e=document.getElementById(${JSON.stringify(id)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  for(const type of ['mousePressed','mouseReleased'])await page.send('Input.dispatchMouseEvent',{...p,type,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1});
}
const state=page=>h.evaluate(page,`(()=>{const s=silverWolfActionDemo.getScene();return {action:s.activeActionId,texture:s.player.texture.key,direction:s.lastDirection,
  x:s.player.x,y:s.player.y,velocity:[s.player.body.velocity.x,s.player.body.velocity.y],runPhase:s.runPhase,rotation:s.player.rotation,
  blend:s.playerBlend.alpha,lab:s.isLab,stance:s.state.stance,bullets:s.bullets.length,hits:s.hits,clock:s.simulationTime};})()`);
async function wait(page,predicate){let value;for(let i=0;i<100;i++){value=await state(page);if(predicate(value))return value;await h.delay(30);}throw new Error(`State timeout ${JSON.stringify(value)}`);}
async function main(){
  const args=process.argv.slice(2),opt=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
  const source=path.resolve(ROOT,opt('--public-dir','public')),out=path.resolve(ROOT,opt('--out',`references/silverwolf/review/player_experience_${Date.now()}`));
  await h.reserveOutput(out);
  const report={createdAt:new Date().toISOString(),source,sourceHashes:{},protocols:[]};
  for(const name of ['training.html','styles.css','player-ui.js','game.js','body-animation.js','action-lab.js','assets/data/silverwolf_runtime_v1.js'])
    report.sourceHashes[name]=createHash('sha256').update(await fs.readFile(path.join(source,name))).digest('hex');
  await fs.copyFile(__filename,path.join(out,'test_runner.cjs'),1);
  const server=await h.startServer(source);let browser;
  try{
    browser=await h.launchBrowser();
    for(const [protocol,url] of [['file',pathToFileURL(path.join(source,'training.html')).href],['http',new URL('training.html',server.url).href]]){
      const page=await h.newPage(browser),result={protocol,checks:[],errors:page.errors};report.protocols.push(result);
      const check=(id,pass,evidence)=>{result.checks.push({id,pass:Boolean(pass),evidence});console.log(`${protocol} ${id}: ${pass?'PASS':'FAIL'}`);};
      const shot=async name=>{const r=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,`${protocol}_${name}.png`),Buffer.from(r.data,'base64'),{flag:'wx'});};
      try{
        await h.navigate(page,url);
        const initial=await h.evaluate(page,`({hidden:document.getElementById('action-console').hidden&&document.getElementById('hud').hidden,
          help:!document.getElementById('play-guide').hidden&&document.getElementById('play-guide').innerText.includes('移动'),mode:document.getElementById('mode-label').textContent,
          textures:SilverWolfBodyAnimation.staticAssets(RUNTIME).every(p=>silverWolfActionDemo.getScene().textures.exists(p.texture))})`);
        check('fresh_page_has_chinese_help_and_hidden_developer_panels',initial.hidden&&initial.help&&initial.mode==='自由试玩',initial);
        check('all_nine_standing_textures_load',initial.textures);
        const fresh=await state(page);check('initial_primary_pose_is_planted',fresh.texture==='idle_standing_down_0',fresh);await shot('fresh');
        await click(page,'guide-toggle');
        const help=await h.evaluate(page,`({collapsed:document.getElementById('play-guide').hidden,focus:document.activeElement.id})`);
        check('help_toggle_returns_keyboard_focus_to_game',help.collapsed&&help.focus==='game-root',help);
        const before=await state(page);await key(page,'d',true);await h.delay(170);await key(page,'d',false);await h.delay(60);
        const after=await state(page);check('moving_works_after_help_click',after.x>before.x+10&&after.bullets===0,after);
        for(const [direction,keys] of Object.entries(directions)){
          await h.navigate(page,url);
          for(const k of keys)await key(page,k,true);
          const moving=await wait(page,s=>s.action==='run_armed_primary'&&s.direction===direction);
          const samples=[];for(let i=0;i<8;i++){await h.delay(35);samples.push(await state(page));}
          if(direction==='right')await shot('right_running');
          // Sequential key releases are not simultaneous: the remaining key may
          // legitimately turn a diagonal into a cardinal direction before stopping.
          let releaseDirection=direction,partialRelease=null;
          if(keys.length===2){
            await key(page,keys[0],false);
            releaseDirection={w:'up',a:'left',s:'down',d:'right'}[keys[1]];
            partialRelease=await wait(page,s=>s.action==='run_armed_primary'&&s.direction===releaseDirection);
          }
          await key(page,keys[keys.length-1],false);
          const stopped=await wait(page,s=>s.action==='idle_armed_primary'&&s.velocity.every(v=>v===0));
          await h.delay(150);const later=await state(page);
          check(`${direction}_real_movement_uses_no_overlay`,moving.direction===direction&&samples.every(s=>s.blend===0),samples);
          check(`${direction}_release_is_stationary_planted_pose`,stopped.direction===releaseDirection&&stopped.texture===`idle_standing_${releaseDirection}_0`&&later.direction===stopped.direction&&later.texture===stopped.texture&&later.runPhase===stopped.runPhase&&later.rotation===0&&later.velocity.every(v=>v===0)&&later.x===stopped.x&&later.y===stopped.y,{releaseDirection,partialRelease,stopped,later});
          if(direction==='right')await shot('right_stopped');
        }
        // All stance/direction selections use real Phaser sprites, with one controlled frozen step.
        const planted=await h.evaluate(page,`(()=>{const api=silverWolfActionDemo,rows=[];
          for(const id of ['idle_unarmed','idle_armed_primary','idle_armed_secondary','idle_armed_melee','shoot_stand_primary','shoot_stand_secondary'])for(const d of RUNTIME.directions){
            api.runAction(id);api.setDirection(d);const s=api.getScene();s.previewPaused=true;s.previewStepMs=1000/60;s.update(0,0);
            rows.push({id,d,texture:s.player.texture.key,blend:s.playerBlend.alpha});}
          api.stop();return rows;})()`);
        check('all_48_standing_stance_direction_cases_use_planted_base',planted.every(r=>r.texture.startsWith('idle_')&&r.blend===0),planted);
        await h.navigate(page,url);await click(page,'lab-toggle');
        check('lab_entry_opens_named_panel',await h.evaluate(page,`!document.getElementById('action-console').hidden&&document.activeElement.id==='action-select'`));
        await h.evaluate(page,`document.getElementById('action-select').value='run_unarmed'`);await click(page,'action-play');
        await wait(page,s=>s.lab);await h.delay(100);
        check('preview_has_clear_paused_live_and_return_hint',await h.evaluate(page,`document.getElementById('mode-label').textContent.includes('实战已暂停')&&!document.getElementById('return-play').hidden`));
        await click(page,'action-pause');const paused=await state(page);await h.delay(120);const pausedLater=await state(page);
        check('preview_pause_freezes_run_clock',paused.runPhase===pausedLater.runPhase,{paused,pausedLater});await shot('lab');
        await tap(page,'Escape');await wait(page,s=>!s.lab);
        check('escape_closes_lab_and_returns_game_focus',await h.evaluate(page,`document.getElementById('action-console').hidden&&document.activeElement.id==='game-root'`));
        await key(page,'d',true);await wait(page,s=>s.action==='run_armed_primary');await key(page,'d',false);await wait(page,s=>s.action==='idle_armed_primary');
        check('real_movement_recovers_after_leaving_preview',true);
        for(const [button,stance] of [['2','secondary'],['3','melee'],['x','unarmed'],['1','primary']]){
          await tap(page,button);const s=await wait(page,s=>s.stance===stance&&s.action.startsWith('idle_'));
          check(`switch_${stance}_ends_in_planted_pose`,s.texture.startsWith('idle_'),s);
        }
        await page.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await h.navigate(page,url);await h.delay(120);
        const narrow=await h.evaluate(page,`['player-header','player-status','player-help'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return {id,x:r.x,y:r.y,right:r.right,bottom:r.bottom};})`);
        check('narrow_layout_keeps_player_panels_inside_viewport',narrow.every(r=>r.x>=0&&r.right<=390&&r.y>=0&&r.bottom<=844),narrow);await shot('narrow');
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

/* Actual input across the countdown boundary, without clock or position fixtures. */
const fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
const h=require('../harness/capture_silverwolf_baseline.cjs'),q=require('../harness/check_relay_scene.cjs');
const ROOT=path.resolve(__dirname,'../..'),S='silverWolfActionDemo.getLiveScene()';
async function main(){
  const out=path.resolve(process.argv[2]);await h.reserveOutput(out);
  const report={protocols:[]},server=await h.startServer(path.join(ROOT,'public'));let browser;
  try{browser=await h.launchBrowser();
    for(const [protocol,url] of [['file',pathToFileURL(path.join(ROOT,'public/training.html')).href],['http',server.url.replace('index.html','training.html')]]){
      const page=await h.newPage(browser),p={protocol,checks:[],errors:page.errors};report.protocols.push(p);
      const E=code=>h.evaluate(page,code),wait=code=>q.wait(page,code,12000);
      const check=(id,pass,evidence)=>p.checks.push({id,pass:!!pass,evidence});
      const state=()=>E(`(()=>{const s=${S};return {phase:s.training.phase,x:s.player.x,y:s.player.y,shots:s.training.shots,dash:s.dashReadyAt,suspended:s.inputSuspended,physicsPaused:s.physics.world.isPaused,focus:document.activeElement?.id};})()`);
      const select=async id=>{const generation=await E(`${S}.loadGeneration`);await q.click(page,id);await wait(`window.silverWolfActionDemo?.getLiveScene()?.environmentReady&&${S}.loadGeneration>${generation}`);};
      try{
        await page.send('Page.navigate',{url});await wait('Boolean(window.silverWolfActionDemo?.getLiveScene()?.environmentReady)');
        await select('training-challenge');await q.click(page,'training-start');await wait(`${S}.training.phase==='running'`);
        let before=await state();await q.key(page,'d',true);await wait(`${S}.player.x>${before.x+35}`);await q.key(page,'d',false);
        check('fresh_key_after_countdown_moves_without_canvas_click',(await state()).x>before.x+30,{before,after:await state()});
        await select('training-retry');await q.click(page,'training-start');await wait(`${S}.training.phase==='countdown'`);
        before=await state();await q.key(page,'d',true);await q.key(page,' ',true);await q.key(page,'Shift',true);await h.delay(200);
        check('held_keys_do_not_move_during_countdown',(await state()).x===before.x&&(await state()).shots===0);
        await wait(`${S}.training.phase==='running'`);await h.delay(250);
        let after=await state();check('countdown_clears_held_input_until_fresh_press',Math.abs(after.x-before.x)<1,{before,after});
        check('held_fire_and_dash_do_not_trigger_at_start',after.shots===0&&after.dash===0,after);
        await q.key(page,'d',false);await q.key(page,' ',false);await q.key(page,'Shift',false);await h.delay(80);
        before=await state();await h.delay(150);check('releasing_held_movement_stops',Math.abs((await state()).x-before.x)<1);
        await q.tap(page,'Escape');await q.key(page,'d',true);await q.click(page,'training-pause');before=await state();await h.delay(180);
        check('pause_resume_still_clears_stale_movement',Math.abs((await state()).x-before.x)<1);await q.key(page,'d',false);
        await q.key(page,'a',true);await wait(`${S}.player.x<${before.x-25}`);await q.key(page,'a',false);
        check('fresh_movement_after_resume_works',(await state()).x<before.x-20);
        await select('training-free');before=await state();await q.key(page,'d',true);await wait(`${S}.player.x>${before.x+25}`);await q.key(page,'d',false);
        check('free_mode_movement_works',(await state()).x>before.x+20);
        check('no_browser_errors',p.errors.length===0,p.errors);
      }catch(e){p.failure=e.stack;}
      finally{await page.send('Page.navigate',{url:'about:blank'}).catch(()=>{});page.close();}
    }
  }finally{if(browser)browser.child.kill();await server.close();report.failed=report.protocols.flatMap(p=>[...p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}:${c.id}`),...(p.failure?[p.failure]:[])]);await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));}
  console.log(JSON.stringify({out,checks:report.protocols.reduce((n,p)=>n+p.checks.length,0),failed:report.failed}));if(report.failed.length)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});

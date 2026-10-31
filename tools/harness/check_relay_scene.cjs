/* Local Chromium verification. No production timing or input rules are patched. */
const fs=require('node:fs/promises'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const h=require('./capture_silverwolf_baseline.cjs');
const ROOT=path.resolve(__dirname,'../..');
const S='neonRelay.getScene()';
async function wait(page,expression,ms=12000){
  const end=Date.now()+ms;
  while(Date.now()<end){if(await h.evaluate(page,expression))return;await h.delay(40);}
  throw new Error(`Timeout: ${expression}`);
}
async function key(page,key,down){
  const vk=key==='Escape'?27:key==='Shift'?16:key===' '?32:key.toUpperCase().charCodeAt(0);
  const code=key==='Escape'?'Escape':key==='Shift'?'ShiftLeft':key===' '?'Space':/^\d$/.test(key)?`Digit${key}`:`Key${key.toUpperCase()}`;
  await page.send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});
}
async function tap(page,k){await key(page,k,true);await h.delay(65);await key(page,k,false);}
async function click(page,id){
  const p=await h.evaluate(page,`(()=>{const r=document.getElementById('${id}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await page.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...p});
  await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...p});
}
async function main(){
  const out=path.resolve(process.argv[2]||'references/silverwolf/review/neon_relay_smoke_20260914_v1');
  await h.reserveOutput(out);
  const server=await h.startServer(path.join(ROOT,'public'));
  const report={scope:'New mission, local isolated Chromium, actual DOM/input plus explicitly marked state checks',protocols:[]};
  let browser;
  try{
    browser=await h.launchBrowser();
    for(const [protocol,url] of [['file',pathToFileURL(path.join(ROOT,'public/index.html')).href],['http',server.url]]){
      const page=await h.newPage(browser),part={protocol,url,checks:[]};report.protocols.push(part);
      const check=(id,pass,evidence)=>{part.checks.push({id,pass:!!pass,evidence});if(!pass)throw new Error(id);};
      const shot=async name=>{const r=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,`${protocol}_${name}.png`),Buffer.from(r.data,'base64'),{flag:'wx'});};
      try{
        await page.send('Page.navigate',{url});
        await wait(page,`Boolean(window.neonRelay?.getScene()?.ready)`);
        await h.delay(250);await shot('briefing');
        check('briefing_ready_no_errors',page.errors.length===0,page.errors);
        check('real_buttons_and_content',await h.evaluate(page,`!document.getElementById('relay-primary').disabled&&document.body.innerText.includes('霓虹中继站')`));
        check('briefing_safe',await h.evaluate(page,`${S}.mission.elapsed===0&&${S}.hp===100&&${S}.physics.world.isPaused`));
        await click(page,'relay-primary');await wait(page,`${S}.mission.phase==='approach'`);
        check('start_does_not_fire',await h.evaluate(page,`${S}.bullets.length===0`));
        await key(page,'d',true);await wait(page,`${S}.player.x>610`);await key(page,'d',false);
        await wait(page,`${S}.activeActionId==='idle_armed_primary'`);
        check('move_then_standing_no_blend',await h.evaluate(page,`${S}.player.texture.key.startsWith('idle_')&&${S}.playerBlend.alpha===0`));
        await tap(page,'e');check('remote_terminal_rejected',await h.evaluate(page,`${S}.mission.phase==='approach'`));
        await tap(page,'k');await tap(page,'2');
        check('training_cheats_not_bound',await h.evaluate(page,`${S}.hp===100&&${S}.state.stance==='primary'`));
        await click(page,'relay-pause');const frozen=await h.evaluate(page,`${S}.simulationTime`);
        await key(page,'d',true);await h.delay(160);await key(page,'d',false);
        check('pause_freezes_clock',await h.evaluate(page,`${S}.simulationTime===${frozen}&&${S}.mission.paused`));
        await click(page,'relay-primary');
        // Actual keyboard route around the cargo stacks to the terminal.
        for(const [k,predicate] of [['d',`${S}.player.x>=795`],['w',`${S}.player.y<=890`],['d',`${S}.player.x>=1290`]]){
          await key(page,k,true);await wait(page,predicate,10000);await key(page,k,false);await h.delay(70);
        }
        await tap(page,'e');await wait(page,`${S}.mission.phase==='upload'`);
        check('actual_route_activates_first_wave',await h.evaluate(page,`${S}.targets.length===4&&${S}.spawnedWave===1`));
        await h.delay(500);await shot('terminal');
        // Captures and state snapshots distinguish this smoke from a full natural playthrough.
        part.state=await h.evaluate(page,`(()=>{const s=${S};return {mission:s.mission,player:{x:s.player.x,y:s.player.y,texture:s.player.texture.key},targets:s.targets.map(e=>({x:e.x,y:e.y,hp:e.hp})),children:s.children.length}})()`);
        check('no_runtime_errors',page.errors.length===0,page.errors);
        await page.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
        await page.send('Page.navigate',{url});await wait(page,`Boolean(window.neonRelay?.getScene()?.ready)`);await h.delay(200);
        const bounds=await h.evaluate(page,`['relay-primary','relay-title'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return {id,x:r.x,y:r.y,right:r.right,bottom:r.bottom}})`);
        check('narrow_start_is_visible',bounds.every(r=>r.x>=0&&r.right<=390&&r.y>=0&&r.bottom<=844),bounds);await shot('narrow');
      }catch(error){part.error=error.stack;await shot('failure').catch(()=>{});}finally{page.close();}
    }
  }finally{
    await server.close();
    if(browser){const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close');}catch{}finally{c.close();}await h.delay(200);if(browser.child.exitCode===null)browser.child.kill();}
    report.summary={checks:report.protocols.flatMap(p=>p.checks).length,failed:report.protocols.flatMap(p=>p.error?[`${p.protocol}: ${p.error}`]:p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}:${c.id}`))};
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report.summary));if(report.summary.failed.length)process.exitCode=1;
  }
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={wait,key,tap,click,S};

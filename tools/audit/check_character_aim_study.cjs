/* Review controls + candidate atlas playback in a paused, isolated training scene. */
const fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
const h=require('../harness/capture_silverwolf_baseline.cjs'),q=require('../harness/check_relay_scene.cjs');
const ROOT=path.resolve(__dirname,'../..'),OUT=path.join(ROOT,'references/silverwolf/review/character_aim_20261015_v1');
const S='silverWolfActionDemo.getLiveScene()';
async function main(){
  const dest=path.join(OUT,'browser');await h.reserveOutput(dest);
  const server=await h.startServer(ROOT);let browser;
  const report={scope:'Preview controls and isolated atlas playback. No candidate gameplay integration.',checks:[],errors:[]};
  const check=(id,pass,data)=>{report.checks.push({id,pass:!!pass,data});if(!pass)throw Error(id)};
  try{
    browser=await h.launchBrowser();
    for(const [protocol,url] of [['file',pathToFileURL(path.join(OUT,'index.html')).href],['http',server.url.replace('/index.html','/references/silverwolf/review/character_aim_20261015_v1/index.html')]]){
      const page=await h.newPage(browser);
      await page.send('Page.navigate',{url});await q.wait(page,'typeof ready!=="undefined"&&ready');
      await h.evaluate(page,"playing=false;render(0)");
      for(const view of ['down','right','down_right','up']){
        const result=await h.evaluate(page,`(()=>{view.value='${view}';for(let i=0;i<=40;i++)render(i);return {frame:current,loaded:images['${view}'].naturalWidth>0,width:canvas.width}})()`);
        check(`${protocol}_${view}_all_frames`,result.frame===40&&result.loaded&&result.width===768,result);
      }
      await h.evaluate(page,"slider.value=12;slider.dispatchEvent(new Event('input'))");
      check(protocol+'_scrub',await h.evaluate(page,'current===12&&!playing'));
      await h.evaluate(page,"document.querySelector('#step').click()");
      check(protocol+'_step',await h.evaluate(page,'current===13&&!playing'));
      await h.evaluate(page,"document.querySelector('#play').click()");await h.delay(200);
      check(protocol+'_play',await h.evaluate(page,'playing&&current!==13'));
      report.errors.push(...page.errors);
      await page.send('Page.close');
    }
    const page=await h.newPage(browser);
    await page.send('Page.navigate',{url:server.url.replace('/index.html','/public/training.html')});
    await q.wait(page,`window.silverWolfActionDemo?.getLiveScene()?.environmentReady`);await h.delay(200);
    await h.evaluate(page,`(()=>{const s=${S};s.releaseInput();s.scene.pause();const p=document.createElement('div');p.id='aim-study-label';p.style='position:fixed;right:20px;top:130px;z-index:999;background:#172b42;color:white;padding:12px;font:14px sans-serif';document.body.append(p)})()`);
    for(const view of ['down','right','down_right','up']){
      const image='data:image/png;base64,'+(await fs.readFile(path.join(OUT,view+'.png'))).toString('base64');
      const atlas=JSON.parse(await fs.readFile(path.join(OUT,view+'.json'),'utf8'));
      const key='aim_study_'+view;
      await h.evaluate(page,`void ${S}.textures.addBase64('${key}_image',${JSON.stringify(image)})`);
      await q.wait(page,`${S}.textures.exists('${key}_image')`);
      await h.evaluate(page,`void ${S}.textures.addAtlas('${key}',${S}.textures.get('${key}_image').getSourceImage(),${JSON.stringify(atlas)})`);
      const checks=await h.evaluate(page,`(()=>{const s=${S};const rows=[];for(let i=0;i<=40;i++){s.player.setTexture('${key}',String(i)).setOrigin(.5,.7).setScale(.5463414634146342);rows.push({frame:s.player.frame.name,w:s.player.width,h:s.player.height,x:s.player.x,y:s.player.y})}return rows})()`);
      check('training_'+view+'_frame_registration',checks.every((c,i)=>c.frame===String(i)&&c.w===768&&c.h===768&&c.x===checks[0].x&&c.y===checks[0].y));
      await h.evaluate(page,`window.studyFrames=[];window.studyTimer=setInterval(()=>{const i=window.studyFrames.length%40;${S}.player.setFrame(String(i));window.studyFrames.push(i)},40)`);
      await h.delay(400);await h.evaluate(page,'clearInterval(window.studyTimer)');
      check('training_'+view+'_playback',await h.evaluate(page,'studyFrames.length>=5&&new Set(studyFrames).size>=5'));
      for(const frame of [0,9,15,20,30,40]){
        await h.evaluate(page,`(()=>{const s=${S};s.player.setFrame('${frame}');document.querySelector('#aim-study-label').textContent='候选抬枪序列 · ${view} / 第 ${frame} 帧 · 场景预览，未接入玩法'})()`);
        await h.delay(60);const shot=await page.send('Page.captureScreenshot',{format:'png'});
        await fs.writeFile(path.join(dest,view+'_'+String(frame).padStart(3,'0')+'.png'),Buffer.from(shot.data,'base64'));
      }
    }
    report.errors.push(...page.errors);check('no_browser_errors',report.errors.length===0,report.errors);
    await fs.writeFile(path.join(dest,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({checks:report.checks.length,failed:report.checks.filter(c=>!c.pass),errors:report.errors}));
  }catch(e){report.failure=e.stack;await fs.writeFile(path.join(dest,'report.json'),JSON.stringify(report,null,2));throw e}
  finally{await server.close();if(browser){const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close')}catch{}finally{c.close()}if(browser.child.exitCode===null)browser.child.kill()}}
}
main().catch(e=>{console.error(e);process.exitCode=1});

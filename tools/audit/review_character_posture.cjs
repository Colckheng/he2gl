/* Isolated static visual fixtures in the actual training scene, not gameplay integration. */
const fs=require('node:fs/promises'),path=require('node:path');
const h=require('../harness/capture_silverwolf_baseline.cjs'),q=require('../harness/check_relay_scene.cjs');
const ROOT=path.resolve(__dirname,'../..'),S='silverWolfActionDemo.getLiveScene()';
async function main(){
  const out=path.join(ROOT,'references/silverwolf/review/character_polish_20261015_posture_v3');
  await h.reserveOutput(out);
  const server=await h.startServer(ROOT);let browser;
  const report={scope:'Static posture fixture in paused real training scene. Candidate is not installed. Movement baseline uses actual key events.',shots:[],baselineFrames:[]};
  try{
    browser=await h.launchBrowser();const page=await h.newPage(browser);
    await page.send('Page.navigate',{url:server.url.replace('/index.html','/public/training.html')});
    await q.wait(page,`window.silverWolfActionDemo?.getLiveScene()?.environmentReady`);
    await h.evaluate(page,`document.getElementById('game-root').focus()`);
    await h.delay(500);
    const shot=async(name)=>{const r=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));};
    await shot('live_baseline');
    for(const key of ['d','s','a','w']){
      await q.key(page,key,true);
      for(let i=0;i<4;i++){
        await h.delay(90);const name=`movement_${key}_${i}`;await shot(name);
        report.baselineFrames.push({name,time:Date.now(),state:await h.evaluate(page,`({x:${S}.player.x,y:${S}.player.y,action:${S}.activeActionId,frame:${S}.displayed3D?.frame})`)});
      }
      await q.key(page,key,false);await h.delay(180);
    }
    await h.evaluate(page,`(()=>{const s=${S};s.releaseInput();s.scene.pause();const label=document.createElement('div');label.id='posture-fixture-label';label.style='position:fixed;top:130px;right:20px;z-index:9999;background:#102035;color:white;padding:12px;font:14px sans-serif';document.body.append(label);})()`);
    for(const action of ['idle_armed_primary','aim_hold_primary'])for(const direction of ['down','right','down_right','up'])for(const version of ['baseline','candidate']){
      const name=`${version}_${action}_${direction}`;
      const source=path.join(ROOT,'references/silverwolf/model3d/character_polish_v2/probes',version,action,direction+'.png');
      const uri='data:image/png;base64,'+(await fs.readFile(source)).toString('base64');
      await h.evaluate(page,`void ${S}.textures.addBase64(${JSON.stringify(name)},${JSON.stringify(uri)})`);
      await q.wait(page,`${S}.textures.exists(${JSON.stringify(name)})`);
      const state=await h.evaluate(page,`(()=>{const s=${S};s.player.setTexture(${JSON.stringify(name)}).setOrigin(.5,.7).setScale(.5463414634146342);s.playerBlend.setAlpha(0);s.weaponSprite.setVisible(false);document.getElementById('posture-fixture-label').textContent=${JSON.stringify('静态姿态对照 · '+version+' / '+action+' / '+direction+'（非玩法接入）')};return {x:s.player.x,y:s.player.y,scale:s.player.scaleX,origin:[s.player.originX,s.player.originY]}})()`);
      await h.delay(100);await shot(name);report.shots.push({name,...state});
    }
    report.errors=page.errors;report.checks={samePosition:report.shots.every(s=>s.x===report.shots[0].x&&s.y===report.shots[0].y),sameScale:report.shots.every(s=>s.scale===.5463414634146342),all16Shots:report.shots.length===16,noBrowserErrors:page.errors.length===0};
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));
    console.log(JSON.stringify(report.checks));
    if(Object.values(report.checks).some(v=>!v))process.exitCode=1;
  }finally{await server.close();if(browser){const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close')}catch{}finally{c.close()}if(browser.child.exitCode===null)browser.child.kill();}}
}
main().catch(e=>{console.error(e);process.exitCode=1});

/* Read-only isolated-browser audit: real inputs plus explicitly frozen frame inspection. */
const fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
const h=require('../harness/capture_silverwolf_baseline.cjs'),q=require('../harness/check_relay_scene.cjs');
const ROOT=path.resolve(__dirname,'../..'),OUT=path.join(ROOT,'references/silverwolf/review/character_render_audit_20261015');
const S='silverWolfActionDemo.getLiveScene()';
async function main(){
  const dest=path.join(OUT,'runtime_v2');await h.reserveOutput(dest);const server=await h.startServer(path.join(ROOT,'public'));let browser;
  const report={scope:'Actual WASD movement, DPR1/2 and file/HTTP; frozen source frames are diagnostic fixtures, not natural motion.',cases:[]};
  try{browser=await h.launchBrowser();
    for(const protocol of ['http','file'])for(const dpr of [1,2]){
      const page=await h.newPage(browser),name=protocol+'_dpr'+dpr,entry={name,samples:[],errors:page.errors};report.cases.push(entry);
      await page.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:dpr,mobile:false});
      await page.send('Page.navigate',{url:protocol==='http'?server.url.replace('index.html','training.html'):pathToFileURL(path.join(ROOT,'public/training.html')).href});
      await q.wait(page,`window.silverWolfActionDemo?.getLiveScene()?.environmentReady`);
      await h.evaluate(page,`document.getElementById('game-root').focus()`);await h.delay(300);
      const state=()=>h.evaluate(page,`(()=>{const s=${S},p=s.player,c=s.cameras.main,cv=s.game.canvas,r=cv.getBoundingClientRect(),clip=s.displayed3D?.clip;return {x:p.x,y:p.y,screenX:(p.x-c.scrollX)*c.zoom/${dpr},screenY:(p.y-c.scrollY)*c.zoom/${dpr},action:s.activeActionId,direction:s.lastDirection,frame:s.displayed3D?.frame,loading:s.displayed3D?.loading,scale:p.scaleX,alpha:p.alpha,blendAlpha:s.playerBlend.alpha,source:[p.frame.realWidth,p.frame.realHeight],clip:clip?{texture:clip.texture,path:clip.path,frameSize:clip.frameSize,count:clip.count,cycleMs:clip.cycleMs,movement:clip.movementDirection,packed:clip.packedFrame}:null,camera:{x:c.scrollX,y:c.scrollY,roundPixels:c.roundPixels,zoom:c.zoom},canvas:{width:cv.width,height:cv.height,cssWidth:r.width,cssHeight:r.height,filter:getComputedStyle(cv).filter,imageRendering:getComputedStyle(cv).imageRendering},renderer:s.game.renderer.type,fps:s.game.loop.actualFps,ghosts:s.fx.filter(x=>x.ghostScale).length}})()`);
      const shot=async suffix=>{const result=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(dest,name+'_'+suffix+'.png'),Buffer.from(result.data,'base64'))};
      let st=await state();await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:Math.min(1200,st.screenX+250),y:st.screenY,button:'none'});await h.delay(150);
      entry.idle=await state();await shot('idle');
      await h.evaluate(page,`(()=>{const s=${S};window.clarityTicks=[];window.clarityTick=()=>{const p=s.player,c=s.cameras.main;window.clarityTicks.push({time:performance.now(),x:p.x,y:p.y,scrollX:c.scrollX,scrollY:c.scrollY,frame:s.displayed3D?.frame,loading:s.displayed3D?.loading,texture:s.displayed3D?.clip?.texture})};s.events.on('postupdate',window.clarityTick)})()`);
      await q.key(page,'d',true);await h.delay(350);
      for(let i=0;i<5;i++){entry.samples.push(await state());await shot('moving_'+i);await h.delay(35)}
      // Freeze while the movement key is held to inspect the exact run frame.
      await h.evaluate(page,`(()=>{const s=${S};s.scene.pause();s.events.off('postupdate',window.clarityTick)})()`);
      await q.key(page,'d',false);entry.frozen=await state();await shot('run_frozen');
      entry.ticks=await h.evaluate(page,'window.clarityTicks');
      // Save original atlas pixels at 1:1 for the displayed frame, without scene scaling.
      if(protocol==='http'){
        const source=await h.evaluate(page,`(()=>{const p=${S}.player,f=p.frame,cv=document.createElement('canvas');cv.width=768;cv.height=768;const c=cv.getContext('2d');c.drawImage(f.source.image,f.cutX,f.cutY,f.cutWidth,f.cutHeight,f.x,f.y,f.cutWidth,f.cutHeight);return cv.toDataURL('image/png').split(',')[1]})()`);
        await fs.writeFile(path.join(dest,name+'_run_source.png'),Buffer.from(source,'base64'));
      }else entry.sourceExport='Skipped browser readback for file-origin canvas; native PNG remains available on disk';
      if(protocol==='http'&&dpr===1){
        await h.evaluate(page,`(()=>{const s=${S};s.releaseInput();s.scene.resume()})()`);
        entry.angles=[];
        for(let deg=0;deg<=360;deg+=10){
          const pos=await state(),rad=deg*Math.PI/180;
          await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:pos.screenX+140*Math.cos(rad),y:pos.screenY+140*Math.sin(rad),button:'none'});await h.delay(35);
          entry.angles.push({mouseDegrees:deg,state:await state()});
        }
      }
      await page.send('Page.close');await fs.writeFile(path.join(OUT,'runtime_v2.json'),JSON.stringify(report,null,2));console.log(name+' done');
    }
    await fs.writeFile(path.join(OUT,'runtime_v2.json'),JSON.stringify(report,null,2));
  }finally{await server.close();if(browser){const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close')}catch{}finally{c.close()}if(browser.child.exitCode===null)browser.child.kill()}}
}
main().catch(e=>{console.error(e);process.exitCode=1});

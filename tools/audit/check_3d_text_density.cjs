/* Regression for Phaser Text resolution after changing display density. */
const fs=require('node:fs/promises'),path=require('node:path');
const h=require('../harness/capture_silverwolf_baseline.cjs');
const ROOT=path.resolve(__dirname,'../..');
async function main(){
  const out=path.join(ROOT,'references/silverwolf/review/clarity_display_after_hd_verified');
  const browser=await h.launchBrowser(),server=await h.startServer(path.join(ROOT,'public')),report=[];
  try{
    for(const protocol of ['file','http']){
      const p=await h.newPage(browser);
      try{
        await p.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:2,mobile:false});
        await h.navigate(p,(protocol==='file'?'file:///D:/github/he2gl/public/training.html':server.url.replace('index.html','training.html'))+'?sample=chibi3d');
        await h.evaluate(p,`(async()=>{const a=silverWolfActionDemo;await a.prepare3DAction('idle_unarmed','down_right');a.setDirection('down_right');a.runAction('idle_unarmed');const s=a.getScene();s.previewPaused=true;s.previewElapsed=0;s.update(0,0)})()`);
        await h.delay(300);
        for(const [file,options] of [[`training_${protocol}_dpr2.png`,{}],[`${protocol}_dpr2_detail.png`,{clip:{x:560,y:220,width:320,height:320,scale:1}}]]){
          const shot=await p.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,...options});
          await fs.writeFile(path.join(out,file),Buffer.from(shot.data,'base64'));
        }
        for(const density of [2,1,1.25,2]){
          await p.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:density,mobile:false});await h.delay(130);
          const value=await h.evaluate(p,`(()=>{const s=silverWolfActionDemo.getScene();return {dpr:devicePixelRatio,canvasWidth:s.game.canvas.width,texts:[s.actionLabel,s.rigDebugText].map(t=>({styleResolution:t.style.resolution,textureResolution:t.frame.source.resolution,width:t.width,renderedWorldWidth:t.frame.realWidth/t.frame.source.resolution}))};})()`);
          const pass=value.canvasWidth===1440*density&&value.texts.every(t=>t.styleResolution===density&&t.textureResolution===density&&Math.abs(t.width-t.renderedWorldWidth)<=1/density);
          report.push({protocol,density,pass,...value});if(!pass)throw new Error(JSON.stringify(value));
        }
        if(p.errors.length)throw new Error(JSON.stringify(p.errors));
      }finally{p.close();}
    }
  }finally{await server.close();const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close');}catch{}finally{c.close();}if(browser.child.exitCode===null)browser.child.kill();await fs.writeFile(path.join(out,'text_density.json'),JSON.stringify(report,null,2)+'\n');}
  console.log(`TEXT_DENSITY_OK ${report.length}`);
}
main().catch(e=>{console.error(e);process.exitCode=1;});

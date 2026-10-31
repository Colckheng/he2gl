/* Chromium check of native display density, unchanged world registration, and real inputs. */
const fs = require('node:fs/promises'), path = require('node:path');
const {pathToFileURL} = require('node:url');
const h = require('../harness/capture_silverwolf_baseline.cjs');
const {wait, key, click} = require('../harness/check_relay_scene.cjs');
const ROOT = path.resolve(__dirname, '../..');
const S = '(window.neonRelay?.getScene() || silverWolfActionDemo.getScene())';
async function main() {
  const stage = process.argv[2] || 'after_hd';
  const expectedFrame = Number(process.argv[3] || 768);
  const out = path.join(ROOT, 'references/silverwolf/review/clarity_display_' + stage);
  await fs.mkdir(out, {recursive:true});
  const browser = await h.launchBrowser(), server = await h.startServer(path.join(ROOT, 'public'));
  const report = {stage, expectedFrame, scope:'Real Chromium; native Canvas (file) and WebGL (HTTP); same paused pose plus real mouse/keyboard input.', views:[]};
  try {
    for (const protocol of ['file','http']) for (const entry of ['training','index']) for (const dpr of entry === 'training' ? [1,1.25,2] : [2]) {
      const page = await h.newPage(browser), view = {protocol, entry, dpr, checks:[]}; report.views.push(view);
      const check = (name, pass, evidence) => { view.checks.push({name, pass:!!pass, evidence}); if (!pass) throw new Error(name+': '+JSON.stringify(evidence)); };
      const name = `${entry}_${protocol}_dpr${dpr}`;
      try {
        await page.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:dpr,mobile:false});
        const url = (protocol === 'file' ? pathToFileURL(path.join(ROOT,`public/${entry}.html`)).href : server.url.replace('index.html',`${entry}.html`)) + '?sample=chibi3d';
        await page.send('Page.navigate',{url});
        await wait(page, entry === 'index' ? 'Boolean(window.neonRelay?.getScene()?.ready)' : 'Boolean(window.silverWolfActionDemo?.getScene()?.player)',30000);
        if (entry === 'training') {
          await h.evaluate(page,`(async()=>{const a=silverWolfActionDemo; await a.prepare3DAction('idle_unarmed','down_right'); a.setDirection('down_right'); a.runAction('idle_unarmed'); const s=a.getScene(); s.previewPaused=true; s.previewElapsed=0; s.update(0,0); return true;})()`);
        } else await click(page,'relay-primary');
        await h.delay(300);
        view.initial = await h.evaluate(page,`(()=>{const s=${S},g=s.game,c=g.canvas,r=c.getBoundingClientRect(),p=s.player,cam=s.cameras.main; return {dpr:devicePixelRatio,canvas:{width:c.width,height:c.height,cssWidth:r.width,cssHeight:r.height,cssFilter:getComputedStyle(c).filter},renderer:{type:g.renderer.type,width:g.renderer.width,height:g.renderer.height},camera:{zoom:cam.zoom,width:cam.width,height:cam.height,worldWidth:cam.worldView.width,worldHeight:cam.worldView.height},player:{x:p.x,y:p.y,scaleX:p.scaleX,scaleY:p.scaleY,originX:p.originX,originY:p.originY,texture:p.texture.key,frame:p.frame.name,packedWidth:p.frame.width,packedHeight:p.frame.height,sourceWidth:p.frame.realWidth,sourceHeight:p.frame.realHeight,worldCanvasWidth:p.frame.realWidth*p.scaleX,bodyWidth:p.body.width,bodyHeight:p.body.height}};})()`);
        const snap = await page.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
        await fs.writeFile(path.join(out,`${name}.png`),Buffer.from(snap.data,'base64'));
        if (entry === 'training') {
          // Exact CSS crop and paused phase used by the immutable pre-fix capture.
          const crop=await page.send('Page.captureScreenshot',{format:'png',clip:{x:560,y:220,width:320,height:320,scale:1},captureBeyondViewport:false});
          await fs.writeFile(path.join(out,`${protocol}_dpr${dpr}_detail.png`),Buffer.from(crop.data,'base64'));
        }
        const v = view.initial;
        check('native_canvas_density',v.canvas.width===1440*dpr&&v.canvas.height===900*dpr&&v.canvas.cssWidth===1440&&v.canvas.cssHeight===900,v.canvas);
        check('native_character_source',v.player.sourceWidth===expectedFrame&&v.player.sourceHeight===expectedFrame,v.player);
        check('fixed_world_registration',Math.abs(v.player.worldCanvasWidth-419.590243902439)<1e-5&&v.player.scaleX===v.player.scaleY&&v.player.originX===.5&&v.player.originY===.7,v.player);
        if (entry === 'training') await h.evaluate(page,'silverWolfActionDemo.stop(); document.getElementById("game-root").focus(); true');
        await wait(page,`${S}.isLab===false`);
        for (const [width,height] of [[1440,900],[1024,768]]) {
          await page.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:dpr,mobile:false});
          await h.delay(180);
          // Match Camera.preRender's actual rounded physical origin. worldView is an
          // integer culling rectangle and differs by up to a CSS pixel at fractional DPR.
          const x = width/2+100, y = height/2-50;
          await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y,button:'none'});
          await h.delay(50);
          const evidence = await h.evaluate(page,`(()=>{const s=${S},p=s.input.activePointer.positionToCamera(s.cameras.main),c=s.cameras.main,r=s.game.canvas.getBoundingClientRect(),ox=c.width*c.originX,oy=c.height*c.originY,ex=c.scrollX+((${x}-r.x)*s.game.canvas.width/r.width-Math.floor(c.x+ox+.5))/c.zoom+ox,ey=c.scrollY+((${y}-r.y)*s.game.canvas.height/r.height-Math.floor(c.y+oy+.5))/c.zoom+oy,a=s.readActionAim(),dx=ex-s.player.x,dy=ey-s.player.y,len=Math.hypot(dx,dy); return {width:s.game.canvas.width,height:s.game.canvas.height,worldWidth:c.worldView.width,worldHeight:c.worldView.height,aimError:Math.hypot(p.x-ex,p.y-ey),effectiveAimError:Math.hypot(a.vector.x-dx/len,a.vector.y-dy/len),stance:s.state.stance,hasPointerAim:s.hasPointerAim};})()`);
          check(`viewport_and_real_mouse_${width}`,evidence.width===width*dpr&&evidence.height===height*dpr&&Math.abs(evidence.worldWidth-width)<1e-5&&Math.abs(evidence.worldHeight-height)<1e-5&&evidence.aimError<.01&&(evidence.stance==='unarmed'||evidence.effectiveAimError<.001),evidence);
        }
        if (dpr === 2) {
          await key(page,'d',true);
          await wait(page,`${S}.player.body.velocity.x===315`);
          const motion = await h.evaluate(page,`new Promise(resolve=>{const s=${S},b=s.player.body,begin=b.position.x; let elapsed=0,steps=0; const onStep=dt=>{elapsed+=dt; if(++steps===18){s.physics.world.off('worldstep',onStep);resolve({distance:b.position.x-begin,seconds:elapsed,speed:(b.position.x-begin)/elapsed,velocity:b.velocity.x,bodyWidth:b.width,bodyHeight:b.height,scaleX:s.player.scaleX,scaleY:s.player.scaleY,originX:s.player.originX,originY:s.player.originY});}};s.physics.world.on('worldstep',onStep);})`);
          await key(page,'d',false); await wait(page,`${S}.player.body.velocity.x===0`);
          check('real_keyboard_fixed_world_speed',Math.abs(motion.speed-315)<.01&&motion.velocity===315&&motion.scaleX===motion.scaleY&&motion.originX===.5&&motion.originY===.7,motion);
          await page.send('Emulation.setDeviceMetricsOverride',{width:1024,height:768,deviceScaleFactor:1,mobile:false});
          await h.delay(250);
          const evidence=await h.evaluate(page,`(()=>{const s=${S};return {width:s.game.canvas.width,zoom:s.cameras.main.zoom,worldWidth:s.cameras.main.worldView.width,dpr:devicePixelRatio};})()`);
          check('density_change_without_css_resize',evidence.width===1024&&evidence.zoom===1&&evidence.worldWidth===1024,evidence);
        }
        check('no_runtime_errors',page.errors.length===0,page.errors);
      } catch(error) { view.failure=error.stack; }
      finally { view.errors=page.errors; page.close(); }
      console.log(JSON.stringify({name,checks:view.checks.length,failure:view.failure||null}));
    }
  } finally {
    await server.close();
    const c=h.connect(browser.ws);try{await c.opened;await c.send('Browser.close');}catch{}finally{c.close();}
    if(browser.child.exitCode===null)browser.child.kill();
    report.summary={checks:report.views.flatMap(v=>v.checks).length,failed:report.views.filter(v=>v.failure).map(v=>({entry:v.entry,protocol:v.protocol,dpr:v.dpr,error:v.failure})),runtimeErrors:report.views.flatMap(v=>v.errors||[])};
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report.summary)); if(report.summary.failed.length||report.summary.runtimeErrors.length)process.exitCode=1;
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});

/* Verify the isolated gait review with real DOM controls and local Chromium. */
const fs=require('node:fs/promises'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const h=require('../harness/capture_silverwolf_baseline.cjs');
const ROOT=path.resolve(__dirname,'../..');
const OUT=path.resolve(process.argv[2]||path.join(ROOT,'references/silverwolf/model3d/relative_gait_v1'));
const snapshot=page=>h.evaluate(page,'window.relativeGaitReview.snapshot()');
async function wait(page,expression){for(let i=0;i<150;i++){if(await h.evaluate(page,expression))return;await h.delay(100);}throw Error('Timed out: '+expression);}
async function click(page,selector){const p=await h.evaluate(page,`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);await page.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...p});await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...p});}
async function captureContactSheet(page,report){
 await page.send('Emulation.setDeviceMetricsOverride',{width:1280,height:860,deviceScaleFactor:1,mobile:false});await page.send('Page.reload');await wait(page,'Boolean(window.relativeGaitReview?.snapshot().ready)');
 await click(page,'#rate');for(const type of ['keyDown','keyUp'])await page.send('Input.dispatchKeyEvent',{type,key:'End',code:'End',windowsVirtualKeyCode:35});for(const type of ['keyDown','keyUp'])await page.send('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 const directory=path.join(OUT,'review');await fs.mkdir(directory,{recursive:true});const frames=[];
 for(const gait of ['strafe_left','strafe_right']){
  await click(page,`[data-gait="${gait}"]`);
  for(const phase of [.125,.375,.625,.875]){
   if((await snapshot(page)).paused)await click(page,'#pause');
   await wait(page,`(()=>{const p=window.relativeGaitReview.snapshot().newPhase;return p>=${phase}&&p<${phase+.1}})()`);
   await click(page,'#pause');await h.delay(20);const s=await snapshot(page);
   const clip=await h.evaluate(page,'(()=>{const r=document.getElementById("stage").getBoundingClientRect();return{x:r.x+r.width*.75-128,y:r.y+62,width:256,height:246,scale:1}})()');
   const image=await page.send('Page.captureScreenshot',{format:'png',clip});const filename=`${gait}_${Math.round(phase*1000)}.png`;await fs.writeFile(path.join(directory,filename),Buffer.from(image.data,'base64'));
   frames.push({gait,requestedPhase:phase,capturedPhase:s.newPhase,frame:s.sprites[1].frame,path:`review/${filename}`});
  }
 }
 report.contactFrames=frames;
 const html='<!doctype html><meta charset="utf-8"><title>侧移四相位</title><style>body{margin:0;padding:26px;background:#10151e;color:#c9dbea;font:14px "Microsoft YaHei",sans-serif}h1{font-size:21px;font-weight:500}p{font-size:12px;color:#a1b2c5}section{display:grid;grid-template-columns:repeat(4,256px);gap:12px;margin:15px 0 22px}img{display:block;width:256px;height:246px}figcaption{font-size:12px;padding:8px;background:#192532}figure{margin:0}</style><h1>侧移小样 · 浏览器四相位截图</h1><p>身体朝右；镜头跟随，315 世界像素/秒 × 0.25；真实播放后暂停采样。仅新步态，人物保持游戏显示尺寸。</p>'+['strafe_left','strafe_right'].map(gait=>'<h2 style="font-size:14px;font-weight:500">'+(gait==='strafe_left'?'左侧移 ↑':'右侧移 ↓')+'</h2><section>'+frames.filter(f=>f.gait===gait).map(f=>`<figure><img src="${f.path}"><figcaption>相位 ${(f.capturedPhase*100).toFixed(1)}% · 帧 ${Number(f.frame)+1}/24</figcaption></figure>`).join('')+'</section>').join('');
 await fs.writeFile(path.join(OUT,'contact_sheet.html'),html);
 await page.send('Page.navigate',{url:pathToFileURL(path.join(OUT,'contact_sheet.html')).href});await wait(page,'document.images.length===8&&Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0)');await page.send('Emulation.setDeviceMetricsOverride',{width:1130,height:810,deviceScaleFactor:1,mobile:false});
 const screenshot=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(OUT,'contact_sheet.png'),Buffer.from(screenshot.data,'base64'));
}
async function main(){
 const report={createdAt:new Date().toISOString(),scope:'Isolated Phaser review, file protocol, real control clicks; no game integration, collision or eight-facing acceptance.',checks:[],errors:[]};
 let browser,page;
 const check=(id,pass,evidence)=>{report.checks.push({id,pass:!!pass,evidence});if(!pass)throw Error(id);};
 try{
  browser=await h.launchBrowser();page=await h.newPage(browser);
  await page.send('Emulation.setDeviceMetricsOverride',{width:1280,height:860,deviceScaleFactor:1,mobile:false});
  await page.send('Page.navigate',{url:pathToFileURL(path.join(OUT,'index.html')).href});
  await wait(page,'Boolean(window.relativeGaitReview?.snapshot().ready)');
  let s=await snapshot(page);report.initial=s;
  check('all_five_atlases_registered',s.clips.length===5&&s.clips.every(c=>c.registered),s.clips);
  check('original_canvas_origin_scale_preserved',s.clips.every(c=>c.sourceSize.width===768&&c.sourceSize.height===768&&c.origin.x===.5&&c.origin.y===.7&&Math.abs(c.scale-.5463414634146342)<1e-12));
  check('canvas_css_world_scale_one',s.canvas.width===s.logicalCanvas.width&&s.canvas.cssWidth===s.logicalCanvas.width,s.canvas);
  for(const id of ['forward','backward','strafe_left','strafe_right']){
   await click(page,`[data-gait="${id}"]`);await h.delay(180);const before=await snapshot(page);await h.delay(180);const after=await snapshot(page);
   check(id+'_selected_registered',after.selected===id&&after.sprites[0].texture==='old_forward'&&after.sprites[1].texture==='sample_'+id);
   check(id+'_distance_phase_advance',after.distance>before.distance&&after.oldPhase!==before.oldPhase&&after.newPhase!==before.newPhase,{before:{distance:before.distance,oldPhase:before.oldPhase,newPhase:before.newPhase},after:{distance:after.distance,oldPhase:after.oldPhase,newPhase:after.newPhase}});
   const dx=after.world.x-before.world.x,dy=after.world.y-before.world.y;
   check(id+'_correct_movement',id==='forward'?dx>0&&dy===0:id==='backward'?dx<0&&dy===0:id==='strafe_left'?dx===0&&dy<0:dx===0&&dy>0,{dx,dy});
   check(id+'_sprites_keep_registration',after.sprites.every(sprite=>sprite.originX===.5&&sprite.originY===.7&&sprite.scaleX===sprite.scaleY&&Math.abs(sprite.scaleX-.5463414634146342)<1e-12));
  }
  await click(page,'[data-gait="backward"]');await h.delay(170);await click(page,'#pause');await h.delay(60);const frozen=await snapshot(page);await h.delay(220);s=await snapshot(page);
  check('pause_freezes_displacement_and_both_phases',s.paused&&s.distance===frozen.distance&&s.oldPhase===frozen.oldPhase&&s.newPhase===frozen.newPhase);
  await click(page,'#rate');await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'End',code:'End',windowsVirtualKeyCode:35});await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'End',code:'End',windowsVirtualKeyCode:35});await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await h.delay(50);
  s=await snapshot(page);check('slow_rate_control',s.rate===.25,s.rate);
  await click(page,'#grid');check('grid_control',!(await snapshot(page)).grid);await click(page,'#grid');
  const shot=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(OUT,'review_screenshot.png'),Buffer.from(shot.data,'base64'));
  await click(page,'#pause');await h.delay(240);s=await snapshot(page);check('resume_advances_at_slow_rate',!s.paused&&s.distance>frozen.distance&&s.distance-frozen.distance<45,{before:frozen.distance,after:s.distance});
  await page.send('Emulation.setDeviceMetricsOverride',{width:1280,height:860,deviceScaleFactor:2,mobile:false});await page.send('Page.reload');await wait(page,'Boolean(window.relativeGaitReview?.snapshot().ready)');s=await snapshot(page);
  check('dpr_two_keeps_css_world_scale',s.density===2&&s.canvas.width===s.logicalCanvas.width*2&&s.canvas.cssWidth===s.logicalCanvas.width,s.canvas);
  check('no_horizontal_overflow',await h.evaluate(page,'document.documentElement.scrollWidth<=innerWidth'));
  check('no_runtime_errors',page.errors.length===0,page.errors);report.final=s;
  await captureContactSheet(page,report);check('side_step_contact_frames_loaded',report.contactFrames.length===8&&page.errors.length===0,page.errors);
 }catch(error){report.errors.push(error.stack);if(page){try{const shot=await page.send('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(OUT,'review_failure.png'),Buffer.from(shot.data,'base64'));}catch{}}}
 finally{if(page){report.browserErrors=page.errors;page.close();}if(browser){const control=h.connect(browser.ws);try{await control.opened;await control.send('Browser.close');}catch{}finally{control.close();}await h.delay(200);if(browser.child.exitCode===null)browser.child.kill();}
 report.summary={checks:report.checks.length,failed:report.checks.filter(c=>!c.pass).map(c=>c.id),errors:report.errors.length};await fs.writeFile(path.join(OUT,'review_check.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.summary));if(report.summary.failed.length||report.errors.length)process.exitCode=1;}
}
main().catch(e=>{console.error(e);process.exitCode=1;});

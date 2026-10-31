/* Isolated file/HTTP review checks. No game input or runtime writes. */
const fs=require('node:fs/promises'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const h=require('../harness/capture_silverwolf_baseline.cjs');
const ROOT=path.resolve(__dirname,'../..'),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
async function walk(root){
  const files=[];for(const entry of await fs.readdir(root,{withFileTypes:true})){
    const file=path.join(root,entry.name);if(entry.isDirectory())files.push(...await walk(file));else if(entry.isFile())files.push(file);
  }return files;
}
async function publicIntegrity(){
  const reference='references/silverwolf/review/polish_runtime_20260908_v8/snapshot_manifest.json';
  const manifest=JSON.parse(await fs.readFile(path.join(ROOT,reference),'utf8')).filter(entry=>entry.path.startsWith('public/'));
  const expected=new Map(manifest.map(entry=>[entry.path,entry.sha256])),current={};
  for(const file of await walk(path.join(ROOT,'public')))current[path.relative(ROOT,file).replaceAll(path.sep,'/')]=sha(await fs.readFile(file));
  return {reference,files:Object.keys(current).length,changed:Object.keys(current).filter(file=>expected.has(file)&&expected.get(file)!==current[file]),
    added:Object.keys(current).filter(file=>!expected.has(file)),removed:[...expected.keys()].filter(file=>!Object.hasOwn(current,file)),hashes:current};
}
async function main(){
  const args=process.argv.slice(2),option=key=>args.includes(key)?args[args.indexOf(key)+1]:null;
  if(!option('--source')||!option('--out'))throw new Error('Required: --source REVIEW_DIRECTORY --out NEW_DIRECTORY');
  const source=path.resolve(ROOT,option('--source')),out=path.resolve(ROOT,option('--out'));
  await h.reserveOutput(out);
  const report={createdAt:new Date().toISOString(),source,protocols:[],bundleChecks:[],publicIntegrity:await publicIntegrity()};
  await fs.writeFile(path.join(out,'test_runner.cjs'),await fs.readFile(__filename),{flag:'wx'});
  const manifest=JSON.parse(await fs.readFile(path.join(source,'bundle_hashes.json'),'utf8'));
  for(const [file,hash] of Object.entries(manifest))report.bundleChecks.push({file,pass:sha(await fs.readFile(path.join(source,file)))===hash});
  const broken=path.join(out,'missing_asset_fixture');await fs.mkdir(broken);
  for(const file of Object.keys(manifest).filter(file=>file!=='candidate_01.png'))await fs.copyFile(path.join(source,file),path.join(broken,file));
  const server=await h.startServer(source),brokenServer=await h.startServer(broken);let browser;
  try{
    browser=await h.launchBrowser();
    for(const [protocol,url,brokenUrl] of [['file',pathToFileURL(path.join(source,'index.html')).href,pathToFileURL(path.join(broken,'index.html')).href],['http',server.url,brokenServer.url]]){
      const page=await h.newPage(browser),result={protocol,checks:[],errors:page.errors};report.protocols.push(result);
      const evaluate=code=>h.evaluate(page,code);
      const check=(id,pass,evidence)=>{result.checks.push({id,pass:Boolean(pass),evidence});console.log(`${protocol} ${id}: ${pass?'PASS':'FAIL'}`);};
      await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`window.__draws=[];const original=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(image,...args){__draws.push({canvas:this.canvas.id,args,alpha:this.globalAlpha});return original.call(this,image,...args);};`});
      try{
        await page.send('Page.navigate',{url});
        for(let i=0;i<100&&!await evaluate('Boolean(window.silverWolfIdlePoseReview?.ready)');i++)await h.delay(50);
        check('review_ready',await evaluate('Boolean(window.silverWolfIdlePoseReview?.ready)'));
        let state=await evaluate('silverWolfIdlePoseReview.getState()');
        check('four_original_sources_and_default_game_scale',state.sources.length===4&&state.sources[0].size.every(v=>v===768)&&state.sources.slice(1).every(s=>s.size.every(v=>v===1254))&&state.scale===.32,state);
        check('rgb_candidates_fail_without_visual_promotion',await evaluate('IDLE_POSE_REVIEW.candidates.every(c=>!c.technicalReady&&!c.limitedPreparationEligible&&!c.visualAccepted)&&IDLE_POSE_REVIEW.base.technicalReady'));
        check('default_paused_neutral_frame',!state.playing&&state.frame===0);
        await h.delay(700);check('paused_frame_stable',await evaluate('silverWolfIdlePoseReview.getState().frame===0'));
        await evaluate(`document.getElementById('step').click()`);
        check('manual_switch_and_pause',await evaluate('silverWolfIdlePoseReview.getState().frame===1&&!silverWolfIdlePoseReview.getState().playing'));
        await evaluate(`document.getElementById('step').click()`);
        check('manual_return_to_base',await evaluate('silverWolfIdlePoseReview.getState().frame===0'));
        await evaluate(`document.getElementById('play').click()`);
        for(let i=0;i<25&&await evaluate('silverWolfIdlePoseReview.getState().frame===0');i++)await h.delay(50);
        check('play_alternates_without_blending',await evaluate('silverWolfIdlePoseReview.getState().playing&&silverWolfIdlePoseReview.getState().frame===1&&__draws.every(call=>call.alpha===1)'));
        await evaluate(`document.getElementById('candidate').value=2;document.getElementById('candidate').dispatchEvent(new Event('change'));`);
        check('candidate_selection_resets_and_pauses',await evaluate('silverWolfIdlePoseReview.getState().selected===2&&silverWolfIdlePoseReview.getState().frame===0&&!silverWolfIdlePoseReview.getState().playing'));
        await evaluate(`document.getElementById('scale').value=1;document.getElementById('scale').dispatchEvent(new Event('change'));`);
        check('one_to_one_full_canvas_with_no_auto_crop',await evaluate(`silverWolfIdlePoseReview.getState().scale===1&&['base','proposed','blink'].every(id=>document.getElementById(id).width===816)&&__draws.slice(-3).every(call=>JSON.stringify(call.args)==='[24,24,768,768]')`));
        await evaluate(`document.getElementById('background').value='green';document.getElementById('background').dispatchEvent(new Event('change'));silverWolfIdlePoseReview.setScale(.32);`);
        check('background_control_and_actual_scale_dimensions',await evaluate(`silverWolfIdlePoseReview.getState().background==='green'&&document.getElementById('base').width===294&&document.getElementById('base').getBoundingClientRect().width===296`));
        check('fixed_whole_canvas_destination_every_draw',await evaluate('__draws.every(call=>call.args.length===4&&call.args[0]===24&&call.args[1]===24&&call.args[2]===call.args[3]&&[245.76,768].includes(call.args[2]))'));
        check('invalid_inputs_do_not_mutate_state',await evaluate(`(()=>{const api=silverWolfIdlePoseReview,before=JSON.stringify(api.getState());let failures=0;for(const fn of [()=>api.setCandidate(-1),()=>api.setFrame(2),()=>api.setScale(.5),()=>api.setBackground('purple')])try{fn()}catch{failures++}return failures===4&&JSON.stringify(api.getState())===before;})()`));
        check('metadata_and_original_prompt_links_present',await evaluate(`document.querySelectorAll('#metadata tr').length===4&&document.querySelectorAll('#metadata a').length===7&&document.getElementById('status').textContent.includes('未接入')`));
        check('no_game_or_storage_mutation',await evaluate(`!window.silverWolfPrototype&&!window.silverWolfActionDemo&&silverWolfIdlePoseReview.getState().runtimeModified===false`));
        await evaluate(`silverWolfIdlePoseReview.setBackground('dark');silverWolfIdlePoseReview.setCandidate(0);silverWolfIdlePoseReview.setFrame(1);`);
        const screenshot=await page.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:1280,height:Math.ceil(await evaluate('document.documentElement.scrollHeight')),scale:1}});
        await fs.writeFile(path.join(out,`${protocol}_review.png`),Buffer.from(screenshot.data,'base64'),{flag:'wx'});
        check('no_browser_errors',page.errors.length===0,page.errors);
      }catch(error){check('unexpected_error',false,error.stack);}finally{page.close();}
      const failurePage=await h.newPage(browser);
      try{
        await failurePage.send('Page.navigate',{url:brokenUrl});
        for(let i=0;i<100&&!await h.evaluate(failurePage,`document.getElementById('error')?.textContent`);i++)await h.delay(50);
        check('missing_asset_fails_visibly_and_controls_stay_disabled',await h.evaluate(failurePage,`document.getElementById('error').textContent.includes('candidate_01.png')&&!window.silverWolfIdlePoseReview&&[...document.querySelectorAll('button,select')].every(control=>control.disabled)`));
        result.expectedMissingAssetErrors=failurePage.errors;
      }finally{failurePage.close();}
    }
    const integrity=report.publicIntegrity;
    report.summary={checks:report.protocols.reduce((n,p)=>n+p.checks.length,0),failed:report.protocols.flatMap(p=>p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}:${c.id}`)),
      bundleHashesValid:report.bundleChecks.every(c=>c.pass),publicUnchanged:!integrity.changed.length&&!integrity.added.length&&!integrity.removed.length};
    await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    console.log(JSON.stringify(report.summary,null,2));
    if(report.summary.failed.length||!report.summary.bundleHashesValid||!report.summary.publicUnchanged)process.exitCode=1;
  }finally{
    await Promise.all([server.close(),brokenServer.close()]);
    if(browser){const control=h.connect(browser.ws);try{await control.opened;await control.send('Browser.close');}catch{}finally{control.close();}
      await h.delay(200);if(browser.child.exitCode===null)browser.child.kill();}
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});

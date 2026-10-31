/* Capture an immutable, playable baseline using an isolated local Chromium.
 * Node >= 22; no npm packages. Optional ffmpeg creates timestamped VFR video.
 * This is an audit: known gameplay defects are recorded, not treated as success.
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { createHash } = require('node:crypto');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const ROOT = path.resolve(__dirname, '../..');
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const SCENE = '(window.silverWolfActionDemo.getScene?.() || window.silverWolfPrototype.scene.getScene("combat-preview"))';
const DIRECTIONS = {
  right: ['d'], up_right: ['w', 'd'], up: ['w'], up_left: ['w', 'a'],
  left: ['a'], down_left: ['s', 'a'], down: ['s'], down_right: ['s', 'd'],
};
const VECTORS = { right:[1,0], up_right:[1,-1], up:[0,-1], up_left:[-1,-1],
  left:[-1,0], down_left:[-1,1], down:[0,1], down_right:[1,1] };

async function exists(file) { try { await fs.access(file); return true; } catch { return false; } }
async function filesUnder(dir) {
  const files = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await filesUnder(absolute));
    else if (entry.isFile()) files.push(absolute);
  }
  return files.sort();
}
async function json(file, value) { await fs.writeFile(file, JSON.stringify(value, null, 2) + '\n', { flag:'wx' }); }
async function reserveOutput(out) {
  await fs.mkdir(path.dirname(out), { recursive:true });
  await fs.mkdir(out); // EEXIST is intentional: never overwrite any previous capture.
}
async function snapshot(out) {
  const manifest = [];
  for (const folder of ['public', 'docs', 'tools']) {
    for (const file of await filesUnder(path.join(ROOT, folder))) {
      if (file.includes(`${path.sep}__pycache__${path.sep}`)) continue;
      const relative = path.relative(ROOT, file);
      const bytes = await fs.readFile(file);
      const destination = path.join(out, 'snapshot', relative);
      await fs.mkdir(path.dirname(destination), { recursive:true });
      await fs.writeFile(destination, bytes, { flag:'wx' });
      manifest.push({ path:relative.split(path.sep).join('/'), bytes:bytes.length,
        sha256:createHash('sha256').update(bytes).digest('hex') });
    }
  }
  await json(path.join(out, 'snapshot_manifest.json'), manifest);
  return manifest;
}

async function startServer(root) {
  const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
    '.css':'text/css; charset=utf-8', '.png':'image/png', '.json':'application/json' };
  const server = http.createServer(async (req, res) => {
    try {
      const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name));
      const relative = path.relative(root, file);
      if (relative.startsWith('..') || path.isAbsolute(relative)) { res.writeHead(403).end(); return; }
      const bytes = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type':types[path.extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store' });
      res.end(bytes);
    } catch { res.writeHead(404).end('Not found'); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return { url:`http://127.0.0.1:${server.address().port}/index.html`,
    close:() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }) };
}

function connect(wsUrl) {
  const socket = new WebSocket(wsUrl);
  const pending = new Map();
  const listeners = new Map();
  let nextId = 1;
  const opened = new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once:true });
    socket.addEventListener('error', () => reject(new Error('CDP connection failed')), { once:true });
  });
  socket.addEventListener('message', ({data}) => {
    const message = JSON.parse(data);
    if (message.id && pending.has(message.id)) {
      const item = pending.get(message.id); pending.delete(message.id); clearTimeout(item.timer);
      if (message.error) item.reject(new Error(message.error.message)); else item.resolve(message.result || {});
    } else for (const callback of listeners.get(message.method) || []) callback(message.params);
  });
  socket.addEventListener('close', () => {
    for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error('CDP closed')); }
    pending.clear();
  });
  return {
    opened,
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = nextId++;
        const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
        pending.set(id, {resolve, reject, timer});
        socket.send(JSON.stringify({id, method, params}));
      });
    },
    on(method, callback) { if (!listeners.has(method)) listeners.set(method, new Set()); listeners.get(method).add(callback); },
    off(method, callback) { listeners.get(method)?.delete(callback); },
    close() { socket.close(); },
  };
}

async function launchBrowser() {
  const candidates = [process.env.SILVERWOLF_BROWSER,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean);
  let executable;
  for (const candidate of candidates) if (await exists(candidate)) { executable = candidate; break; }
  if (!executable) throw new Error('Set SILVERWOLF_BROWSER to an installed Chromium executable.');
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'silverwolf-baseline-'));
  const child = spawn(executable, ['--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--autoplay-policy=no-user-gesture-required', '--window-size=1280,720', 'about:blank'],
    {windowsHide:true, stdio:'ignore'});
  let launchError;
  child.on('error', error => { launchError = error; });
  for (let i=0; i<100; i++) {
    if (launchError) throw launchError;
    if (child.exitCode !== null) throw new Error(`Chromium exited: ${child.exitCode}`);
    const portFile = path.join(profile, 'DevToolsActivePort');
    if (await exists(portFile)) {
      const [port, wsPath] = (await fs.readFile(portFile, 'utf8')).trim().split(/\r?\n/);
      return { executable, profile, child, endpoint:`http://127.0.0.1:${port}`, ws:`ws://127.0.0.1:${port}${wsPath}` };
    }
    await delay(100);
  }
  child.kill();
  throw new Error('Chromium did not expose its debugging endpoint.');
}
async function evaluate(page, expression) {
  const result = await page.send('Runtime.evaluate', {expression, returnByValue:true, awaitPromise:true});
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result?.value;
}
async function waitFor(page, expression) {
  for (let i=0; i<100; i++) { if (await evaluate(page, expression)) return; await delay(100); }
  throw new Error(`Page not ready: ${expression}`);
}
async function newPage(browser) {
  const response = await fetch(`${browser.endpoint}/json/new?about:blank`, {method:'PUT'});
  if (!response.ok) throw new Error(`CDP target failed: ${response.status}`);
  const target = await response.json();
  const page = connect(target.webSocketDebuggerUrl);
  await page.opened;
  page.errors = [];
  page.on('Runtime.exceptionThrown', item => page.errors.push({kind:'exception', detail:item.exceptionDetails}));
  page.on('Runtime.consoleAPICalled', item => { if (item.type === 'error') page.errors.push({kind:'console', args:item.args}); });
  page.on('Network.loadingFailed', item => { if (!item.canceled) page.errors.push({kind:'network', ...item}); });
  for (const method of ['Page.enable', 'Runtime.enable', 'Network.enable']) await page.send(method);
  await page.send('Emulation.setDeviceMetricsOverride', {width:1280, height:720, deviceScaleFactor:1, mobile:false});
  // Deterministic targets only; no game behavior is patched by the baseline harness.
  await page.send('Page.addScriptToEvaluateOnNewDocument', {source:
    'Math.random = (() => { let seed = 7427; return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); })();'});
  return page;
}
async function navigate(page, url) {
  await page.send('Page.navigate', {url});
  await waitFor(page, `Boolean(window.silverWolfActionDemo && window.silverWolfPrototype?.scene?.getScene('combat-preview')?.player)`);
  await delay(160);
}
async function press(page, key, down) {
  const code = key === ' ' ? 'Space' : /^\d$/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`;
  const vk = key === ' ' ? 32 : key.toUpperCase().charCodeAt(0);
  await page.send('Input.dispatchKeyEvent', {type:down?'keyDown':'keyUp', key, code, windowsVirtualKeyCode:vk, nativeVirtualKeyCode:vk});
}
async function tap(page, key) { await press(page, key, true); await delay(35); await press(page, key, false); }
async function aim(page, direction, type = 'mouseMoved') {
  const [x, y] = VECTORS[direction];
  const point = await evaluate(page, `(() => {
    const s=${SCENE}; const center={x:s.player.x-s.cameras.main.scrollX,y:s.player.y-s.cameras.main.scrollY};
    for(const distance of [1,0.8,0.6,0.4]) {
      const point={x:Math.round(center.x+${x}*235*distance),y:Math.round(center.y+${y}*180*distance)};
      if(document.elementFromPoint(point.x,point.y)?.tagName==='CANVAS') return point;
    }
    throw new Error('No unobstructed canvas point for aiming ${direction}');
  })()`);
  await page.send('Input.dispatchMouseEvent', {type, x:point.x, y:point.y,
    button:type==='mouseMoved'?'none':'left', buttons:type==='mousePressed'?1:0, clickCount:type==='mouseMoved'?0:1});
}
async function state(page) {
  return evaluate(page, `(() => {
    const s=${SCENE}; const p=s.weaponPose; const w=s.weaponSprite;
    let visualMuzzle=null, muzzleError=null;
    if(p) { const dx=(p.weapon.muzzle.x-p.weapon.grip.x)*w.scaleX; const dy=(p.weapon.muzzle.y-p.weapon.grip.y)*w.scaleY;
      visualMuzzle={x:w.x+dx*Math.cos(w.rotation)-dy*Math.sin(w.rotation), y:w.y+dx*Math.sin(w.rotation)+dy*Math.cos(w.rotation)};
      muzzleError=Math.hypot(visualMuzzle.x-p.muzzle.x, visualMuzzle.y-p.muzzle.y); }
    return {action:s.activeActionId, movement:s.state.movement, stance:s.state.stance, direction:s.lastDirection,
      simulationTime:s.simulationTime,lockElapsed:s.actionLock?s.simulationTime-s.actionLock.startedAt:null,
      runPhase:s.runPhase, actionPhase:s.actionPhase, texture:s.player.texture.key, blend:s.playerBlend.alpha,
      x:s.player.x, y:s.player.y, hp:s.hp, dead:s.isDead, hits:s.hits, bullets:s.bullets.length,
      lock:s.actionLock?.id||null, weapon:s.currentWeaponId, weaponAngle:w.rotation, weaponDepth:w.depth,
      playerDepth:s.player.depth, handDepth:s.handOverlay.depth, velocity:{x:s.player.body.velocity.x,y:s.player.body.velocity.y},
      muzzle:p?.muzzle||null, visualMuzzle, muzzleError, front:p?.front, aim:p?.vector||null};
  })()`);
}
async function screenshot(page, directory, name) {
  const result = await page.send('Page.captureScreenshot', {format:'png', captureBeyondViewport:false});
  await fs.writeFile(path.join(directory, `${name}.png`), Buffer.from(result.data, 'base64'), {flag:'wx'});
}

async function waitForState(page, predicate, timeoutMs = 5000) {
  // Wall time is not simulation time: Phaser smooths/clamps delta under renderer load.
  const started=performance.now(),initial=await state(page);
  let current=initial;
  while(!predicate(current)&&performance.now()-started<timeoutMs){await delay(50);current=await state(page);}
  return {matched:Boolean(predicate(current)),waitedMs:Math.round(performance.now()-started),initial,current};
}

async function record(page, directory) {
  await fs.mkdir(directory);
  const frames = [];
  let writes = Promise.resolve();
  let writeError;
  const handler = frame => {
    page.send('Page.screencastFrameAck', {sessionId:frame.sessionId}).catch(()=>{});
    const filename = `frame_${String(frames.length).padStart(6,'0')}.jpg`;
    frames.push({filename, timestamp:frame.metadata.timestamp});
    writes = writes.then(()=>fs.writeFile(path.join(directory, filename), Buffer.from(frame.data,'base64'), {flag:'wx'}))
      .catch(error=>{ writeError=error; });
  };
  page.on('Page.screencastFrame', handler);
  await page.send('Page.startScreencast', {format:'jpeg', quality:85, maxWidth:1280, maxHeight:720, everyNthFrame:3});
  return async () => {
    await page.send('Page.stopScreencast');
    page.off('Page.screencastFrame', handler); await writes;
    if (writeError) throw writeError;
    await json(path.join(directory,'timestamps.json'), {capture:'CDP screencast, every third rendered frame', frames});
    if (frames.length < 2) return {frames:frames.length, encoded:false};
    const lines=['ffconcat version 1.0'];
    for (let i=0; i<frames.length; i++) {
      lines.push(`file '${frames[i].filename}'`);
      if(i+1<frames.length) lines.push(`duration ${Math.max(0.001,frames[i+1].timestamp-frames[i].timestamp).toFixed(6)}`);
    }
    await fs.writeFile(path.join(directory,'capture.ffconcat'),lines.join('\n')+'\n',{flag:'wx'});
    const movie=path.join(directory,'..','eight_directions.mp4');
    const result=await new Promise(resolve=>{
      const child=spawn('ffmpeg',['-hide_banner','-loglevel','error','-n','-f','concat','-safe','1','-i',
        path.join(directory,'capture.ffconcat'),'-fps_mode','vfr','-c:v','libx264','-pix_fmt','yuv420p',movie],{windowsHide:true,stdio:['ignore','ignore','pipe']});
      let error=''; child.stderr.on('data',data=>error+=data);
      child.on('error',err=>resolve({encoded:false,error:err.message}));
      child.on('exit',code=>resolve({encoded:code===0, error:code===0?null:error.slice(-2000)}));
    });
    const duration=frames.at(-1).timestamp-frames[0].timestamp;
    return {...result,frames:frames.length, durationSeconds:duration, meanCaptureFps:(frames.length-1)/duration,
      note:'Variable-frame-rate capture preserves CDP timestamps. Not a 60fps acceptance video or device performance benchmark.'};
  };
}

async function auditProtocol(browser, url, out, protocol) {
  const dir=path.join(out,'runtime',protocol); await fs.mkdir(dir,{recursive:true});
  const page=await newPage(browser);
  const report={protocol, url, checks:[], observations:[], directions:[], actions:[]};
  const check=(id,pass,detail)=>report.checks.push({id,pass:Boolean(pass),detail});
  try {
    await navigate(page,url);
    const inventory=await evaluate(page, `(() => ({
      canvas:Boolean(document.querySelector('canvas')), optionCount:document.querySelector('#action-select').options.length,
      actions:ACTION_DEFS, directions:DIRECTIONS, variants:FRAME_VARIANTS, fpsTarget:RENDER_FPS_TARGET,
      renderType:window.silverWolfPrototype.renderer.type, phaser:Phaser.VERSION,
      staticBodyPoses:RUNTIME.staticBodyPoses || {},
      standingBodyPoses:RUNTIME.standingBodyPoses || {},
      textures:DIRECTIONS.flatMap(d=>Array.from({length:frameCount('run',d)},(_,i)=>({key:'run_'+d+'_'+i, path:spritePath('run',d,i),loaded:${SCENE}.textures.exists('run_'+d+'_'+i)})))
        .concat(Object.values(WEAPONS).map(w=>({key:w.texture,path:w.path,loaded:${SCENE}.textures.exists(w.texture)})))
        .concat(SilverWolfBodyAnimation.staticAssets(RUNTIME).map(p=>({key:p.texture,path:p.path,loaded:${SCENE}.textures.exists(p.texture)})))
    }))()`);
    report.inventory=inventory;
    check('page_and_controls',inventory.canvas&&inventory.optionCount===Object.keys(inventory.actions).length,inventory.optionCount);
    check('all_runtime_textures_loaded',inventory.textures.every(t=>t.loaded),inventory.textures.length);
    await screenshot(page,dir,'initial');
    console.log(`${protocol}: canvas and ${inventory.textures.length} textures loaded; capturing directions`);
    const stop=await record(page,path.join(dir,'screencast'));
    try {
      for (const [direction,keys] of Object.entries(DIRECTIONS)) {
        // Reload to restore identical camera/player/target conditions for each direction.
        await navigate(page,url);
        for(const key of keys) await press(page,key,true);
        await delay(280);
        const running=await state(page);
        await screenshot(page,dir,`${direction}_run`);
        for(const key of keys) await press(page,key,false);
        await aim(page,direction); await aim(page,direction,'mousePressed'); await delay(180);
        const standingFire=await state(page);
        await screenshot(page,dir,`${direction}_shoot_stand`);
        for(const key of keys) await press(page,key,true);
        await aim(page,direction,'mousePressed'); await delay(260);
        const movingFire=await state(page);
        await screenshot(page,dir,`${direction}_shoot_run`);
        await aim(page,direction,'mouseReleased');
        for(const key of keys) await press(page,key,false);
        report.directions.push({direction,running,standingFire,movingFire});
        const [moveX,moveY]=VECTORS[direction];
        const alignment=(running.velocity.x*moveX+running.velocity.y*moveY)/(Math.hypot(running.velocity.x,running.velocity.y)*Math.hypot(moveX,moveY));
        check(`movement_${direction}`,alignment>0.99,{action:running.action,bodyDirection:running.direction,velocity:running.velocity});
        check(`standing_fire_${direction}`,standingFire.action==='shoot_stand_primary'&&standingFire.bullets>0,standingFire.action);
        check(`moving_fire_${direction}`,movingFire.action==='shoot_run_primary'&&movingFire.bullets>0,movingFire.action);
      }
    } finally { report.video=await stop(); }
    console.log(`${protocol}: directions captured; auditing ${Object.keys(inventory.actions).length} previews`);
    await navigate(page,url);
    for(const [id,def] of Object.entries(inventory.actions)) {
      await evaluate(page,`window.silverWolfActionDemo.runAction(${JSON.stringify(id)})`);
      await delay(80); const start=await state(page);
      await delay(240); const later=await state(page);
      const row={id,tier:def.tier,stance:def.stance,mode:def.mode,cycleMs:def.cycle,loop:def.loop,
        registered:true,resolves:start.action===id,bodySource:inventory.staticBodyPoses?.[id]?.[start.direction] ? 'independent single neutral base' : inventory.standingBodyPoses?.[start.direction] && ['idle','shoot','aim'].includes(inventory.actions[id].mode) ? 'restored standing base' : 'shared run keyframes / procedural pose',
        visualAccepted:false,start,later};
      if(['run','shoot_run'].includes(def.mode)) row.previewRunClockAdvances=later.runPhase>start.runPhase;
      report.actions.push(row);
    }
    check('all_registered_ids_resolve',report.actions.every(a=>a.resolves),report.actions.length);
    check('preview_run_clock_advances',report.actions.filter(a=>'previewRunClockAdvances' in a).every(a=>a.previewRunClockAdvances),
      report.actions.filter(a=>a.previewRunClockAdvances===false).map(a=>a.id));
    if(await evaluate(page, 'Boolean(window.silverWolfActionDemo.pause)')) {
      await evaluate(page, "window.silverWolfActionDemo.runAction('run_unarmed'); window.silverWolfActionDemo.setDirection('down_right')");
      await delay(100);
      await evaluate(page, 'window.silverWolfActionDemo.pause()');
      const paused=await state(page); await delay(180); const still=await state(page);
      check('preview_pause_freezes_body',paused.runPhase===still.runPhase&&paused.texture===still.texture,{before:paused.runPhase,after:still.runPhase});
      await evaluate(page, 'window.silverWolfActionDemo.step()'); await delay(100); const stepped=await state(page);
      check('preview_step_is_one_sixtieth_second',Math.abs(stepped.runPhase-still.runPhase-1000/60)<0.001,stepped.runPhase-still.runPhase);
      check('preview_direction_is_fixed',stepped.direction==='down_right',stepped.direction);
      await screenshot(page,dir,'lab_paused_down_right');
      await evaluate(page, 'window.silverWolfActionDemo.stop()');
      await delay(40); const live=await state(page);
      check('preview_stop_restores_stance',live.stance==='primary',live.stance);
      await evaluate(page, 'document.querySelector("#action-select").focus()');
      await press(page,' ',true); await press(page,'d',true); await delay(150); const focused=await state(page);
      await press(page,' ',false); await press(page,'d',false);
      check('lab_focus_blocks_game_input',focused.bullets===0&&Math.hypot(focused.velocity.x,focused.velocity.y)===0,{bullets:focused.bullets,velocity:focused.velocity});
      await evaluate(page, 'document.activeElement.blur()');
    }
    await navigate(page,url);
    await aim(page,'right'); await press(page,' ',true); await delay(200);
    const space=await state(page); await press(page,' ',false);
    await aim(page,'right','mousePressed'); await delay(200); const mouse=await state(page);
    await screenshot(page,dir,'mouse_aim_right'); await aim(page,'right','mouseReleased');
    check('space_mouse_body_aim_equivalence',space.direction===mouse.direction,{space:space.direction,mouse:mouse.direction});
    report.observations.push({scenario:'space_vs_mouse',space,mouse});
    await tap(page,'h'); await tap(page,'r');
    const interrupted=await state(page);
    check('hit_priority_above_reload',interrupted.lock==='hit_light',interrupted.lock);
    report.observations.push({scenario:'hit_then_reload',state:interrupted});
    await navigate(page,url); await tap(page,'k'); const deadBefore=await state(page);
    await tap(page,'2'); const deadAfter=await state(page);
    check('death_rejects_weapon_switch',deadBefore.weapon===deadAfter.weapon,{before:deadBefore.weapon,after:deadAfter.weapon});
    await tap(page,'l');const revival=await waitForState(page,s=>!s.dead&&s.hp===100&&s.lock===null);
    check('revive_restores_control',revival.matched,revival);
    await tap(page,'2');const pistolReady=await waitForState(page,s=>s.stance==='secondary'&&s.lock===null);
    await aim(page,'right','mousePressed');const firing=await waitForState(page,s=>s.stance==='secondary'&&s.bullets>0);
    const pistol=firing.current;await screenshot(page,dir,'pistol_shoot');await aim(page,'right','mouseReleased');
    check('pistol_fire',pistolReady.matched&&firing.matched,{pistolReady,firing});
    await tap(page,'3');const knifeReady=await waitForState(page,s=>s.stance==='melee'&&s.lock===null);await tap(page,'f');
    const slashing=await waitForState(page,s=>s.action==='melee_slash_1');const melee=slashing.current;await screenshot(page,dir,'knife_slash');
    check('melee_action_starts',knifeReady.matched&&slashing.matched,{knifeReady,slashing});
    report.observations.push({scenario:'weapons',pistol,melee});
    const errors=report.directions.flatMap(d=>[d.standingFire.muzzleError,d.movingFire.muzzleError]).filter(Number.isFinite);
    check('visual_muzzle_matches_socket_3px',errors.every(e=>e<=3),{maxPx:Math.max(...errors),note:'Measured against existing weapon muzzle metadata transformed with the actual rendered sprite; art landmark accuracy still needs review.'});
    check('no_runtime_errors',page.errors.length===0,page.errors);
    report.errors=page.errors;
    await json(path.join(dir,'report.json'),report);
    return report;
  } finally { await page.send('Page.close').catch(()=>{}); page.close(); }
}

function markdown(report) {
  const lines=['# 银狼运行基线','',`创建时间：${report.created}`,'',
    '此报告记录所选快照版本的表现。FAIL 是待修复问题，不表示测试已通过。视觉完成度仍需人工审查。', '',
    '## 来源与恢复','', '- 可玩快照：`snapshot/public/index.html`，包含所有本地依赖与素材。',
    '- 校验清单：`snapshot_manifest.json`。复制快照到新目录可恢复，不需要覆盖当前工作区。',
    '- 运行测试针对快照；随机靶子使用固定种子。测试通过真实键鼠输入及现有 Action Lab API 触发，未修改游戏逻辑。',
    '- 视频使用 CDP 时间戳生成可变帧率文件，不作为 60fps 动作或真实设备性能验收证据。','',
    `规格动作：${report.specActionIds.length}；运行登记：${Object.keys(report.protocols[0].inventory.actions).length}。`,
    `尚未登记：${report.missingSpecActions.join(', ')||'无'}。`,'',
    '## 自动检查','', '| 协议 | 检查 | 结果 | 证据 |','| --- | --- | --- | --- |'];
  for(const p of report.protocols) for(const c of p.checks)
    lines.push(`| ${p.protocol} | ${c.id} | ${c.pass?'PASS':'FAIL'} | ${JSON.stringify(c.detail).replaceAll('|','/').slice(0,500)} |`);
  lines.push('', '## 录像与截图','');
  for(const p of report.protocols) lines.push(`- [${p.protocol} 八方向录像](runtime/${p.protocol}/eight_directions.mp4)；[运行明细](runtime/${p.protocol}/report.json)。录像成功：${p.video.encoded}，采样平均 ${p.video.meanCaptureFps?.toFixed(1)}fps。`);
  lines.push('', '## 动作清单','', '这里只列出登记与预览寻址状态。共享身体素材、程序占位、未完成判定和视觉问题不能以登记通过代替验收。', '',
    '| 动作 | 优先批次 | 姿态 | 周期 ms | 预览寻址 | 身体来源 | 视觉验收 |',
    '| --- | --- | --- | ---: | --- | --- | --- |');
  for(const a of report.protocols[0].actions) lines.push(`| ${a.id} | ${a.tier} | ${a.stance} | ${a.cycleMs} | ${a.resolves?'通过':'失败'} | ${a.bodySource} | 待审查 |`);
  lines.push('', '## 后续处理','', '- 先修验收预览与真实时间线不一致，再处理输入、优先级和武器变换。',
    '- 详细九阶段计划见项目 docs/SILVERWOLF_POLISH_EXECUTION_PLAN.md。','');
  return lines.join('\n');
}
async function main() {
  const args=process.argv.slice(2);
  if(args.includes('--help')) { console.log('node tools/capture_silverwolf_baseline.cjs [--out NEW_DIRECTORY] [--verify]\nSet SILVERWOLF_BROWSER to override the local Chromium executable.'); return; }
  const outputIndex=args.indexOf('--out');
  if(outputIndex>=0&&!args[outputIndex+1]) throw new Error('--out requires a new directory');
  if(args.some((arg,i)=>!['--out','--verify'].includes(arg)&&!(outputIndex>=0&&i===outputIndex+1))) throw new Error('Unknown argument');
  const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
  const out=path.resolve(outputIndex>=0?args[outputIndex+1]:path.join(ROOT,'references/silverwolf/review',`polish_baseline_${stamp}`));
  await reserveOutput(out); console.log(`Baseline output: ${out}`);
  const manifest=await snapshot(out);
  const publicRoot=path.join(out,'snapshot/public');
  const server=await startServer(publicRoot);
  let browser;
  try {
    browser=await launchBrowser();
    const report={created:new Date().toISOString(),snapshotFiles:manifest.length,
      environment:{node:process.version,platform:process.platform,os:os.release(),cpu:os.cpus()[0]?.model,
        browser:browser.executable,headless:true,viewport:{width:1280,height:720}},protocols:[]};
    const spec=await fs.readFile(path.join(out,'snapshot/docs/SILVERWOLF_ACTION_SYSTEM_SPEC.md'),'utf8');
    report.specActionIds=[...new Set([...spec.matchAll(/^\| `([a-z0-9_]+)` \|/gm)].map(m=>m[1]))];
    // Character audits remain training-scoped; old frozen bundles still use index.html.
    const trainingEntry=await exists(path.join(publicRoot,'training.html'))?'training.html':'index.html';
    report.entry=trainingEntry;
    for(const [protocol,url] of [['file',pathToFileURL(path.join(publicRoot,trainingEntry)).href],['http',new URL(trainingEntry,server.url).href]])
      report.protocols.push(await auditProtocol(browser,url,out,protocol));
    report.missingSpecActions=report.specActionIds.filter(id=>!report.protocols[0].inventory.actions[id]);
    report.summary={checks:report.protocols.flatMap(p=>p.checks).length,
      failed:report.protocols.flatMap(p=>p.checks.filter(c=>!c.pass).map(c=>`${p.protocol}:${c.id}`))};
    await json(path.join(out,'baseline.json'),report);
    await fs.writeFile(path.join(out,'README.md'),markdown(report),{flag:'wx'});
    console.log(JSON.stringify({out,...report.summary,missingSpecActions:report.missingSpecActions},null,2));
    if(args.includes('--verify')&&report.summary.failed.length) process.exitCode=1;
  } catch(error) {
    await json(path.join(out,'capture_error.json'),{error:error.stack,date:new Date().toISOString()}); throw error;
  } finally {
    await server.close();
    if(browser) {
      const control=connect(browser.ws);
      try { await control.opened; await control.send('Browser.close'); } catch {} finally { control.close(); }
      await delay(200); if(browser.child.exitCode===null) browser.child.kill();
    }
  }
}
if(require.main===module) main().catch(error=>{ console.error(error); process.exitCode=1; });
module.exports={reserveOutput,connect,launchBrowser,newPage,navigate,evaluate,delay,startServer};

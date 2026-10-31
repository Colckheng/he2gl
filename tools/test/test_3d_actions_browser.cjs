/* Actual Phaser sheets, fixed registration, sockets and bounded on-demand loading. */
const fs = require('node:fs/promises'), path = require('node:path');
const {pathToFileURL} = require('node:url');
const h = require('../harness/capture_silverwolf_baseline.cjs');
const ROOT = path.resolve(__dirname, '../..');
const args = process.argv.slice(2), option = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback;

async function main() {
  const out = path.resolve(ROOT, option('--out', `references/silverwolf/review/actions_3d_${Date.now()}`));
  const actions = option('--actions', '').split(',').filter(Boolean);
  const protocols = option('--protocols', 'file,http').split(',');
  await h.reserveOutput(out);
  const server = await h.startServer(path.join(ROOT, 'public'));
  const report = {protocols: []}; let browser;
  try {
    browser = await h.launchBrowser();
    for (const protocol of protocols) {
      const page = await h.newPage(browser), result = {protocol, checks: [], rows: [], errors: page.errors};
      report.protocols.push(result);
      const check = (id, pass, evidence) => {
        result.checks.push({id, pass: Boolean(pass), evidence}); console.log(`${protocol} ${id}: ${pass ? 'PASS' : 'FAIL'}`);
      };
      try {
        const url = protocol === 'file' ? pathToFileURL(path.join(ROOT, 'public/training.html')).href
          : new URL('training.html', server.url).href;
        await h.navigate(page, `${url}?sample=chibi3d`);
        const initial = await h.evaluate(page, `(() => { const api = silverWolfActionDemo, s = api.getScene();
          s.previewPaused = true; s.replaying = true;
          return {lab: s.isLab, status: api.get3DAssets(), keys: Object.keys(s.textures.list),
            actions: Object.keys(SILVERWOLF_3D_ACTIONS.clips), directions: RUNTIME.directions}; })()`);
        check('initial_load_is_bounded_and_uses_3d_only', initial.lab && initial.status.loaded <= initial.status.limit
          && !initial.keys.some(k => /^run_|^chibi3d_/.test(k)), initial.status);
        const autoTiming = await h.evaluate(page, `(() => { const s = silverWolfActionDemo.getScene();
          s.autoPreview = true; s.autoPreviewAt = 0; s.autoPreviewIndex = ACTION_ORDER.indexOf('idle_unarmed');
          s.updateAutoPreview(100); const duration = SILVERWOLF_3D_ACTIONS.clips.idle_unarmed[s.previewDirection].cycleMs;
          const due = s.autoPreviewAt; s.updateAutoPreview(100 + duration - 1);
          const stillIdle = s.previewActionId === 'idle_unarmed'; s.autoPreview = false;
          return {duration, due, stillIdle}; })()`);
        check('auto_preview_plays_entire_authored_idle_cycle', autoTiming.stillIdle && autoTiming.due >= 100 + autoTiming.duration, autoTiming);
        for (const action of actions.length ? actions : initial.actions) {
          for (const direction of initial.directions) {
            const row = await h.evaluate(page, `(async () => {
              const api = silverWolfActionDemo, s = api.getScene();
              api.setDirection(${JSON.stringify(direction)}); api.runAction(${JSON.stringify(action)});
              s.replaying = true; s.previewPaused = true;
              await api.prepare3DAction(${JSON.stringify(action)}, ${JSON.stringify(direction)});
              const clip = SILVERWOLF_3D_ACTIONS.clips[${JSON.stringify(action)}][${JSON.stringify(direction)}];
              const samples = [];
              for (const elapsed of [0, clip.cycleMs * .5, clip.cycleMs, clip.cycleMs * 2]) {
                s.previewElapsed = elapsed; s.update(0, 0); s.player.body.updateFromGameObject();
                const expected = SilverWolf3DClips.frame(clip, elapsed), p = s.weaponPose;
                const source = clip.weaponFrames[expected];
                const muzzle = source && SilverWolf3DClips.point(clip, s.player, source.muzzle);
                samples.push({elapsed, texture: s.player.texture.key, frame: s.player.frame.name, expected,
                  scale: [s.player.scaleX, s.player.scaleY], origin: [s.player.originX, s.player.originY],
                  rotation: s.player.rotation, overlay: s.playerBlend.alpha, weaponOverlay: s.weaponSprite.visible,
                  collider: [s.player.body.width, s.player.body.height],
                  shadow: [s.playerShadow.x - s.player.x, s.playerShadow.y - s.player.y],
                  muzzleError: p && muzzle ? Math.hypot(p.muzzle.x - muzzle.x, p.muzzle.y - muzzle.y) : null,
                  socketExpected: Boolean(source) && s.isWeaponVisible(${JSON.stringify(action)}), socketPresent: Boolean(p)});
              }
              return {action: ${JSON.stringify(action)}, direction: ${JSON.stringify(direction)},
                texture: clip.texture, scale: clip.displayScale, origin: clip.origin, samples,
                cache: api.get3DAssets()}; })()`);
            result.rows.push(row);
          }
          console.log(`${protocol} sampled ${action} in eight directions`);
        }
        const samples = result.rows.flatMap(row => row.samples.map(s => ({...s, row})));
        check('all_selected_actions_and_directions_use_authored_frames', samples.every(s => s.texture === s.row.texture && s.frame === s.expected),
          {clips: result.rows.length, samples: samples.length});
        check('shared_scale_origin_no_distortion_or_old_overlay', samples.every(s => s.scale.every(v => v === s.row.scale)
          && s.origin[0] === s.row.origin.x && s.origin[1] === s.row.origin.y
          && s.rotation === 0 && s.overlay === 0 && !s.weaponOverlay && s.shadow.every(v => v === 0)));
        check('collider_dimensions_stay_35_2_by_41_6_world_pixels', samples.every(s => Math.abs(s.collider[0] - 35.2) < 1e-7
          && Math.abs(s.collider[1] - 41.6) < 1e-7));
        check('weapon_socket_follows_exported_render_frame', samples.every(s => s.socketExpected === s.socketPresent
          && (s.muzzleError === null || s.muzzleError < 1e-7)));
        check('cache_remains_bounded', result.rows.every(row => row.cache.loaded <= row.cache.limit), result.rows.at(-1)?.cache);

        if (!actions.length) {
          const events = await h.evaluate(page, `(async () => {
            const api = silverWolfActionDemo, s = api.getScene(); api.setDirection('down_right');
            api.runAction('charged_shot_primary'); s.replaying = true; s.previewPaused = true;
            await api.prepare3DAction('charged_shot_primary', 'down_right');
            s.previewStepMs = 1600; s.update(0,0);
            const fires = s.actionEvents.filter(e => e.type === 'fire' && e.actionId === 'charged_shot_primary');
            const clip = SILVERWOLF_3D_ACTIONS.clips.charged_shot_primary.down_right;
            const event = fires[0], frame = event && SilverWolf3DClips.frame(clip, event.phaseMs);
            const muzzle = event && SilverWolf3DClips.point(clip, s.player, clip.weaponFrames[frame].muzzle);
            return {count: fires.length, muzzleError: event ? Math.hypot(event.muzzle.x - muzzle.x,event.muzzle.y - muzzle.y) : null}; })()`);
          check('charged_shot_emits_once_from_event_frame_muzzle', events.count === 1 && events.muzzleError < 1e-7, events);
          const replay = await h.evaluate(page, `(async () => {
            const script = {version:1,seed:7427,motionMode:'travel',steps:[
              {actionId:'run_unarmed',direction:'right',frames:30},
              {actionId:'dash',direction:'down_right',frames:30},
              {actionId:'death',direction:'down_right',frames:90}]};
            const a = await silverWolfActionDemo.replay(script), b = await silverWolfActionDemo.replay(script);
            return {same:JSON.stringify(a) === JSON.stringify(b), frames:a.frames.length}; })()`);
          check('replay_waits_for_assets_and_remains_repeatable', replay.same && replay.frames === 150, replay);
        }
        await h.evaluate(page, `(async () => { const api = silverWolfActionDemo; api.setDirection('down_right');
          api.runAction(${JSON.stringify(actions.includes('run_unarmed') || !actions.length ? 'run_unarmed' : actions[0] || 'idle_unarmed')});
          const s = api.getScene(); s.replaying = true; s.previewPaused = true;
          await api.prepare3DAction(s.previewActionId, 'down_right'); s.previewElapsed = 120; s.update(0,0); })()`);
        await h.delay(100);
        const shot = await page.send('Page.captureScreenshot', {format: 'png'});
        await fs.writeFile(path.join(out, `${protocol}_3d_game.png`), Buffer.from(shot.data, 'base64'));
        check('no_browser_errors', page.errors.length === 0, page.errors);
      } catch (error) { check('unexpected_error', false, error.stack); }
      finally { page.close(); }
    }
  } finally {
    await server.close();
    if (browser) {
      const connection = h.connect(browser.ws);
      try { await connection.opened; await connection.send('Browser.close'); } catch {} finally { connection.close(); }
      await h.delay(100); if (browser.child.exitCode === null) browser.child.kill();
    }
    report.failed = report.protocols.flatMap(p => p.checks.filter(c => !c.pass).map(c => `${p.protocol}:${c.id}`));
    await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({out, failed: report.failed})); if (report.failed.length) process.exitCode = 1;
  }
}
main().catch(error => {console.error(error); process.exitCode = 1;});

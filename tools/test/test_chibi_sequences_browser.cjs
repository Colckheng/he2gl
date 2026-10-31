/* Real Phaser rendering and collision checks for the right-down 3D-rendered sample. */
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const h = require('../harness/capture_silverwolf_baseline.cjs');
const ROOT = path.resolve(__dirname, '../..');

async function main() {
  const index = process.argv.indexOf('--out');
  const out = path.resolve(ROOT, index >= 0 ? process.argv[index + 1] : `references/silverwolf/review/chibi_sequences_${Date.now()}`);
  await h.reserveOutput(out);
  const server = await h.startServer(path.join(ROOT, 'public'));
  const report = {protocols: []};
  let browser;
  try {
    browser = await h.launchBrowser();
    for (const [protocol, url] of [
      ['file', `${pathToFileURL(path.join(ROOT, 'public/training.html')).href}?sample=chibi3d`],
      ['http', new URL('training.html?sample=chibi3d', server.url).href],
    ]) {
      const page = await h.newPage(browser);
      const result = {protocol, checks: [], errors: page.errors};
      report.protocols.push(result);
      const check = (id, pass, evidence) => {
        result.checks.push({id, pass: Boolean(pass), evidence});
        console.log(`${protocol} ${id}: ${pass ? 'PASS' : 'FAIL'}`);
      };
      try {
        await h.navigate(page, url);
        check('query_opens_existing_lab_with_visible_buttons', await h.evaluate(page, `(() => {
          const api = silverWolfActionDemo, s = api.getScene();
          return s.isLab && s.activeActionId === 'idle_unarmed' && s.lastDirection === 'down_right'
            && !document.querySelector('#action-console').hidden
            && [...document.querySelectorAll('[data-chibi-action]')].every(b => b.getBoundingClientRect().height > 0);
        })()`));
        const data = await h.evaluate(page, `(() => {
          const api = silverWolfActionDemo, s = api.getScene(), rows = [], loops = [], swaps = [];
          s.replaying = true; s.previewPaused = true;
          const snap = () => ({texture: s.player.texture.key, scale: [s.player.scaleX, s.player.scaleY],
            rotation: s.player.rotation, origin: [s.player.originX, s.player.originY], overlay: s.playerBlend.alpha,
            position: [s.player.x, s.player.y], collider: [s.player.body.x, s.player.body.y, s.player.body.width, s.player.body.height],
            shadow: [s.playerShadow.x - s.player.x, s.playerShadow.y - s.player.y]});
          for (const action of ['idle_unarmed','run_unarmed']) {
            api.setDirection('down_right'); api.runAction(action); s.previewPaused = true;
            const clip = SilverWolfBodyAnimation.sequence(RUNTIME, action, 'down_right');
            const duration = clip.cycleMs / clip.count;
            for (let frame = 0; frame < clip.count; frame++) {
              s.idlePhase = s.runPhase = (frame + .5) * duration; s.update(0, 0);
              s.player.body.updateFromGameObject(); rows.push({action, frame, expected: clip.texturePrefix + '_' + frame, ...snap()});
            }
            api.runAction(action); s.previewPaused = true;
            for (let step = 1; step <= clip.count * 2; step++) {
              s.previewStepMs = duration; s.update(0, 0);
              loops.push({action, step, frame: s.player.texture.key, expected: clip.texturePrefix + '_' + (step % clip.count)});
            }
          }
          s.player.setScale(RUNTIME.playerScale).setRotation(0);
          s.setCharacterTexture('chibi3d_idle_down_right_0'); s.player.body.updateFromGameObject();
          s.player.body.setVelocity(123, -45);
          const baseline = snap();
          // Preserve an already advanced physics position while changing only art registration.
          s.player.body.position.x += 3.5; s.player.body.position.y -= 2.5;
          const inflight = snap();
          for (const direction of RUNTIME.directions) {
            const standing = RUNTIME.standingBodyPoses[direction];
            for (const texture of [standing.texture, 'run_' + direction + '_0', 'chibi3d_run_down_right_12', 'chibi3d_idle_down_right_0']) {
              s.setCharacterTexture(texture); swaps.push({texture, ...snap()});
            }
          }
          const velocity = [s.player.body.velocity.x, s.player.body.velocity.y];
          const loaded = SilverWolfBodyAnimation.sequenceAssets(RUNTIME).every(f => s.textures.exists(f.texture));
          api.setMotionMode('travel'); api.runAction('run_unarmed'); s.previewPaused = true;
          s.previewStepMs = 480; s.update(0, 0); const travel = api.getMotion();
          api.setMotionMode('in_place');
          document.querySelector('[data-chibi-action="run_unarmed"]').click(); s.previewPaused = true; s.runPhase = 110;
          s.update(0, 0); s.replaying = false;
          return {rows, loops, swaps, baseline, inflight, velocity, loaded, travel, buttonAction: s.activeActionId,
            explanatoryText: document.querySelector('#action-console').textContent};
        })()`);
        check('all_56_frames_loaded_and_used', data.loaded && data.rows.length === 56 && data.rows.every(r => r.texture === r.expected), data.rows);
        check('two_complete_loops_use_authored_timing', data.loops.every(r => r.frame === r.expected), data.loops);
        check('fixed_scale_origin_rotation_and_no_crossfade', data.rows.every(r => r.scale.every(v => v === .32)
          && r.rotation === 0 && r.overlay === 0 && r.origin[0] === .5 && r.origin[1] === 690 / 768
          && r.shadow.every(v => v === 0)));
        check('idle_run_preserve_world_position_and_collider', data.rows.every(r => JSON.stringify(r.position) === JSON.stringify(data.rows[0].position)
          && r.collider.every((v,i) => Math.abs(v - data.rows[0].collider[i]) < 1e-7)));
        check('new_old_registration_preserves_inflight_physics', data.swaps.every(r => r.collider.every((v,i) => Math.abs(v - data.inflight.collider[i]) < 1e-7)
          && JSON.stringify(r.position) === JSON.stringify(data.inflight.position)) && data.velocity[0] === 123 && data.velocity[1] === -45);
        check('sample_button_selects_right_down_run', data.buttonAction === 'run_unarmed');
        check('run_travel_matches_315_px_per_second', Math.abs(data.travel.distance - 315 * .480) < 1e-7, data.travel);
        check('limited_coverage_explained', data.explanatoryText.includes('仅更新右下方向'));
        await h.delay(120);
        const shot = await page.send('Page.captureScreenshot', {format: 'png'});
        await fs.writeFile(path.join(out, `${protocol}_run_game.png`), Buffer.from(shot.data, 'base64'));
        await h.evaluate(page, `document.querySelector('[data-chibi-action="idle_unarmed"]').click(); silverWolfActionDemo.getScene().previewPaused = true;`);
        await h.delay(100);
        const idleShot = await page.send('Page.captureScreenshot', {format: 'png'});
        await fs.writeFile(path.join(out, `${protocol}_idle_game.png`), Buffer.from(idleShot.data, 'base64'));
        check('no_browser_errors', page.errors.length === 0, page.errors);
      } catch (error) {
        check('unexpected_error', false, error.stack);
      } finally { page.close(); }
    }
  } finally {
    await server.close();
    if (browser) {
      const c = h.connect(browser.ws);
      try { await c.opened; await c.send('Browser.close'); } catch {} finally { c.close(); }
      await h.delay(100);
      if (browser.child.exitCode === null) browser.child.kill();
    }
    report.failed = report.protocols.flatMap(p => p.checks.filter(c => !c.pass).map(c => `${p.protocol}:${c.id}`));
    await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({out, checks: report.protocols.reduce((n,p) => n + p.checks.length, 0), failed: report.failed}));
    if (report.failed.length) process.exitCode = 1;
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

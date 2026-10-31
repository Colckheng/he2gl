/* Realtime GLB comparison gates: real CDP pointer/keyboard checks plus evidence screenshots.
 * The formal game and its atlases are not touched by this harness. */
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const h = require('../harness/capture_silverwolf_baseline.cjs');
const q = require('../harness/check_relay_scene.cjs');

const ROOT = path.resolve(__dirname, '../..');
const API = 'window.realtimeReview';
const angDiff = (a, b) => ((a - b + 540) % 360) - 180;

async function main() {
  const out = path.resolve(process.argv[2] || 'references/silverwolf/review/realtime_comparison_20261031');
  await h.reserveOutput(out);
  const report = {
    scope: 'Realtime GLB prototype gates A-E; real CDP input, automated alignment and occlusion checks',
    protocols: [],
  };
  const server = await h.startServer(ROOT);
  let browser;
  try {
    browser = await h.launchBrowser();
    const httpUrl = server.url.replace('index.html', 'public/realtime-review.html');
    const page = await h.newPage(browser);
    const part = { protocol: 'http', url: httpUrl, checks: [], fixtures: [], errors: page.errors };
    report.protocols.push(part);
    const check = (id, pass, evidence) => {
      part.checks.push({ id, pass: !!pass, evidence });
      if (!pass) throw Error(id);
    };
    const shot = async name => {
      const result = await page.send('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(out, `${name}.png`), Buffer.from(result.data, 'base64'));
    };
    const state = () => h.evaluate(page, `${API}.state()`);
    const pointer = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });

    try {
      await page.send('Page.navigate', { url: httpUrl });
      await q.wait(page, `${API}&&${API}.ready===true`, 40000);
      await pointer(640, 400);
      await h.delay(500);

      // ---- Gate A: load + animation inventory ----
      const info = await h.evaluate(page, `${API}.info()`);
      check('page_boots_without_browser_errors', page.errors.length === 0, page.errors);
      check('single_baked_animation_matches_export_report',
        info.animations.length === 1 && Math.abs(info.animations[0].duration - 9.3333) < 0.01,
        { animations: info.animations, reportSource: info.clipSource });
      check('nine_named_subclips_sliced_from_timeline',
        info.clips.length === 9 &&
        info.clips.map(c => c.name).join(',') === 'idle,run_0,run_1,run_2,run_3,run_4,run_5,run_6,run_7' &&
        info.clips.every(c => Math.abs(c.duration - 1) < 0.01),
        info.clips);
      check('skeleton_and_weapon_anchors_preserved',
        info.joints === 488 && info.muzzleNode === true && info.barrelNode === true,
        { joints: info.joints, muzzle: info.muzzleNode, barrel: info.barrelNode });
      check('character_bbox_is_plausible', info.bbox.height > 0.3 && info.bbox.height < 3.5, info.bbox);
      await shot('01_gate_a_loaded');

      // ---- Gate B: material audit ----
      check('all_38_materials_converted_to_toon', info.materials.length === 38 &&
        info.materials.every(m => m.type === 'MeshToonMaterial'), info.materials.map(m => m.type));
      const body = info.materials.filter(m => m.hasMap);
      check('body_materials_keep_base_color_textures', body.length >= 33,
        { textured: body.length, texturedImages: [...new Set(body.map(m => m.mapImage))] });
      check('five_source_texture_images_only', info.images.length === 5,
        info.images.map(i => `${i.name} ${i.width}x${i.height}`));
      check('hidden_dagger_not_drawn', info.materials.some(m => m.name === '匕首' && m.colorWrite === false));
      const idleShot = await state();
      check('idle_clip_active_on_boot', idleShot.clip === 'idle', idleShot.clip);
      await shot('02_gate_b_material_idle');

      // ---- Gate C: continuous yaw + relative gait mapping ----
      const yaws = [];
      for (let i = 0; i < 24; i++) {
        const angle = i * 15 * Math.PI / 180;
        await pointer(640 + Math.cos(angle) * 200, 400 + Math.sin(angle) * 200);
        await h.delay(60);
        yaws.push((await state()).bodyYawDeg);
      }
      check('aim_yaw_is_continuous_not_eight_sector_quantized',
        new Set(yaws.map(v => v.toFixed(1))).size >= 20, yaws);

      await pointer(640, 160); await h.delay(120);
      const up = (await state()).bodyYawDeg;
      check('pointer_up_aims_north', Math.abs(angDiff(up, 180)) < 20, up);
      await pointer(1040, 400); await h.delay(120);
      const right = (await state()).bodyYawDeg;
      check('pointer_right_aims_east', Math.abs(angDiff(right, 90)) < 20, right);
      await pointer(640, 640); await h.delay(120);
      const down = (await state()).bodyYawDeg;
      check('pointer_down_aims_south', Math.abs(angDiff(down, 0)) < 20, down);
      await pointer(240, 400); await h.delay(120);
      const left = (await state()).bodyYawDeg;
      check('pointer_left_aims_west', Math.abs(angDiff(left, 270)) < 20, left);

      await pointer(640, 160); await h.delay(150);
      part.fixtures.push({ kind: 'aim-north-then-walk' });
      const before = await state();
      await q.key(page, 'w', true);
      await h.delay(600);
      const walking = await state();
      await q.key(page, 'w', false);
      check('forward_while_facing_north_plays_run_0',
        walking.clip === 'run_0' && walking.position.z < before.position.z - 0.05, { before, walking });
      check('aim_target_does_not_snap_while_walking', Math.abs(angDiff(walking.bodyYawDeg, 180)) < 20, walking.bodyYawDeg);

      await q.key(page, 'd', true);
      await h.delay(500);
      const strafing = await state();
      await q.key(page, 'd', false);
      check('east_walk_while_facing_north_plays_left_strafe_run_6',
        strafing.clip === 'run_6' && strafing.position.x > walking.position.x, strafing);
      await shot('03_gate_c_strafe_run');
      await h.delay(350);
      const idled = await state();
      check('idle_returns_after_keys_released', idled.clip === 'idle', idled.clip);

      // ---- Gate D: muzzle anchor + occlusion ----
      const muzzleSamples = [];
      for (let i = 0; i < 12; i++) { muzzleSamples.push((await state()).muzzle); await h.delay(100); }
      const spread = ['x', 'y', 'z'].reduce((max, axis) => {
        const values = muzzleSamples.map(m => m[axis]);
        return Math.max(max, Math.max(...values) - Math.min(...values));
      }, 0);
      check('muzzle_marker_follows_animation', spread > 1e-4, { spread, sample: muzzleSamples[0] });

      const height = info.bbox.height;
      part.fixtures.push({ kind: 'occluder-line-up', x: height * 0.95, z: height * -0.36 });
      await h.evaluate(page, `${API}.warp(${height * 0.95}, ${height * -0.36})`);
      await h.delay(400);
      const probe = await h.evaluate(page, `${API}.occlusionProbe()`);
      check('cover_blocks_camera_to_character_ray',
        probe.blocked === true && probe.occluderDistance < probe.characterDistance, probe);
      await shot('04_gate_d_occluder');

      // ---- Gate E: 2D vs 3D side by side ----
      await pointer(1040, 400);
      await h.delay(150);
      await h.evaluate(page, `${API}.warp(0, 0)`);
      await h.delay(300);
      await h.evaluate(page, `${API}.setCompare(true)`);
      await q.wait(page, `${API}.compareMetrics().spriteLoaded===true`, 15000);
      await h.delay(600);
      const metrics = await h.evaluate(page, `${API}.compareMetrics()`);
      check('side_by_side_uses_matching_direction_atlas', metrics.direction === 'right', metrics.direction);
      check('side_by_side_heights_align_within_2px',
        metrics.modelHeightPx > 50 &&
        Math.abs(metrics.modelHeightPx - metrics.spriteDisplayHeightPx) < 2,
        metrics);
      await shot('05_gate_e_side_by_side');
      await h.evaluate(page, `${API}.setCompare(false)`);
      await h.delay(300);

      check('no_browser_errors', page.errors.length === 0, page.errors);
    } catch (error) {
      part.failure = error.stack;
    } finally {
      await page.send('Page.navigate', { url: 'about:blank' }).catch(() => {});
      page.close();
    }

    // ---- Protocol boundary: file:// must explain the HTTP requirement ----
    const filePage = await h.newPage(browser);
    const filePart = {
      protocol: 'file', url: pathToFileURL(path.join(ROOT, 'public/realtime-review.html')).href,
      checks: [], fixtures: [], errors: filePage.errors,
      expectedFailure: 'ES module / GLB cannot load from file://',
    };
    report.protocols.push(filePart);
    try {
      await filePage.send('Page.navigate', { url: filePart.url });
      await q.wait(filePage, `(()=>{const n=document.getElementById('realtime-notice');` +
        `return n&&!n.hidden&&document.getElementById('notice-title').textContent.includes('HTTP')})()`, 10000);
      filePart.checks.push({ id: 'file_protocol_shows_http_requirement', pass: true });
    } catch (error) {
      filePart.checks.push({ id: 'file_protocol_shows_http_requirement', pass: false, evidence: String(error) });
      filePart.failure = error.stack;
    } finally {
      await filePage.send('Page.navigate', { url: 'about:blank' }).catch(() => {});
      filePage.close();
    }
  } finally {
    if (browser) browser.child.kill();
    await server.close();
    report.failed = report.protocols.flatMap(p => [
      ...p.checks.filter(c => !c.pass).map(c => `${p.protocol}:${c.id}`),
      ...(p.failure ? [`${p.protocol}:failure:${p.failure.split('\n')[0]}`] : []),
    ]);
    await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify({
    output: out,
    checks: report.protocols.reduce((n, p) => n + p.checks.length, 0),
    failed: report.failed,
  }));
  if (report.failed.length) process.exitCode = 1;
}

main().catch(error => { console.error(error); process.exitCode = 1; });

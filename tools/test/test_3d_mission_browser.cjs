/* Actual mission input smoke; explicitly labelled death/collision fixtures. */
const fs = require('node:fs/promises'), path = require('node:path');
const {pathToFileURL} = require('node:url');
const h = require('../harness/capture_silverwolf_baseline.cjs'), q = require('../harness/check_relay_scene.cjs');
const ROOT = path.resolve(__dirname, '../..'), S = q.S;
async function main() {
  const out = path.resolve(ROOT, process.argv[2] || `references/silverwolf/review/mission_3d_${Date.now()}`);
  await h.reserveOutput(out);
  const server = await h.startServer(path.join(ROOT, 'public')), report = {protocols: []}; let browser;
  try {
    browser = await h.launchBrowser();
    for (const [protocol, url] of [['file', pathToFileURL(path.join(ROOT, 'public/index.html')).href], ['http', server.url]]) {
      const page = await h.newPage(browser), part = {protocol, checks: [], errors: page.errors}; report.protocols.push(part);
      const check = (id, pass, evidence) => { part.checks.push({id, pass: Boolean(pass), evidence});
        console.log(`${protocol} ${id}: ${pass ? 'PASS' : 'FAIL'}`); if (!pass) throw new Error(id); };
      const shot = async name => { const r = await page.send('Page.captureScreenshot', {format: 'png'});
        await fs.writeFile(path.join(out, `${protocol}_${name}.png`), Buffer.from(r.data, 'base64')); };
      const state = () => h.evaluate(page, `(() => { const s=${S}, p=s.player; p.body.updateFromGameObject();
        return {phase:s.mission.phase, hp:s.hp, dead:s.isDead, time:s.simulationTime, missionTime:s.mission.elapsed,
          action:s.activeActionId, texture:p.texture.key, frame:p.frame.name, x:p.x,y:p.y,
          footError:Math.abs(p.body.y+p.body.height/2-p.y), colliderCenterX:p.body.x+p.body.width/2-p.x,
          shadowError:Math.hypot(s.playerShadow.x-p.x,s.playerShadow.y-p.y),
          scale:[p.scaleX,p.scaleY], origin:[p.originX,p.originY], rotation:p.rotation, blend:s.playerBlend.alpha,
          bullets:s.bullets.length, cache:s.ensure3DCache().status()}; })()`);
      try {
        await page.send('Page.navigate', {url}); await q.wait(page, `Boolean(window.neonRelay?.getScene()?.ready)`);
        await q.click(page, 'relay-primary'); await q.wait(page, `${S}.mission.phase==='approach'`);
        await q.wait(page, `${S}.player.texture.key.startsWith('sw3d_idle_armed_primary_')`);
        const initial = await state();
        check('formal_game_uses_3d_model_and_fixed_foot_collider', initial.footError < 1e-7 && initial.shadowError < 1e-7
          && initial.texture.startsWith('sw3d_') && initial.blend === 0, initial);
        await q.key(page, 'd', true);
        await q.wait(page, `${S}.player.x>${initial.x + 80}&&${S}.player.texture.key.startsWith(globalThis.SILVERWOLF_RELATIVE_GAITS?'swrel_run_':'sw3d_run_armed_primary_')`);
        const moved = await state(); await q.key(page, 'd', false);
        check('real_keyboard_movement_preserves_scale_and_foot', moved.x > initial.x + 80 && moved.footError < 1e-7
          && JSON.stringify(moved.scale) === JSON.stringify(initial.scale), moved);
        await q.key(page, ' ', true);
        await q.wait(page, `${S}.bullets.length>0&&${S}.player.texture.key.startsWith('sw3d_shoot_stand_primary_')`);
        const fire = await state(); await shot('shoot'); await q.key(page, ' ', false);
        check('real_space_fires_from_rendered_weapon', fire.bullets > 0 && fire.texture.startsWith('sw3d_shoot_stand_primary_'), fire);
        await q.key(page, 'd', true); await q.tap(page, 'Shift');
        await q.wait(page, `${S}.player.texture.key.startsWith('sw3d_dash_')`);
        const dash = await state(); await q.key(page, 'd', false);
        check('real_shift_uses_3d_dash_without_resizing', dash.texture.startsWith('sw3d_dash_') && dash.footError < 1e-7
          && JSON.stringify(dash.scale) === JSON.stringify(initial.scale), dash);
        await h.delay(400); await shot('mission');
        // Fixture positions the actor below a real supply crate; movement is actual keyboard input.
        await h.evaluate(page, `(() => { const s=${S}; s.player.body.reset(540,1180); s.footBefore={x:540,y:1180}; })()`);
        await q.key(page, 'w', true); await h.delay(550); await q.key(page, 'w', false);
        const stopped = await state();
        check('new_ground_origin_collides_at_feet', stopped.y >= 1120 && stopped.y < 1180 && stopped.footError < 1e-7, stopped);
        // Direct damage fixture exercises the real outcome and restart lifecycle, not combat balance.
        await h.evaluate(page, `${S}.dispatch({type:'damage',amount:100})`);
        await q.wait(page, `${S}.mission.phase==='lost'&&${S}.player.texture.key.startsWith('sw3d_death_')`);
        const lost = await state();
        await q.wait(page, `${S}.outcomeAnimationElapsed>=SILVERWOLF_3D_ACTIONS.clips.death[${S}.lastDirection].cycleMs`);
        const settled = await state(); await h.delay(100); const held = await state();
        const lastFrame = await h.evaluate(page, `SILVERWOLF_3D_ACTIONS.clips.death[${S}.lastDirection].count-1`);
        check('death_plays_once_and_holds_while_combat_is_frozen', Number(settled.frame) === lastFrame && Number(held.frame) === lastFrame
          && held.time === lost.time && held.missionTime === lost.missionTime && held.hp === 0, {lost,settled,held});
        await shot('death_result');
        await q.click(page, 'relay-primary'); await q.wait(page, `${S}.ready&&${S}.mission.phase==='briefing'`);
        await q.click(page, 'relay-primary'); await q.wait(page, `${S}.player.texture.key.startsWith('sw3d_idle_armed_primary_')`);
        const restarted = await state();
        check('restart_restores_living_model_and_registration', restarted.hp === 100 && !restarted.dead && restarted.bullets === 0
          && restarted.footError < 1e-7 && restarted.texture.startsWith('sw3d_idle_armed_primary_'), restarted);
        await shot('restart');
        check('no_browser_errors', page.errors.length === 0, page.errors);
      } catch (error) { part.error = error.stack; await shot('failure').catch(() => {}); }
      finally { page.close(); }
    }
  } finally {
    await server.close();
    if (browser) { const c = h.connect(browser.ws); try { await c.opened; await c.send('Browser.close'); } catch {} finally { c.close(); }
      await h.delay(100); if (browser.child.exitCode === null) browser.child.kill(); }
    report.failed = report.protocols.flatMap(p => p.error ? [`${p.protocol}: ${p.error}`] : p.checks.filter(c => !c.pass).map(c => `${p.protocol}:${c.id}`));
    await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report,null,2)); console.log(JSON.stringify({out, failed:report.failed}));
    if (report.failed.length) process.exitCode = 1;
  }
}
main().catch(error => {console.error(error);process.exitCode=1;});

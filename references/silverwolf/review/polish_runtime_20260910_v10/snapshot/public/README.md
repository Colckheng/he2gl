# Silver Wolf Action System Demo

This is a directly openable Phaser action-system demo for the current Silver Wolf sprite set.

## Entry

- `index.html`
- Direct file opening is supported: `file:///D:/github/he2gl/public/index.html`

## Controls

- Move: WASD or arrow keys
- Aim: mouse position
- Shoot: hold left mouse button or Space
- Switch weapon: 1 rifle, 2 pistol, 3 knife, Q cycle
- Holster: X
- Reload: R
- Dash: Shift
- Melee: F or hold left mouse button while knife is selected
- Hack / interact: E / G
- Hit reactions: H / J
- Charged shot / skill: C / V / B
- Ultimate: N start, M loop, Z end
- Death / revive: K / L
- Action lab: choose any registered action in the lower-left selector, then press PLAY or AUTO
- Action lab controls: choose direction and speed, PAUSE/RESUME, STEP by 1/60 second, and LIVE to return to gameplay
- Preview movement: 原地预览 (default) / 实际位移; 回起点 restarts the current lab action at its origin, preserves pause, clears transient bullets/FX, and stops AUTO. Target HP and hit counts are not reset.
- Action lab sandbox: freezes the live world, including unfinished actions, bullets, targets, and effects; preview attacks only affect sandbox targets
- REPLAY: evaluate the built-in seeded action script in fixed 1/60-second steps, then pause at the final sample; EXPORT JSON downloads the script and sampled states (not a video or raw keyboard recording)
- Toggle weapon rig debug overlay: F2

## Current Scope

- 8-direction movement readout with continuous weapon aim
- 60-step action timeline with reused keyframes and a 120 FPS render target; the down-right unarmed run sample disables overlay blending to remove doubled contours
- 47 registered P0-P3 action states: body poses mostly reuse run keyframes and procedural effects; registration is not full animation or gameplay acceptance
- Action Lab contains all 47 registered states for individual visual review or automatic cycling
- Independent weapon rig prototype for rifle, pistol, and knife
- Direction-calibrated grip, support-hand, and muzzle sockets
- Weapon rig manifest at `assets/data/weapon_rig_manifest_v1.json` and action manifest at `assets/data/silverwolf_action_manifest_v1.json`
- Procedural hand-cover, recoil, muzzle flashes, bullets, dash trails, skill, reload, switch, hit, and knife slash FX
- Moving while shooting
- Camera follow
- Procedural arena, targets, terminal, and pickup placeholder props
- DOM HUD for HP, action, stance, direction, weapon, virtual 60-frame index, FPS, and hit count

## Current Production Direction

- Silver Wolf is now the primary character track and the project quality baseline.
- March 7th is paused until Silver Wolf's movement, weapon rig, and combat feel are polished.
- The old ChatGPT/CDP image2 browser workflow is kept as history, but new art passes should use direct generation, then local normalization, GIF/contact-sheet preview, and review before runtime integration.
- Detailed status and workflow notes are in `../docs/PROJECT_STATUS_AND_ASSET_WORKFLOW.md`.

## Asset Notes

- Character frames are copied from `references/silverwolf/generated/action_normalized_v2/run`.
- Old integrated shooting frames remain archived, but the current runtime does not use them.
- Universal weapon sprites are copied from `references/weapons/generated/universal_set_v1_processed`.
- The current weapon rig uses the right-facing weapon sprites with runtime rotation. The next art pass should generate 5 weapon directions and small hand-cover layers.
- Runtime QA: `tools/cdp_game_smoke.cjs` verifies file loading, rig reach, depth, and same-direction moving-fire continuity. `tools/cdp_action_system_smoke.cjs` verifies all 47 registered actions and saves a runtime screenshot.
- Current review archive: `references/silverwolf/review/action_system_runtime_v1`.
- Placeholder arena and targets are procedural and should be replaced by image2-generated world, enemy, and FX assets in later passes.
- When opened through `file://`, the prototype uses Phaser's Canvas renderer and a manual image loader to avoid browser local-file CORS restrictions.

## Polish execution (2026-09-10)

- Detailed plan: `../docs/SILVERWOLF_POLISH_EXECUTION_PLAN.md`
- First batch report: `../docs/SILVERWOLF_FIRST_BATCH_REPORT.md`
- Second batch report: `../docs/SILVERWOLF_SECOND_BATCH_REPORT.md`
- Third batch report: `../docs/SILVERWOLF_THIRD_BATCH_REPORT.md`
- Fourth batch report: `../docs/SILVERWOLF_FOURTH_BATCH_REPORT.md`
- Fifth batch report: `../docs/SILVERWOLF_FIFTH_BATCH_REPORT.md`
- Sixth batch report: `../docs/SILVERWOLF_SIXTH_BATCH_REPORT.md`
- Seventh batch report: `../docs/SILVERWOLF_SEVENTH_BATCH_REPORT.md`
- Edit runtime values in `assets/data/silverwolf_runtime_v1.json`, then run `node tools/build_runtime_config.cjs` from the project root. Its JavaScript export and two compatibility manifests are generated files.
- Check generated data with `node tools/build_runtime_config.cjs --check`.
- Run current regression capture with `node tools/capture_silverwolf_baseline.cjs --verify`. It launches an isolated local Chromium, captures both file and HTTP versions, and saves a new playable snapshot and reports without overwriting earlier captures.
- The updated asset-audit tool refuses existing outputs and accepts runtime evidence only explicitly, with matching snapshot hashes. See `python tools/build_silverwolf_audit_package.py --help`.
- The first batch fixes preview run clocks, keyboard/mouse aim consistency, action priority, switching while dead, and rendered weapon socket coordinates. New artwork and final visual acceptance are still pending.
- Preview now runs in a separate scene with an independent seeded random source. LIVE resumes the original world, while movement/fire also leaves the sandbox. Action hotkeys are disabled inside the sandbox; use LIVE before playing.
- The business clock advances only while its scene runs. Targets, hit pulses, bullets, and afterimages share that clock; AUTO respects playback speed.
- Run `node --test tools/test_runtime_rules.cjs tools/test_replay_rules.cjs` and `node tools/test_action_lab_browser.cjs --out NEW_DIRECTORY` from the project root. The latter tests file and HTTP using an isolated local Chromium and refuses existing report directories.
- Replay API: `window.silverWolfActionDemo.replay({version:1,seed:7427,motionMode:"travel",steps:[{actionId:"shoot_run_primary",direction:"down_right",frames:60}]})`. Limit: 100 steps / 3600 samples. Omitted `motionMode` always means `in_place`, independent of panel preferences. `getLastReplay()` returns a copy of the most recent trace; EXPORT exports that trace, not the current preview. Same-build fixed action scripts are supported; arbitrary gameplay input recording and full-game old/new side-by-side review remain pending.
- Locked actions and previews now share `action-timeline.js`: due events finish before a new action enters; earlier interruptions cancel future events. Death finishes its lock without reviving the player; only dead players may start live revival (preview remains available for review).
- Melee uses configured active windows and one hit per target per swing. Holding attack while equipped with the knife follows the same full action cycle as F. Rejected F inputs do not change the combo index.
- Inspect the latest 256 lifecycle/effect events with `window.silverWolfActionDemo.getEvents()`. Replay JSON includes this event tail, the total count, and an explicit truncation flag. These are simulation events, not a video.
- Event regression: `node --test tools/test_action_timeline.cjs` and `node tools/test_action_events_browser.cjs --out NEW_DIRECTORY`. Use unique output paths.
- Melee windows are initial timing parameters, not final artwork acceptance. Magazine logic, continuous collision sweeps, complete skill/interaction effects, raw-input recording, and final performance/animation review remain pending.

## Down-right unarmed run sample

- Open `motion-review.html`, or choose **RUN 对照** in Action Lab, to compare legacy 55%, alternative 20%, and current 0% overlay strengths at identical phases. The body sampler is shared with gameplay. Pause, scrub, 1/60-second step, and optional original body sway are supported under both file and HTTP.
- `bodyAnimationProfiles.run_unarmed.down_right` is the only scoped change. Original art, six-frame weights, 480 ms cycle, other directions and armed actions are unchanged. Clearing this profile restores legacy blending.
- This removes overlay ghosting, not missing contact poses or silhouette jumps. The y=720 guide is an image-coordinate reference, not proof of planted feet. Down-right unarmed idle now has one independent neutral pose; other idle directions still reuse run frame 0.
- Standing-pose candidates v1-v4 are archived outside runtime with prompts and alpha reports. The v4 image was prepared under explicit user authorization: only far low-alpha noise removal and whole-canvas uniform downsampling. Its 768×768 copy is the new static idle base, not an accepted full idle animation.
- Run `node --test tools/test_body_animation.cjs` and `node tools/test_motion_review_browser.cjs --out NEW_DIRECTORY --video`. Video export requires ffmpeg/ffprobe and encodes 288 deterministic body-comparison renders at 60 Hz (4.8 seconds). It is not real-time gameplay/performance evidence or 60 unique artwork frames.
- The Python audit now applies the `run_unarmed` direction profile. `tools/inspect_sprite_alpha.py` reads source metadata without changing artwork.

## Independent neutral idle base

- Select `idle_unarmed` and `down_right` in Action Lab, or holster with X, move down-right and stop. This is deliberately a single planted pose with no procedural rocking; breathing and transition keyframes remain pending.
- `staticBodyPoses.idle_unarmed.down_right` declares the PNG, SHA-256 and origin. The full image is not cropped or translated. Origin x=465/768 compensates the estimated sole midpoint; the collider offset changes from 329 to 410 by exactly the same 81 source pixels, so gameplay geometry stays in place.
- Running, other directions, armed idle, death, dash and switch actions restore the original origin and collider offset. No weapon asset or run PNG changed.
- The bottom of `motion-review.html` compares old idle, the unregistered neutral pose and the registered neutral base at the real 0.32× display scale, with a common collision box.
- Source preparation is reproducible with `python tools/prepare_idle_sprite.py SOURCE_RGBA --out NEW_DIRECTORY`. It refuses RGB/fake transparency, contour fitting, upscaling and existing output directories. `python tools/test_prepare_idle_sprite.py` tests its limits. Source images, preparation parameters and hashes are retained in `references/silverwolf/review/idle_prepared_20260908_v1`.

## Lab displacement model

- `lab-motion.js` is a nominal straight-line world-coordinate model, only for the isolated lab. Its Arcade world stays paused; the simulation clock directly advances the player and synchronizes attachments. This is not an obstacle collision simulation or full live-input/physics replay.
- Run and moving-shoot actions use the configured 315 px/s. Dash uses 860 px/s for 250 ms (215 px); melee dash uses 420 ms (361.2 px). Diagonal vectors are normalized. Other action modes are not assigned invented displacement.
- Slow playback scales simulation time and distance. STEP advances exactly 1/60 simulated second, regardless of playback speed. Completed non-looping travel holds its final body phase and stops generating dash afterimages; remaining effects can finish fading.
- Mode switching inside the lab returns to the origin and restarts the action; selecting a mode in LIVE only changes the next preview preference. Normal action/direction switches keep the current location.
- Trail and origin marker are projected onto the existing shadow plane (+48 world y), not detected foot contacts. The last 240 trace points are drawn; total path distance is not truncated. Displacement is relative to the origin. Bounds use the nominal original collider and player scale; the model stops at the first world edge without sliding or wrapping.
- The lab camera centers directly and does not apply live camera easing or integer scroll rounding, so pausing/stepping has no later camera drift. Live camera behavior is unchanged.
- Coarse-step melee events sample the player's location at their event phase along the current movement segment, then restore the final position. This does not add continuous collision detection between every melee sample.
- API: `setMotionMode("in_place" | "travel")`, `resetPosition()`, `getMotion()`. Replay exports the mode, `lab-linear-v1`, displacement and distance. The REPLAY button uses the currently selected mode.
- Checks: `node --test tools/test_lab_motion.cjs`, `node tools/test_lab_motion_browser.cjs --out NEW_DIRECTORY`; file and HTTP both supported.

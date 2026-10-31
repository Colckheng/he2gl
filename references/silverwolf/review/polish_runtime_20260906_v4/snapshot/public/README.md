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
- Toggle weapon rig debug overlay: F2

## Current Scope

- 8-direction movement readout with continuous weapon aim
- 60-step action timeline with cross-faded keyframe reuse and a 120 FPS render target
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

## Polish execution (2026-09-05)

- Detailed plan: `../docs/SILVERWOLF_POLISH_EXECUTION_PLAN.md`
- First batch report: `../docs/SILVERWOLF_FIRST_BATCH_REPORT.md`
- Edit runtime values in `assets/data/silverwolf_runtime_v1.json`, then run `node tools/build_runtime_config.cjs` from the project root. Its JavaScript export and two compatibility manifests are generated files.
- Check generated data with `node tools/build_runtime_config.cjs --check`.
- Run current regression capture with `node tools/capture_silverwolf_baseline.cjs --verify`. It launches an isolated local Chromium, captures both file and HTTP versions, and saves a new playable snapshot and reports without overwriting earlier captures.
- The updated asset-audit tool refuses existing outputs and accepts runtime evidence only explicitly, with matching snapshot hashes. See `python tools/build_silverwolf_audit_package.py --help`.
- The first batch fixes preview run clocks, keyboard/mouse aim consistency, action priority, switching while dead, and rendered weapon socket coordinates. New artwork and final visual acceptance are still pending.
- Preview attacks can currently affect training targets. Full preview isolation, deterministic replay, and the remaining action event contracts are next.

# Silver Wolf Action System Delivery

> Historical delivery report (2026-07-31). As of 2026-09-26, the mission and training entries are separate and native 3D-rendered HD clips are active. See [current status](PROJECT_STATUS_AND_ASSET_WORKFLOW.md), [roadmap](PROJECT_ROADMAP.md), and [current controls](../public/README.md). The old crossfade, independent weapon sprites, and timeline claims below describe the previous implementation.

Last updated: 2026-07-31

## Delivered Demo

Entry point:

```text
public/index.html
```

The entry supports direct `file://` opening. It does not depend on a development server or remote CDN.

## Runtime Contract

- Render target: 120 FPS.
- Animation acceptance timeline: 60 steps for every looped state.
- Body source: normalized 8-direction Silver Wolf keyframes, re-timed with weighted reuse, crossfade, stable origin, body polish, and continuous runtime weapon aim.
- Weapon source: independent primary rifle, secondary pistol, and melee knife sprites.
- Hand cover: runtime glove and forearm overlay above or below the weapon according to direction depth.
- Weapon aim: continuous vector while the body remains readable in 8 directions. This removes muzzle jumps caused by discrete aim boundaries during moving fire.
- Direct-open support: manual image loading is used when `location.protocol === "file:"`.

## Action Coverage

The action manifest is at `public/assets/data/silverwolf_action_manifest_v1.json`.

All 47 registered action states are callable through the Action Lab in the lower-left corner of the demo and through `window.silverWolfActionDemo.runAction(actionId)` for runtime QA.

| Tier | Delivered states |
| --- | --- |
| P0 | idle/run unarmed, primary idle/run, primary stand/run shooting, switch to primary |
| P1 | secondary idle/run/shoot, primary reload, weapon switches, melee idle/run/ready/slash, dash, light hit |
| P2 | secondary reload, charged shot, aim hold, melee follow-up/dash slash, heavy hit, knockback, short skill, hack, interact, pickup, holster |
| P3 | stop skid, turn, stun, downed, death, revive, long skill, ultimate start/loop/end, taunt, victory, chest, terminal |

## Controls

- Move: WASD or arrow keys.
- Aim: mouse.
- Fire: hold left mouse button or Space.
- Weapons: 1 primary, 2 secondary, 3 melee, Q cycle, X holster.
- Core actions: R reload, Shift dash, F melee, E hack, G interact.
- Review actions: H light hit, J heavy hit, C charged shot, V/B skills, N/M/Z ultimate sequence, T taunt, Y victory, K death, L revive.
- F2: weapon rig debug overlay.

## Verification Evidence

Completed checks:

```text
node --check public/game.js
node tools/test/cdp_game_smoke.cjs
node tools/test/cdp_action_system_smoke.cjs
```

Runtime results:

- Direct `file://` page creates a canvas and loads the character, all three weapons, and the enhanced six-frame down-right run source.
- Primary, secondary, and melee rig sockets pass reach, aim-direction, and front/back depth checks.
- Same-direction moving-fire continuity passes after replacing discrete weapon aim with a continuous aim vector.
- Action Lab contains 47 options for 47 registered action ids.
- Each registered action resolves to its requested runtime state.

Artifacts:

```text
references/silverwolf/review/action_system_runtime_v1/action_system_ultimate_loop.png
references/silverwolf/generated/action_v2_down_right_image2_option2/demo/game_down_moving_shoot_runtime_fx.png
```

## Art Quality Boundary

This delivery completes the playable action-system demo and its 60-step runtime contract. It does not claim that every action now has 60 separately hand-drawn raster frames. The accepted implementation deliberately follows the project rule: keyframe reuse, runtime interpolation, crossfade, layered weapons, and procedural secondary motion are valid for the 60 FPS result.

The current Silver Wolf body keyframes remain the art baseline. A later art-only pass may replace any specific body or hand-cover keyframes without changing action ids, the manifest, weapon rig points, controls, or state-machine behavior.

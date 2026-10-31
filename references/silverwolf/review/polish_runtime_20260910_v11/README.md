# 银狼运行基线

创建时间：2026-09-10T02:43:40.014Z

此报告记录所选快照版本的表现。FAIL 是待修复问题，不表示测试已通过。视觉完成度仍需人工审查。

## 来源与恢复

- 可玩快照：`snapshot/public/index.html`，包含所有本地依赖与素材。
- 校验清单：`snapshot_manifest.json`。复制快照到新目录可恢复，不需要覆盖当前工作区。
- 运行测试针对快照；随机靶子使用固定种子。测试通过真实键鼠输入及现有 Action Lab API 触发，未修改游戏逻辑。
- 视频使用 CDP 时间戳生成可变帧率文件，不作为 60fps 动作或真实设备性能验收证据。

规格动作：50；运行登记：47。
尚未登记：melee_recover, dash_armed_primary, dash_armed_secondary。

## 自动检查

| 协议 | 检查 | 结果 | 证据 |
| --- | --- | --- | --- |
| file | page_and_controls | PASS | 47 |
| file | all_runtime_textures_loaded | PASS | 38 |
| file | movement_right | PASS | {"action":"run_armed_primary","bodyDirection":"right","velocity":{"x":315,"y":0}} |
| file | standing_fire_right | PASS | "shoot_stand_primary" |
| file | moving_fire_right | PASS | "shoot_run_primary" |
| file | movement_up_right | PASS | {"action":"run_armed_primary","bodyDirection":"up_right","velocity":{"x":222.73863607376245,"y":-222.73863607376245}} |
| file | standing_fire_up_right | PASS | "shoot_stand_primary" |
| file | moving_fire_up_right | PASS | "shoot_run_primary" |
| file | movement_up | PASS | {"action":"run_armed_primary","bodyDirection":"up","velocity":{"x":0,"y":-315}} |
| file | standing_fire_up | PASS | "shoot_stand_primary" |
| file | moving_fire_up | PASS | "shoot_run_primary" |
| file | movement_up_left | PASS | {"action":"run_armed_primary","bodyDirection":"up_left","velocity":{"x":-222.73863607376245,"y":-222.73863607376245}} |
| file | standing_fire_up_left | PASS | "shoot_stand_primary" |
| file | moving_fire_up_left | PASS | "shoot_run_primary" |
| file | movement_left | PASS | {"action":"run_armed_primary","bodyDirection":"left","velocity":{"x":-315,"y":0}} |
| file | standing_fire_left | PASS | "shoot_stand_primary" |
| file | moving_fire_left | PASS | "shoot_run_primary" |
| file | movement_down_left | PASS | {"action":"run_armed_primary","bodyDirection":"down_left","velocity":{"x":-222.73863607376245,"y":222.73863607376245}} |
| file | standing_fire_down_left | PASS | "shoot_stand_primary" |
| file | moving_fire_down_left | PASS | "shoot_run_primary" |
| file | movement_down | PASS | {"action":"run_armed_primary","bodyDirection":"down","velocity":{"x":0,"y":315}} |
| file | standing_fire_down | PASS | "shoot_stand_primary" |
| file | moving_fire_down | PASS | "shoot_run_primary" |
| file | movement_down_right | PASS | {"action":"run_armed_primary","bodyDirection":"down_right","velocity":{"x":222.73863607376245,"y":222.73863607376245}} |
| file | standing_fire_down_right | PASS | "shoot_stand_primary" |
| file | moving_fire_down_right | PASS | "shoot_run_primary" |
| file | all_registered_ids_resolve | PASS | 47 |
| file | preview_run_clock_advances | PASS | [] |
| file | preview_pause_freezes_body | PASS | {"before":119.00999999999985,"after":119.00999999999985} |
| file | preview_step_is_one_sixtieth_second | PASS | 16.666666666666657 |
| file | preview_direction_is_fixed | PASS | "down_right" |
| file | preview_stop_restores_stance | PASS | "primary" |
| file | lab_focus_blocks_game_input | PASS | {"bullets":0,"velocity":{"x":0,"y":0}} |
| file | space_mouse_body_aim_equivalence | PASS | {"space":"right","mouse":"right"} |
| file | hit_priority_above_reload | PASS | "hit_light" |
| file | death_rejects_weapon_switch | PASS | {"before":"compact_rifle","after":"compact_rifle"} |
| file | revive_restores_control | PASS | {"matched":true,"waitedMs":820,"initial":{"action":"revive","movement":"idle","stance":"unarmed","direction":"down","simulationTime":308.1533333333335,"lockElapsed":45.47999999999996,"runPhase":0,"actionPhase":52.98666666666665,"texture":"run_down_0","blend":0,"x":1300,"y":900,"hp":0,"dead":true,"hits":0,"bullets":0,"lock":"revive","weapon":"compact_rifle","weaponAngle":1.5707963267948966,"weaponDepth":12,"playerDepth":10,"handDepth":13,"velocity":{"x":0,"y":0},"muzzle":null,"visualMuzzle":null, |
| file | pistol_fire | PASS | {"pistolReady":{"matched":true,"waitedMs":266,"initial":{"action":"switch_to_secondary","movement":"idle","stance":"secondary","direction":"down","simulationTime":1070.650000000001,"lockElapsed":38.65666666666675,"runPhase":0,"actionPhase":46.153333333333364,"texture":"run_down_0","blend":0,"x":1300,"y":900,"hp":100,"dead":false,"hits":0,"bullets":0,"lock":"switch_to_secondary","weapon":"tactical_pistol","weaponAngle":2.00702194257196,"weaponDepth":12,"playerDepth":10,"handDepth":13,"velocity":{ |
| file | melee_action_starts | PASS | {"knifeReady":{"matched":true,"waitedMs":212,"initial":{"action":"switch_to_melee","movement":"idle","stance":"melee","direction":"right","simulationTime":1544.4700000000018,"lockElapsed":49.690000000000055,"runPhase":0,"actionPhase":59.68999999999999,"texture":"run_right_0","blend":0,"x":1300,"y":900,"hp":100,"dead":false,"hits":0,"bullets":1,"lock":"switch_to_melee","weapon":"combat_knife","weaponAngle":0.7569213559773704,"weaponDepth":12,"playerDepth":10,"handDepth":13,"velocity":{"x":0,"y":0 |
| file | visual_muzzle_matches_socket_3px | PASS | {"maxPx":0,"note":"Measured against existing weapon muzzle metadata transformed with the actual rendered sprite; art landmark accuracy still needs review."} |
| file | no_runtime_errors | PASS | [] |
| http | page_and_controls | PASS | 47 |
| http | all_runtime_textures_loaded | PASS | 38 |
| http | movement_right | PASS | {"action":"run_armed_primary","bodyDirection":"right","velocity":{"x":315,"y":0}} |
| http | standing_fire_right | PASS | "shoot_stand_primary" |
| http | moving_fire_right | PASS | "shoot_run_primary" |
| http | movement_up_right | PASS | {"action":"run_armed_primary","bodyDirection":"up_right","velocity":{"x":222.73863607376245,"y":-222.73863607376245}} |
| http | standing_fire_up_right | PASS | "shoot_stand_primary" |
| http | moving_fire_up_right | PASS | "shoot_run_primary" |
| http | movement_up | PASS | {"action":"run_armed_primary","bodyDirection":"up","velocity":{"x":0,"y":-315}} |
| http | standing_fire_up | PASS | "shoot_stand_primary" |
| http | moving_fire_up | PASS | "shoot_run_primary" |
| http | movement_up_left | PASS | {"action":"run_armed_primary","bodyDirection":"up_left","velocity":{"x":-222.73863607376245,"y":-222.73863607376245}} |
| http | standing_fire_up_left | PASS | "shoot_stand_primary" |
| http | moving_fire_up_left | PASS | "shoot_run_primary" |
| http | movement_left | PASS | {"action":"run_armed_primary","bodyDirection":"left","velocity":{"x":-315,"y":0}} |
| http | standing_fire_left | PASS | "shoot_stand_primary" |
| http | moving_fire_left | PASS | "shoot_run_primary" |
| http | movement_down_left | PASS | {"action":"run_armed_primary","bodyDirection":"down_left","velocity":{"x":-222.73863607376245,"y":222.73863607376245}} |
| http | standing_fire_down_left | PASS | "shoot_stand_primary" |
| http | moving_fire_down_left | PASS | "shoot_run_primary" |
| http | movement_down | PASS | {"action":"run_armed_primary","bodyDirection":"down","velocity":{"x":0,"y":315}} |
| http | standing_fire_down | PASS | "shoot_stand_primary" |
| http | moving_fire_down | PASS | "shoot_run_primary" |
| http | movement_down_right | PASS | {"action":"run_armed_primary","bodyDirection":"down_right","velocity":{"x":222.73863607376245,"y":222.73863607376245}} |
| http | standing_fire_down_right | PASS | "shoot_stand_primary" |
| http | moving_fire_down_right | PASS | "shoot_run_primary" |
| http | all_registered_ids_resolve | PASS | 47 |
| http | preview_run_clock_advances | PASS | [] |
| http | preview_pause_freezes_body | PASS | {"before":109,"after":109} |
| http | preview_step_is_one_sixtieth_second | PASS | 16.66666666666667 |
| http | preview_direction_is_fixed | PASS | "down_right" |
| http | preview_stop_restores_stance | PASS | "primary" |
| http | lab_focus_blocks_game_input | PASS | {"bullets":0,"velocity":{"x":0,"y":0}} |
| http | space_mouse_body_aim_equivalence | PASS | {"space":"right","mouse":"right"} |
| http | hit_priority_above_reload | PASS | "hit_light" |
| http | death_rejects_weapon_switch | PASS | {"before":"compact_rifle","after":"compact_rifle"} |
| http | revive_restores_control | PASS | {"matched":true,"waitedMs":746,"initial":{"action":"revive","movement":"idle","stance":"unarmed","direction":"down","simulationTime":393.8433333333335,"lockElapsed":29.99000000000001,"runPhase":0,"actionPhase":34.99000000000001,"texture":"run_down_0","blend":0,"x":1300,"y":900,"hp":0,"dead":true,"hits":0,"bullets":0,"lock":"revive","weapon":"compact_rifle","weaponAngle":1.5707963267948966,"weaponDepth":12,"playerDepth":10,"handDepth":13,"velocity":{"x":0,"y":0},"muzzle":null,"visualMuzzle":null, |
| http | pistol_fire | PASS | {"pistolReady":{"matched":true,"waitedMs":251,"initial":{"action":"switch_to_secondary","movement":"idle","stance":"secondary","direction":"down","simulationTime":1176.4299999999994,"lockElapsed":43.66000000000008,"runPhase":0,"actionPhase":48,"texture":"run_down_0","blend":0,"x":1300,"y":900,"hp":100,"dead":false,"hits":0,"bullets":0,"lock":"switch_to_secondary","weapon":"tactical_pistol","weaponAngle":2.057607294122672,"weaponDepth":12,"playerDepth":10,"handDepth":13,"velocity":{"x":0,"y":0}," |
| http | melee_action_starts | PASS | {"knifeReady":{"matched":true,"waitedMs":247,"initial":{"action":"switch_to_melee","movement":"idle","stance":"melee","direction":"right","simulationTime":1667.7700000000004,"lockElapsed":56.299999999999955,"runPhase":0,"actionPhase":62.63000000000002,"texture":"run_right_0","blend":0,"x":1300,"y":900,"hp":100,"dead":false,"hits":0,"bullets":1,"lock":"switch_to_melee","weapon":"combat_knife","weaponAngle":0.8400547029408152,"weaponDepth":12,"playerDepth":10,"handDepth":13,"velocity":{"x":0,"y":0 |
| http | visual_muzzle_matches_socket_3px | PASS | {"maxPx":2.2737367544323206e-13,"note":"Measured against existing weapon muzzle metadata transformed with the actual rendered sprite; art landmark accuracy still needs review."} |
| http | no_runtime_errors | PASS | [] |

## 录像与截图

- [file 八方向录像](runtime/file/eight_directions.mp4)；[运行明细](runtime/file/report.json)。录像成功：true，采样平均 21.9fps。
- [http 八方向录像](runtime/http/eight_directions.mp4)；[运行明细](runtime/http/report.json)。录像成功：true，采样平均 21.7fps。

## 动作清单

这里只列出登记与预览寻址状态。共享身体素材、程序占位、未完成判定和视觉问题不能以登记通过代替验收。

| 动作 | 优先批次 | 姿态 | 周期 ms | 预览寻址 | 身体来源 | 视觉验收 |
| --- | --- | --- | ---: | --- | --- | --- |
| idle_unarmed | P0 | unarmed | 1200 | 通过 | shared run keyframes / procedural pose | 待审查 |
| run_unarmed | P0 | unarmed | 480 | 通过 | shared run keyframes / procedural pose | 待审查 |
| idle_armed_primary | P0 | primary | 1200 | 通过 | shared run keyframes / procedural pose | 待审查 |
| run_armed_primary | P0 | primary | 480 | 通过 | shared run keyframes / procedural pose | 待审查 |
| shoot_stand_primary | P0 | primary | 360 | 通过 | shared run keyframes / procedural pose | 待审查 |
| shoot_run_primary | P0 | primary | 480 | 通过 | shared run keyframes / procedural pose | 待审查 |
| switch_to_primary | P0 | primary | 280 | 通过 | shared run keyframes / procedural pose | 待审查 |
| idle_armed_secondary | P1 | secondary | 1200 | 通过 | shared run keyframes / procedural pose | 待审查 |
| run_armed_secondary | P1 | secondary | 480 | 通过 | shared run keyframes / procedural pose | 待审查 |
| shoot_stand_secondary | P1 | secondary | 360 | 通过 | shared run keyframes / procedural pose | 待审查 |
| shoot_run_secondary | P1 | secondary | 480 | 通过 | shared run keyframes / procedural pose | 待审查 |
| reload_primary | P1 | primary | 760 | 通过 | shared run keyframes / procedural pose | 待审查 |
| switch_to_secondary | P1 | secondary | 240 | 通过 | shared run keyframes / procedural pose | 待审查 |
| switch_to_melee | P1 | melee | 240 | 通过 | shared run keyframes / procedural pose | 待审查 |
| idle_armed_melee | P1 | melee | 1200 | 通过 | shared run keyframes / procedural pose | 待审查 |
| run_armed_melee | P1 | melee | 480 | 通过 | shared run keyframes / procedural pose | 待审查 |
| melee_ready | P1 | melee | 1200 | 通过 | shared run keyframes / procedural pose | 待审查 |
| melee_slash_1 | P1 | melee | 310 | 通过 | shared run keyframes / procedural pose | 待审查 |
| dash | P1 | any | 250 | 通过 | shared run keyframes / procedural pose | 待审查 |
| hit_light | P1 | any | 210 | 通过 | shared run keyframes / procedural pose | 待审查 |
| reload_secondary | P2 | secondary | 600 | 通过 | shared run keyframes / procedural pose | 待审查 |
| charged_shot_primary | P2 | primary | 800 | 通过 | shared run keyframes / procedural pose | 待审查 |
| aim_hold_primary | P2 | primary | 1200 | 通过 | shared run keyframes / procedural pose | 待审查 |
| aim_hold_secondary | P2 | secondary | 1200 | 通过 | shared run keyframes / procedural pose | 待审查 |
| melee_slash_2 | P2 | melee | 350 | 通过 | shared run keyframes / procedural pose | 待审查 |
| melee_dash_slash | P2 | melee | 420 | 通过 | shared run keyframes / procedural pose | 待审查 |
| hit_heavy | P2 | any | 390 | 通过 | shared run keyframes / procedural pose | 待审查 |
| knockback | P2 | any | 440 | 通过 | shared run keyframes / procedural pose | 待审查 |
| skill_cast_short | P2 | any | 640 | 通过 | shared run keyframes / procedural pose | 待审查 |
| hack_interact | P2 | any | 840 | 通过 | shared run keyframes / procedural pose | 待审查 |
| interact | P2 | any | 440 | 通过 | shared run keyframes / procedural pose | 待审查 |
| pickup | P2 | any | 460 | 通过 | shared run keyframes / procedural pose | 待审查 |
| holster_weapon | P2 | unarmed | 280 | 通过 | shared run keyframes / procedural pose | 待审查 |
| stop_skid | P3 | any | 240 | 通过 | shared run keyframes / procedural pose | 待审查 |
| turn_in_place | P3 | any | 180 | 通过 | shared run keyframes / procedural pose | 待审查 |
| stun_loop | P3 | any | 600 | 通过 | shared run keyframes / procedural pose | 待审查 |
| downed | P3 | any | 680 | 通过 | shared run keyframes / procedural pose | 待审查 |
| death | P3 | unarmed | 900 | 通过 | shared run keyframes / procedural pose | 待审查 |
| revive | P3 | unarmed | 720 | 通过 | shared run keyframes / procedural pose | 待审查 |
| skill_cast_long | P3 | any | 980 | 通过 | shared run keyframes / procedural pose | 待审查 |
| ultimate_start | P3 | any | 860 | 通过 | shared run keyframes / procedural pose | 待审查 |
| ultimate_loop | P3 | any | 900 | 通过 | shared run keyframes / procedural pose | 待审查 |
| ultimate_end | P3 | any | 600 | 通过 | shared run keyframes / procedural pose | 待审查 |
| taunt | P3 | any | 820 | 通过 | shared run keyframes / procedural pose | 待审查 |
| victory | P3 | any | 900 | 通过 | shared run keyframes / procedural pose | 待审查 |
| open_chest | P3 | any | 820 | 通过 | shared run keyframes / procedural pose | 待审查 |
| use_terminal | P3 | any | 900 | 通过 | shared run keyframes / procedural pose | 待审查 |

## 后续处理

- 先修验收预览与真实时间线不一致，再处理输入、优先级和武器变换。
- 详细九阶段计划见项目 docs/SILVERWOLF_POLISH_EXECUTION_PLAN.md。

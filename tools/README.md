# tools 索引

脚本不搬家、不改名；本索引按用途归类，命名前缀即分类线索。
运行环境：Windows + Git Bash；Node ≥ 20（`npm test`），Python 3（Blender 脚本需在 Blender 内运行）。

## 入口与服务

| 文件 | 用途 |
| --- | --- |
| `serve_realtime.cjs` | 本地 HTTP 服务（仓库根），实时 3D 对比页与正式页的手工入口 |
| `build_runtime_config.cjs` | 由资源清单生成 `public/assets/data` 运行时配置 |

## 单测（node:test，秒级，无需浏览器）— `npm test`

test_action_timeline · test_aim_input · test_body_animation · test_character_3d ·
test_combat_feedback · test_drone_training · test_input_sequence_rules · test_lab_motion ·
test_relative_clips · test_relay_rules · test_replay_rules · test_runtime_rules · test_training_session

## 浏览器门禁（CDP，需本机 Chrome 或 Edge）

`capture_silverwolf_baseline.cjs`（Chrome 启动、静态服务器、CDP 封装）、
`check_relay_scene.cjs`（键鼠与等待辅助）为公共夹具；其余为独立门禁脚本：

test_3d_actions_browser · test_3d_mission_browser · test_action_events_browser ·
test_action_lab_browser · test_aim_input_browser · test_body_registration_browser ·
test_challenge_start_input_browser · test_chibi_sequences_browser · test_drone_training_browser ·
test_feedback_runtime_browser · test_idle_pose_review_browser · test_lab_motion_browser ·
test_locomotion_runtime_browser · test_motion_review_browser · test_player_experience_browser ·
test_realtime_comparison_browser · test_relative_runtime_browser · test_relay_gameplay ·
test_shot_runtime_browser · test_training_challenge_browser · test_training_environment_browser ·
test_training_session_browser · test_trimmed_3d_browser · cdp_action_system_smoke · cdp_game_smoke

## Python 测试

test_audit_package · test_idle_pose_review · test_pack_3d_hd · test_pack_3d_library ·
test_prepare_idle_sprite · test_restore_character_assets · test_right_run_alpha_review ·
test_right_stance_mask · test_right_transition_review · test_run_bridge_masks ·
test_run_bridge_review · validate_relative_gait_library

## 构建 / 导出 / 打包

build_3d_manifest · build_action_coverage · build_relative_gait_library · build_relative_gait_sample ·
build_training_environment · export_character_realtime · pack_3d_hd · pack_3d_library ·
pack_relative_gait_library · pack_relative_gait_sample · process_march7th_master_directions_v4 ·
process_march7th_run_sheet · process_silverwolf_action_v2_down_right · process_universal_weapon_sheet ·
split_core_directions · split_walk_sheet · normalize_silverwolf_action_frames · prepare_idle_sprite ·
install_body_registration · install_character_restoration · restore_character_assets ·
create_silverwolf_weapons · extract_drone_combat · make_run_circle_demo

## 审查页与证据包

build_character_aim_review · build_character_aim_study · build_character_posture_review ·
build_character_reference_sheet · build_gemini_review_package · build_idle_pose_review ·
build_registration_comparison · build_registration_review · build_relative_gait_review ·
build_relative_movement_review · build_right_run_alpha_review · build_right_run_rebuild_review ·
build_right_stance_review · build_right_stance_transition · build_right_transition_review ·
build_run_bridge_review · build_run_correction_review · build_silverwolf_audit_package ·
review_character_posture · review_chibi_animation · review_full_3d · review_locomotion ·
review_pose_regions · verify_body_registration_package · verify_player_feedback_package ·
verify_right_stance_package · verify_right_transition_package · check_3d_display ·
check_3d_text_density · check_character_aim_study · check_relative_gait_review

## 审计 / 探针 / 选框

audit_character_render_source · audit_character_restoration · audit_character_runtime_clarity ·
probe_3d_clarity · probe_character_polish · probe_locomotion · probe_relative_gait ·
inspect_character_grip · inspect_masked_pose · inspect_sprite_alpha · select_silverwolf_3d_action ·
propose_character_masks

## Blender / 骨架与动作库

silverwolf_3d_library（动作库主入口）· silverwolf_3d_gestures · silverwolf_3d_props ·
silverwolf_blender_import · silverwolf_blender_animate · silverwolf_blender_preview ·
silverwolf_chibi_comparison · silverwolf_comparison_board · silverwolf_proportion_probe ·
relative_gait_contract

## 数据（JSON / 规则）

character_mask_pilot · character_masks_20260913_v1…v4 · character_registration_landmarks_20260913 ·
right_costume_masks_20260913_v1 · right_run_bridge_landmarks_20260914_v1 ·
right_run_bridge_masks_20260914_probe1/v1 · right_run_landmarks_20260913_v1 ·
right_run_masks_20260914_probe1/v1 · right_run_selected_20260914_v1 ·
right_stance_masks_20260913_probe1/2/3/v1 · right_stance_review_registration_20260913 ·
right_transition_masks_20260913_v1 · input_sequence_rules.cjs · input_sequences.cjs

## 外部工具（桌面控制 / ChatGPT 采集）

art_desktop_control.py · spine_desktop_control.py · send_chatgpt_text ·
send_chatgpt_image2_prompt · capture_chatgpt_outputs · download_chatgpt_generated_images ·
snapshot_chatgpt_state · capture_relative_movement

## 目录

`idle_pose_review/`（样板输出）、`__pycache__/`（忽略）

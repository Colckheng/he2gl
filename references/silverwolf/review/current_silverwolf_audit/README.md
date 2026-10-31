# Silver Wolf Current Audit

结论：当前银狼已经可玩，但还不是“完美角色基准”。下一步优先修武器挂载美术可信度，而不是立刻重做全部人物动作。

## 优先查看

- `review_board.html`
- `gifs/silverwolf_run_all_directions.gif`
- `contact_sheets/silverwolf_action_normalized_8dir_contact_v1.png`
- `runtime_screenshots/game_down_right_v2_shoot.png`
- `runtime_screenshots/game_weapon_rig_debug_overlay.png`

## 当前优点

- 角色身份稳定，银狼读图清楚。
- 8 向奔跑方向整体成立。
- `down_right` 6 帧版本比早期 4 帧更适合运行预览。
- 移动射击已经跑通，脚步没有完全冻结。
- 主武器、手枪、近战刀三类武器都已接入。
- HUD、靶子、子弹、枪口反馈都能支持基本试玩。

## 当前主要问题

### P0：先修武器挂载可信度

- 当前武器只有右向图，运行时旋转后在斜向和向下方向有明显透视违和。
- 武器看起来更像贴在角色身上的旋转素材，不完全像被手握住。
- 手部遮罩是程序圆点/线段，功能可用但美术感不足。
- `game_weapon_rig_debug_overlay.png` 显示握点、枪口点逻辑存在，但视觉遮挡层还不够自然。

### P1：继续检查移动与射击结合

- 移动射击可用，但还需要确认每个方向下脚步节奏是否自然。
- 射击后坐力有反馈，但需要避免角色和武器一起产生“漂浮抖动”。
- 枪口火光和子弹点总体正确，但不同方向仍需逐一截图确认。

### P2：人物动作抛光

- 8 向 run 基本可用，暂不建议全量重做。
- 后续可针对最明显的不顺方向局部增加独立帧。
- 旧融合射击列只做历史参考，不作为当前路线的通过/失败标准。

## 逐方向初步判断

- `right`: 可用，侧向读图明确。
- `up_right`: 可用，后 3/4 读图成立，需在运行中看武器层级。
- `up`: 可用，背面方向清楚。
- `up_left`: 可用，与 `up_right` 对称感尚可。
- `left`: 可用，侧向读图明确。
- `down_left`: 可用，前 3/4 读图成立。
- `down`: 可用，正面读图清楚。
- `down_right`: 当前重点方向，6 帧版本已接入，继续作为武器 rig 和移动射击主测试方向。

## 下一步开发动作

1. 设计银狼武器挂载升级方案：
   - 每种武器至少 5 个母版方向：`right` / `up_right` / `up` / `down_right` / `down`。
   - 左侧方向通过镜像获得。
   - 每个方向记录 grip、muzzle、support/tip。
2. 生成或制作美术化 hand-cover 小图层，替代当前程序圆点遮罩。
3. 更新 weapon manifest，让不同方向使用不同武器贴图和不同点位。
4. 跑 `tools/cdp_game_smoke.cjs`，输出新截图。
5. 再审查是否需要重做某个人物 run 方向。

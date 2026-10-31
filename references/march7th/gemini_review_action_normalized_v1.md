# Gemini Review - March 7th Action Normalized V1

结论：暂时可用，但需要局部重绘。

## P0 Must Fix

- 武器残留清理：`down_right` 和 `left` 方向手部存在明显专属武器、冰箭或弓弦残留。项目当前采用独立通用武器挂载，角色本体必须空手。
- 透视与朝向错误：`up_left` 读作 `up`，丧失斜向可读性。

## P1 Fix Before Runtime Preview

- 绿边与背景杂色：头发边缘、裙摆有抠图不净。
- 动作断层：`down_left` 第 2 帧和第 3 帧之间腿部动作断裂。
- 基线与比例漂移：`up` 头部偏小；`up_right` 脚底基线浮动，右手与裙边像素粘连。

## P2 Later Polish

- 减少躯干像素级抖动。
- 检查所有帧像素清晰度，让平涂剪纸质感更接近 Silver Wolf。

## Scores

- Character identity: 4
- Project style consistency: 4
- Direction readability: 2
- Motion smoothness: 3
- Scale stability: 3
- Technical cleanliness: 2

## Direction Judgment

- `right`: 勉强通过，需清边。
- `up_right`: 需修复，脚部基线不稳，右手与裙边粘连。
- `up`: 需修复，头部偏小。
- `up_left`: 不合格，缺乏斜后透视。
- `left`: 需修复，有武器残块。
- `down_left`: 不合格，腿部动画破损。
- `down`: 通过。
- `down_right`: 不合格，有武器/冰箭残留，肢体结构被遮挡。

## Pipeline Decision

- 不直接接入 Phaser 预览。
- 三月七暂停，等银狼完成为项目基准后再恢复。
- 恢复时不生成完整 8 向，改生成右侧母版方向：
  - `right`
  - `up_right`
  - `up`
  - `down_right`
- 保留现有 `down`。
- 从清理后的母版镜像生成：
  - `left` from `right`
  - `up_left` from `up_right`
  - `down_left` from `down_right`
- 这样优先保证左右完全对称，减少方向漂移和动作断层。

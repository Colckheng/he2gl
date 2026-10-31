# Silver Wolf Development Plan

> 2026-09-26：本文保留2026-07-31的历史规划。当前开发顺序见 [项目路线](PROJECT_ROADMAP.md)，实际能力见 [项目状态](PROJECT_STATUS_AND_ASSET_WORKFLOW.md)。现已采用3D模型预渲染高清资源，47动作与正式任务均已接入；下文的地图后置、强制60帧、AI补间与独立2D武器路线不再作为默认执行要求。

最后更新：2026-07-31

## 目标

银狼要先被做成项目第一个完整角色基准。地图先放到第二步以后再说；当前全部精力放在角色动作、通用持枪体系、武器切换和战斗动作。

完整动作系统的总蓝图见：`docs/SILVERWOLF_ACTION_SYSTEM_SPEC.md`

完成后的银狼应该达到：

- 角色动作至少按 60fps 视觉标准验收。
- 8 向站立、8 向移动、8 向持枪、8 向射击都清楚。
- 空手奔跑、持枪奔跑、跑动射击是不同状态，不再只靠同一套 run 贴图硬撑。
- 武器是通用系统，后续角色可以复用。
- 切换主武器、副武器、近战时有明确动作反馈。
- 所有动作都经过：contact sheet、逐方向 GIF、游戏内截图/录制、审查记录。

## 两步大规划

### 第一步：银狼动作与战斗系统

当前执行。

核心工作：

1. 提升动作精细度，至少达到 60fps 播放验收。
2. 设计通用持枪动画体系。
3. 完善银狼状态机：
   - 不移动时各方向站立。
   - 不持枪奔跑。
   - 持枪奔跑。
   - 站立射击。
   - 跑动射击。
   - 切换武器。
   - 近战准备与挥砍。

### 第二步：地图

暂不展开。银狼动作基准完成后再设计地图、美术场景、敌人和关卡。

## 60 帧标准

这里的“60 帧”作为最终验收标准，而不是要求每个动作一开始都手工生成 60 张完全独立帧。

分三层执行：

### A. 运行帧率

- 游戏运行目标保持 120fps。
- 动作验收时至少以 60fps 播放。
- GIF/视频预览需要输出 60fps 或接近 60fps 的流畅版本。

### B. 动作交付帧

每个动作循环最终导出 60 帧时间轴版本：

- `idle`: 60 帧循环。
- `run`: 60 帧循环。
- `armed_run`: 60 帧循环。
- `shoot_loop`: 60 帧循环或按武器射速切片。
- `run_shoot`: 60 帧循环。

这些 60 帧可以来自：

- 关键帧。
- AI 补间。
- 程序补间。
- crossfade。
- 手工修正。

但验收只看结果：60fps 播放时是否自然、稳定、无明显抽帧。

### C. 独立关键帧建议

为了控制成本和一致性，不建议一开始每个方向直接生成 60 张完全独立图。

建议关键帧数量：

- `idle`: 6 到 8 个关键帧，导出 60 帧。
- `run`: 12 到 16 个关键帧，导出 60 帧。
- `armed_run`: 12 到 16 个关键帧，导出 60 帧。
- `shoot`: 6 到 10 个关键帧，结合武器 recoil。
- `switch_weapon`: 12 到 20 个一次性动作帧。
- `melee`: 16 到 24 个一次性动作帧。

如果某个方向仍然不顺，再局部提升独立帧数量。

## 通用持枪动画体系

目标是把“角色动作”和“武器外观”解耦，但让视觉上像真的拿着。

### 角色层

角色本体需要提供空手/持枪两套基础姿态：

- `idle_unarmed`
- `idle_armed`
- `run_unarmed`
- `run_armed`
- `shoot_stand`
- `shoot_run`
- `switch_weapon`
- `melee`

角色手部姿势可以有“持枪手型”，但本体图里不能画死具体枪械。

### 武器层

武器继续作为独立 sprite。

每种通用武器至少需要 5 个母版方向：

- `right`
- `up_right`
- `up`
- `down_right`
- `down`

左侧方向通过镜像获得：

- `left` from `right`
- `up_left` from `up_right`
- `down_left` from `down_right`

每个武器方向都要记录：

- `grip`: 主手握点。
- `support`: 副手点，手枪和近战可为空。
- `muzzle`: 枪口点或刀尖点。
- `depth`: 在角色前/后。
- `recoil_axis`: 后坐力方向。

### 手部遮罩层

必须从程序圆点升级为美术层。

建议每个方向都有小型 hand-cover sprite：

- 主手遮罩。
- 副手遮罩。
- 袖口/手套色块。

作用：

- 盖住武器握把。
- 让独立武器看起来被手握住。
- 允许不同角色复用武器，同时使用角色自己的手部遮罩。

## 银狼动作矩阵

第一批必须完成的动作：

| 动作 | 方向 | 帧标准 | 说明 |
| --- | --- | --- | --- |
| `idle_unarmed` | 8 向 | 60 帧循环 | 空手站立，轻微呼吸/头发摆动 |
| `idle_armed` | 8 向 | 60 帧循环 | 持枪待机，手臂和武器稳定 |
| `run_unarmed` | 8 向 | 60 帧循环 | 不持枪奔跑 |
| `run_armed` | 8 向 | 60 帧循环 | 持枪奔跑，手臂姿势更收束 |
| `shoot_stand_primary` | 8 向 | 60 帧循环/分段 | 主武器站立射击 |
| `shoot_run_primary` | 8 向 | 60 帧循环 | 主武器跑动射击，脚步不停 |
| `shoot_stand_secondary` | 8 向 | 60 帧循环/分段 | 手枪站立射击 |
| `shoot_run_secondary` | 8 向 | 60 帧循环 | 手枪跑动射击 |
| `melee_idle` | 8 向 | 12 到 24 帧动作 | 近战起手 |
| `melee_slash` | 8 向 | 16 到 24 帧动作 | 近战挥砍 |
| `switch_primary` | 8 向 | 12 到 20 帧动作 | 切主武器 |
| `switch_secondary` | 8 向 | 12 到 20 帧动作 | 切手枪 |
| `switch_melee` | 8 向 | 12 到 20 帧动作 | 切近战 |

后续扩展动作也已经纳入当前总规划，不再等以后临时追加。详见 `docs/SILVERWOLF_ACTION_SYSTEM_SPEC.md` 的 P1/P2/P3 动作目录。

## 状态机设计

运行时动作状态建议拆成四层：

### Movement

- `idle`
- `run`

### Stance

- `unarmed`
- `armed_primary`
- `armed_secondary`
- `armed_melee`

### Action

- `none`
- `shoot`
- `melee`
- `switch`
- `hit`

### Aim Direction

- `right`
- `up_right`
- `up`
- `up_left`
- `left`
- `down_left`
- `down`
- `down_right`

最终纹理选择由四层组合决定，例如：

- idle + unarmed + none + down -> `idle_unarmed_down`
- run + armed_primary + shoot + down_right -> `shoot_run_primary_down_right`
- idle + armed_secondary + switch + left -> `switch_secondary_left`

## 生成与处理策略

### 不再一次性生成完整大包

不要一口气生成所有动作、所有方向、所有武器。这样最容易漂。

推荐顺序：

1. 先做 `idle_unarmed` 8 向。
2. 再做 `run_unarmed` 8 向到 60fps。
3. 再做 `idle_armed_primary` 和 `run_armed_primary`。
4. 再加 `shoot_stand_primary` 和 `shoot_run_primary`。
5. 主武器稳定后，复制体系到手枪。
6. 最后做近战与切换武器。

### 母版方向

每个动作优先生成 5 个母版方向：

- `right`
- `up_right`
- `up`
- `down_right`
- `down`

然后镜像得到：

- `left`
- `up_left`
- `down_left`

这样能降低左右不一致。

### 命名规范

建议新动作资源使用：

```text
public/assets/sprites/silverwolf/{action}/{action}_{weapon_or_stance}_{direction}_{frame}_v{version}.png
```

示例：

```text
public/assets/sprites/silverwolf/run_unarmed/run_unarmed_down_right_000_v1.png
public/assets/sprites/silverwolf/run_armed_primary/run_armed_primary_down_right_000_v1.png
public/assets/sprites/silverwolf/shoot_run_primary/shoot_run_primary_down_right_000_v1.png
```

如果导出 60 帧，帧号使用三位数：`000` 到 `059`。

## 第一轮实际任务

先做一小段闭环，不要直接铺满所有动作。

### Task 1：银狼动作审查包

已完成：

- `references/silverwolf/review/current_silverwolf_audit/`

下一步：

- 用它确认当前 run 的基础质量。
- 决定是否复用当前 run 作为 `run_unarmed` 的基础。

### Task 2：制作 60fps run_unarmed 样板

方向选择：

- 先做 `down_right`。

原因：

- 这是当前最常用测试方向。
- 已经有 6 帧版本。
- 最适合验证“低独立帧 + 补间/时间线导出 60 帧”的可行性。

产物：

- `references/silverwolf/generated/run_unarmed_60fps_down_right_v1/`
- 60 帧单帧 PNG。
- 60fps GIF 或 MP4。
- 游戏内接入测试。

验收：

- 60fps 看起来顺。
- 不滑步。
- 头身比例稳定。
- 脚底基线稳定。
- 可作为其他方向的制作模板。

### Task 3：制作 idle_unarmed 8 向

产物：

- 8 向站立。
- 每向 60 帧循环。
- 轻微呼吸、头发/饰品摆动。

验收：

- 静止时不会像 frozen sprite。
- 不影响瞄准和武器层级。

### Task 4：制作通用持枪主武器样板

先只做主武器：

- `idle_armed_primary_down_right`
- `run_armed_primary_down_right`
- `shoot_run_primary_down_right`

同时配套：

- 主武器 down_right 预渲染图。
- hand-cover down_right。
- grip/muzzle/support 点位。

验收：

- 看起来像银狼真的拿着枪。
- 跑动射击脚步不停。
- 枪口火光从枪口出。

## 验收清单

每完成一个动作包，都必须输出：

- 单帧目录。
- contact sheet。
- 逐方向 GIF。
- 60fps 动态预览。
- 游戏内截图。
- 审查记录。

不能只凭“单张看起来好看”通过。

## 暂不做

- 地图。
- 三月七。
- 新角色。
- 完整技能系统。
- 大规模敌人。

这些等银狼动作体系稳定后再进入第二阶段。

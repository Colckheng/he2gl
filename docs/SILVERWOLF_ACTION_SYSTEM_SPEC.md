# Silver Wolf Action System Specification

> 2026-09-26适用范围：本文保留旧动作分类与规格设计。现行动作数据以 `public/assets/data/silverwolf_runtime_v1.json` 和 `silverwolf_3d_actions.json` 为准，资源契约见 [当前状态](PROJECT_STATUS_AND_ASSET_WORKFLOW.md)，后续见 [项目路线](PROJECT_ROADMAP.md)。下文的生成/镜像方向、强制交付帧数、身体叠帧和独立2D武器规则已由固定镜头3D渲染流程替代。

最后更新：2026-07-31

## 1. 这份文档的作用

这份文档定义银狼完整动作系统。它不是“以后再扩展时再想”的备忘录，而是现在就确定的总蓝图。

执行可以分阶段，但结构必须一开始就支持完整动作集：

- 空手。
- 主武器。
- 副武器。
- 近战。
- 移动。
- 站立。
- 跑动射击。
- 切换武器。
- 受击。
- 闪避。
- 技能。
- 死亡。
- 交互/胜利。

地图不在本文档范围内。

## 2. 方向标准

所有角色动作默认使用 8 向：

1. `right`
2. `up_right`
3. `up`
4. `up_left`
5. `left`
6. `down_left`
7. `down`
8. `down_right`

生成策略优先使用 5 个母版方向：

1. `right`
2. `up_right`
3. `up`
4. `down_right`
5. `down`

镜像方向：

- `left` = mirror `right`
- `up_left` = mirror `up_right`
- `down_left` = mirror `down_right`

例外：

- 如果某个镜像方向在角色服装、头发、武器遮挡上明显错误，则该方向单独生成。
- 银狼如果左右外观差异被设计为必须保留，需要额外记录在动作包 manifest 里。

## 3. 60fps 交付规则

### 3.1 最终验收

所有循环动作必须输出 60 帧时间轴版本。

60 帧不是说全部都要独立手绘/独立生成，而是最终播放素材必须满足：

- 60fps 预览顺滑。
- 脚底基线稳定。
- 头身比例不漂。
- 角色不会忽大忽小。
- 没有明显抽帧、卡顿、鬼影、错位。

### 3.2 推荐关键帧数量

| 动作类型 | 推荐关键帧 | 最终导出 | 备注 |
| --- | ---: | ---: | --- |
| idle loop | 6-8 | 60 | 呼吸、头发、饰品轻摆 |
| run loop | 12-16 | 60 | 必须脚步交替明确 |
| armed run loop | 12-16 | 60 | 上半身更稳定 |
| shoot stand loop | 6-10 | 60 | 可按武器射速采样 |
| shoot run loop | 12-16 | 60 | 下半身跑步不停 |
| reload | 24-36 | 24-36 或 60 | 非循环 |
| switch weapon | 12-20 | 12-20 或 60 | 非循环，可压缩时间 |
| melee slash | 16-24 | 16-24 或 60 | 非循环，强调打击帧 |
| dodge/dash | 12-20 | 12-20 或 60 | 非循环 |
| hit react | 8-16 | 8-16 或 60 | 非循环 |
| skill cast | 24-60 | 60 | 视技能复杂度 |
| death | 30-60 | 30-60 | 非循环 |

### 3.3 运行时播放

运行时可以不加载所有中间补间帧；最终可根据性能选择：

- 加载 60 帧 PNG。
- 加载关键帧 + runtime crossfade。
- 打包 atlas。
- 使用 spritesheet + frame data。

但审查素材必须能输出 60fps 动态预览。

## 4. 角色分层

银狼角色至少分成这些逻辑层：

### 4.1 Body Layer

角色身体主体。

包含：

- 头发。
- 脸。
- 身体。
- 腿。
- 空手或持枪手型。
- 不包含具体武器外观。

### 4.2 Weapon Layer

独立武器。

包含：

- 主武器。
- 副武器。
- 近战武器。
- 枪口/刀尖点位。

### 4.3 Hand Cover Layer

角色专属手部遮罩。

包含：

- 主手手套。
- 副手手套。
- 袖口。
- 必要时的前臂小段。

用途：

- 盖住武器握把。
- 让独立武器像被角色握住。
- 让通用武器能够被不同角色复用。

### 4.4 FX Layer

程序或图片特效。

包含：

- 枪口火光。
- 子弹。
- 弹道。
- 命中火花。
- 近战斩击弧。
- 切换武器闪光。
- 受击反馈。

## 5. 武器分类

银狼当前先支持 3 类武器：

### 5.1 Primary

定位：

- 主武器。
- 中高射速。
- 双手或近似双手握持。

动作需求：

- `idle_armed_primary`
- `run_armed_primary`
- `shoot_stand_primary`
- `shoot_run_primary`
- `reload_primary`
- `switch_to_primary`
- `switch_from_primary`

### 5.2 Secondary

定位：

- 副武器/手枪。
- 单手持枪。
- 切换快。

动作需求：

- `idle_armed_secondary`
- `run_armed_secondary`
- `shoot_stand_secondary`
- `shoot_run_secondary`
- `reload_secondary`
- `switch_to_secondary`
- `switch_from_secondary`

### 5.3 Melee

定位：

- 近战刀。
- 短距离攻击。
- 有起手、打击帧、收刀。

动作需求：

- `idle_armed_melee`
- `run_armed_melee`
- `melee_ready`
- `melee_slash`
- `melee_combo`
- `switch_to_melee`
- `switch_from_melee`

## 6. 完整动作目录

### 6.1 Core Locomotion

| Action ID | 方向 | 循环 | 最终帧 | 优先级 | 描述 |
| --- | --- | --- | ---: | --- | --- |
| `idle_unarmed` | 8 | 是 | 60 | P0 | 空手站立 |
| `run_unarmed` | 8 | 是 | 60 | P0 | 空手奔跑 |
| `idle_armed_primary` | 8 | 是 | 60 | P0 | 主武器待机 |
| `run_armed_primary` | 8 | 是 | 60 | P0 | 主武器持枪奔跑 |
| `idle_armed_secondary` | 8 | 是 | 60 | P1 | 手枪待机 |
| `run_armed_secondary` | 8 | 是 | 60 | P1 | 手枪持枪奔跑 |
| `idle_armed_melee` | 8 | 是 | 60 | P1 | 近战待机 |
| `run_armed_melee` | 8 | 是 | 60 | P1 | 近战奔跑 |

### 6.2 Shooting

| Action ID | 方向 | 循环 | 最终帧 | 优先级 | 描述 |
| --- | --- | --- | ---: | --- | --- |
| `shoot_stand_primary` | 8 | 可循环 | 60 | P0 | 主武器站立射击 |
| `shoot_run_primary` | 8 | 是 | 60 | P0 | 主武器跑动射击 |
| `shoot_stand_secondary` | 8 | 可循环 | 60 | P1 | 手枪站立射击 |
| `shoot_run_secondary` | 8 | 是 | 60 | P1 | 手枪跑动射击 |
| `charged_shot_primary` | 8 | 否 | 30-60 | P2 | 主武器蓄力或特殊射击 |
| `aim_hold_primary` | 8 | 是 | 60 | P2 | 举枪瞄准但未开火 |
| `aim_hold_secondary` | 8 | 是 | 60 | P2 | 手枪瞄准但未开火 |

### 6.3 Reload and Weapon Handling

| Action ID | 方向 | 循环 | 最终帧 | 优先级 | 描述 |
| --- | --- | --- | ---: | --- | --- |
| `reload_primary` | 8 | 否 | 24-36 | P1 | 主武器换弹/能量装填 |
| `reload_secondary` | 8 | 否 | 18-30 | P2 | 手枪换弹/充能 |
| `switch_to_primary` | 8 | 否 | 12-20 | P0 | 切到主武器 |
| `switch_to_secondary` | 8 | 否 | 12-20 | P1 | 切到手枪 |
| `switch_to_melee` | 8 | 否 | 12-20 | P1 | 切到近战 |
| `holster_weapon` | 8 | 否 | 12-20 | P2 | 收起武器回空手 |

### 6.4 Melee

| Action ID | 方向 | 循环 | 最终帧 | 优先级 | 描述 |
| --- | --- | --- | ---: | --- | --- |
| `melee_ready` | 8 | 是 | 60 | P1 | 近战准备姿态 |
| `melee_slash_1` | 8 | 否 | 16-24 | P1 | 第一段挥砍 |
| `melee_slash_2` | 8 | 否 | 16-24 | P2 | 第二段连击 |
| `melee_dash_slash` | 8 | 否 | 20-30 | P2 | 突进斩 |
| `melee_recover` | 8 | 否 | 12-20 | P2 | 收招 |

### 6.5 Movement Specials

| Action ID | 方向 | 循环 | 最终帧 | 优先级 | 描述 |
| --- | --- | --- | ---: | --- | --- |
| `dash` | 8 | 否 | 12-20 | P1 | 闪避/冲刺 |
| `dash_armed_primary` | 8 | 否 | 12-20 | P2 | 持主武器冲刺 |
| `dash_armed_secondary` | 8 | 否 | 12-20 | P2 | 持手枪冲刺 |
| `stop_skid` | 8 | 否 | 8-14 | P3 | 高速停止滑步 |
| `turn_in_place` | 8 pairs | 否 | 6-12 | P3 | 原地转向过渡 |

### 6.6 Hit, Death, and Recovery

| Action ID | 方向 | 循环 | 最终帧 | 优先级 | 描述 |
| --- | --- | --- | ---: | --- | --- |
| `hit_light` | 8 | 否 | 8-12 | P1 | 轻受击 |
| `hit_heavy` | 8 | 否 | 12-20 | P2 | 重受击 |
| `knockback` | 8 | 否 | 16-24 | P2 | 击退 |
| `stun_loop` | 8 | 是 | 60 | P3 | 眩晕 |
| `downed` | 8 | 否 | 24-40 | P3 | 倒地 |
| `death` | 8 | 否 | 30-60 | P3 | 死亡 |
| `revive` | 8 | 否 | 30-60 | P3 | 起身/复活 |

### 6.7 Skills and Character Flavor

| Action ID | 方向 | 循环 | 最终帧 | 优先级 | 描述 |
| --- | --- | --- | ---: | --- | --- |
| `skill_cast_short` | 8 | 否 | 24-40 | P2 | 快速技能 |
| `skill_cast_long` | 8 | 否 | 40-60 | P3 | 长施法 |
| `ultimate_start` | 8 | 否 | 40-60 | P3 | 大招起手 |
| `ultimate_loop` | 8 | 是 | 60 | P3 | 大招持续段 |
| `ultimate_end` | 8 | 否 | 30-60 | P3 | 大招收尾 |
| `hack_interact` | 8 | 否 | 24-40 | P2 | 银狼特色骇入动作 |
| `taunt` | 8 | 否 | 30-60 | P3 | 挑衅/待机彩蛋 |
| `victory` | 8 | 否 | 40-60 | P3 | 胜利动作 |

### 6.8 Interaction

| Action ID | 方向 | 循环 | 最终帧 | 优先级 | 描述 |
| --- | --- | --- | ---: | --- | --- |
| `interact` | 8 | 否 | 18-30 | P2 | 通用交互 |
| `pickup` | 8 | 否 | 18-30 | P2 | 拾取 |
| `open_chest` | 8 | 否 | 24-40 | P3 | 开箱 |
| `use_terminal` | 8 | 可循环 | 60 | P3 | 使用终端 |

## 7. P0 详细交付范围

P0 是“银狼能成为可玩战斗基准”的最低完整动作包。

必须交付：

- `idle_unarmed`
- `run_unarmed`
- `idle_armed_primary`
- `run_armed_primary`
- `shoot_stand_primary`
- `shoot_run_primary`
- `switch_to_primary`

必须配套：

- Primary weapon 5 母版方向。
- Primary weapon 镜像方向。
- Primary hand-cover 8 向。
- Primary grip/muzzle/support manifest。
- 运行时动作状态机支持。
- 60fps 预览。
- 游戏内截图。

P0 完成后，银狼可以作为“主武器战斗角色”基准。

## 8. P1 详细交付范围

P1 是让银狼成为“完整基础战斗角色”。

新增：

- `idle_armed_secondary`
- `run_armed_secondary`
- `shoot_stand_secondary`
- `shoot_run_secondary`
- `reload_primary`
- `switch_to_secondary`
- `switch_to_melee`
- `idle_armed_melee`
- `run_armed_melee`
- `melee_ready`
- `melee_slash_1`
- `dash`
- `hit_light`

P1 完成后，银狼拥有主武器、副武器、近战、闪避、受击。

## 9. P2 详细交付范围

P2 是让银狼从“基础完整”变成“有玩法厚度”。

新增：

- `reload_secondary`
- `charged_shot_primary`
- `aim_hold_primary`
- `aim_hold_secondary`
- `melee_slash_2`
- `melee_dash_slash`
- `hit_heavy`
- `knockback`
- `skill_cast_short`
- `hack_interact`
- `interact`
- `pickup`

P2 完成后，银狼可以支持更完整的战斗循环和地图交互。

## 10. P3 详细交付范围

P3 是抛光和角色个性。

新增：

- `stop_skid`
- `turn_in_place`
- `stun_loop`
- `downed`
- `death`
- `revive`
- `skill_cast_long`
- `ultimate_start`
- `ultimate_loop`
- `ultimate_end`
- `taunt`
- `victory`
- `open_chest`
- `use_terminal`

P3 可以等地图、敌人和技能系统开始后再做，但命名和状态机现在就要预留。

## 11. 资源路径规范

角色动作：

```text
public/assets/sprites/silverwolf/actions/{action_id}/{action_id}_{direction}_{frame}_v{version}.png
```

示例：

```text
public/assets/sprites/silverwolf/actions/run_unarmed/run_unarmed_down_right_000_v1.png
public/assets/sprites/silverwolf/actions/shoot_run_primary/shoot_run_primary_down_right_000_v1.png
```

武器：

```text
public/assets/sprites/weapons/{weapon_id}/{weapon_id}_{direction}_v{version}.png
```

手部遮罩：

```text
public/assets/sprites/silverwolf/hand_covers/{stance}/{stance}_{direction}_{frame}_v{version}.png
```

动作 manifest：

```text
public/assets/data/silverwolf_action_manifest_v1.json
```

武器 manifest：

```text
public/assets/data/weapon_rig_manifest_v2.json
```

## 12. Manifest 设计

动作 manifest 需要记录：

- action id。
- action type。
- direction list。
- frame count。
- fps。
- loop。
- source keyframe count。
- final exported frame count。
- anchor point。
- baseline y。
- body scale。
- compatible stance。
- compatible weapon type。
- next action rules。

武器 manifest 需要记录：

- weapon id。
- weapon class。
- per direction texture。
- grip。
- support。
- muzzle/tip。
- depth rule。
- recoil parameters。
- muzzle fx profile。
- hand-cover requirement。

## 13. Runtime 状态机

建议运行时状态拆成：

```text
movement: idle | run | dash
stance: unarmed | primary | secondary | melee
action: none | shoot | reload | switch | melee | hit | skill | interact | death
direction: right | up_right | up | up_left | left | down_left | down | down_right
weapon: compact_rifle | tactical_pistol | combat_knife | none
```

动作选择优先级：

1. `death`
2. `hit`
3. `skill`
4. `melee`
5. `reload`
6. `switch`
7. `shoot`
8. `dash`
9. movement + stance idle/run

例如：

- 不动 + 空手 -> `idle_unarmed`
- 移动 + 空手 -> `run_unarmed`
- 不动 + 主武器 + 开火 -> `shoot_stand_primary`
- 移动 + 主武器 + 开火 -> `shoot_run_primary`
- 移动 + 近战 -> `run_armed_melee`

## 14. 制作顺序总览

虽然所有动作现在都规划好，但制作要分批：

### Batch 0：审查与现状整理

- 已完成 current audit package。
- 明确哪些现有 run 可复用。

### Batch 1：60fps 动作管线样板

- `run_unarmed_down_right`
- 用现有 6 帧导出 60 帧。
- 验证补间/时间线方法。

### Batch 2：空手基础

- `idle_unarmed` 8 向。
- `run_unarmed` 8 向。

### Batch 3：主武器基础

- Primary weapon 5 母版方向。
- Primary hand-cover 8 向。
- `idle_armed_primary` 8 向。
- `run_armed_primary` 8 向。

### Batch 4：主武器射击

- `shoot_stand_primary` 8 向。
- `shoot_run_primary` 8 向。
- `switch_to_primary` 8 向。

### Batch 5：副武器

- Secondary weapon 5 母版方向。
- `idle_armed_secondary`
- `run_armed_secondary`
- `shoot_stand_secondary`
- `shoot_run_secondary`
- `switch_to_secondary`

### Batch 6：近战

- Melee weapon 5 母版方向。
- `idle_armed_melee`
- `run_armed_melee`
- `melee_ready`
- `melee_slash_1`
- `switch_to_melee`

### Batch 7：基础反馈

- `dash`
- `hit_light`
- `reload_primary`

### Batch 8：扩展战斗

- P2 动作集。

### Batch 9：角色个性与终局动作

- P3 动作集。

## 15. 每个动作包的验收资料

每个动作包必须输出：

- source reference。
- raw generated image。
- normalized frames。
- contact sheet。
- 60fps GIF/MP4。
- runtime screenshot。
- manifest。
- review markdown。

审查结论必须是：

- pass
- usable_with_minor_fixes
- fail_regenerate

只有 pass 或 usable_with_minor_fixes 可以进入 runtime。

## 16. 当前立即执行项

下一步不再扩展计划，而是开始 Batch 1：

- 制作 `run_unarmed_down_right` 60fps 样板。
- 输出到 `references/silverwolf/generated/run_unarmed_60fps_down_right_v1/`。
- 不改地图。
- 不碰三月七。

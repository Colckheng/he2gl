# 第十一批：右向站、起步、收步小样包

本包是离线美术审查，不是新游戏版本。当前可玩版仍为 v14；三张候选都没有替换 public。内置 imagegen 生成三张 RGB 棋盘格原图后，按用户明确授权仅修改已核对背景的 alpha，保留全部 RGB、源尺寸、保护区和参数。

## 先看这里

- [四姿态同尺度对照](pose_strip.png)：依次为新站姿、起步候选、旧跑步首帧、收步候选。
- [2 秒前后对照动图](transition_compare.gif)：左列同一新站姿硬切旧跑步；右列加起步、收步。不是游戏实录。
- [关键切点静态对照](transition_contact.png)：0、400、520、1360 ms。
- [第十一批完整报告](../../../../docs/SILVERWOLF_ELEVENTH_BATCH_REPORT.md)。

显示为完整画布映射至 768 逻辑单位，再按 0.32× 绘制；三张新候选共用第十批中性站姿原点，没有按外框缩放、逐图贴地或重画中间帧。旧跑步保留当前运行注册。动图采样为每 40 ms 一次、共 50 次，实际独立源图是 3 张新姿态加 4 张旧跑步，不是 50 张新动作图。起步和收步各示意 120 ms，这只是离线检查时序，尚未验证为游戏规则。

## 原图、透明版及深浅背景检查

| 角色 | RGB 原图 / 提示词 | 原尺寸透明 PNG | 深色 / 浅色 |
| --- | --- | --- | --- |
| 站姿衣饰 | [原图](../right_costume_20260913_v1/candidate.png) / [提示词](../right_costume_20260913_v1/prompt.md) | [透明版](../right_costume_mask_20260913_v1/frames/right_costume_v1_masked.png) | [深](../right_costume_inspect_20260913_v1/dark.png) / [浅](../right_costume_inspect_20260913_v1/light.png) |
| 起步 | [原图](../right_start_20260913_v1/candidate.png) / [提示词](../right_start_20260913_v1/prompt.md) | [透明版](../right_transition_mask_20260913_v1/frames/right_start_v1_masked.png) | [深](../right_start_inspect_20260913_v1/dark.png) / [浅](../right_start_inspect_20260913_v1/light.png) |
| 收步 | [原图](../right_settle_20260913_v1/candidate.png) / [提示词](../right_settle_20260913_v1/prompt.md) | [透明版](../right_transition_mask_20260913_v1/frames/right_settle_v1_masked.png) | [深](../right_settle_inspect_20260913_v1/dark.png) / [浅](../right_settle_inspect_20260913_v1/light.png) |

透明文件仍为 1254×1254，尚未生成新的 768×768 运行资源。原始 RGB、实际遮罩、输出 hash 分别保存在两个 mask 包的 sources、masks、report.json 中。查看透明图请以深浅背景合成为准，不能把某些预览器显示的隐藏 RGB 棋盘格误认为 alpha 失效。

## 不合格与保留项

- 三张生图原输出都是 RGB，不是真透明；原输出全部保留，没有自动改用 CLI/API。
- 衣饰局部修正未精确复刻旧跑步袖章与腰包，且生成并非像素级局部编辑。
- 起步步幅偏大，近侧手臂向后而非提示词要求的前抬。收步有轻微屈膝和手臂回落，可继续作为小样。
- 与旧跑步相接时头部、上半身仍明显跳位；新旧画风细节和头身匹配未通过。不能据此声称动作已经流畅。
- 马尾上部不确定的浅色内部区域保守保留，细白边仍需后续视觉验收。不以全图按颜色删除来消除这些疑点。

## 复验与日志

- [生成来源、输入及失败原因](generation_provenance.json)
- [显示时序、输入 hash 与源图副本映射](report.json)；实际绘制的七张源图另存 sources。
- [26 项收尾核验](../right_transition_closeout_20260913_v1/closeout.json)
- [34 项 Python 测试日志](../right_transition_closeout_20260913_v1/python_tests.txt) / [43 项 Node 测试日志](../right_transition_closeout_20260913_v1/node_tests.tap)
- 配方：tools/right_costume_masks_20260913_v1.json、tools/right_transition_masks_20260913_v1.json。像素检查共 15 项全部通过，但美术状态仍为 visualAccepted=false。

复验命令：`python tools/verify_right_transition_package.py --out NEW_DIRECTORY`。所有生成、处理、预览和核验输出使用新目录，旧小样、旧报告和失败日志均不删除。本批没有重新计入历史浏览器结果。

# 两张蹬离 / 腾空候选：限定透明处理

2026-09-14。仅处理第十四批的两张现有 RGB 图，依据用户在明确“两图限定背景 alpha”问题后的继续回复。不是新八帧动画，也未替换游戏素材。

## 查看结果

| 姿态 | 透明候选 | 深浅底核对 | 移除背景像素 |
| --- | --- | --- | ---: |
| 近腿蹬离 | [RGBA](frames/push_off_near_masked.png) | [深底](inspection/push_off_near/dark.png) / [浅底](inspection/push_off_near/light.png) | 1,213,227 |
| 远腿前导腾空 | [RGBA](frames/flight_far_lead_masked.png) | [深底](inspection/flight_far_lead/dark.png) / [浅底](inspection/flight_far_lead/light.png) | 1,205,595 |

两张仍为 1254×1254。无裁剪、平移、缩放、RGB 重画或全图白边清理。17 × 2 个人物检查点保留。每张五项像素检查全部通过：画布相同、RGB 精确保留、遮罩外 RGBA 不变、遮罩内 alpha 为零、实际改动恰为遮罩。

完整深浅背景已人工检查：发圈空隙、毛领、领口、皮肤、手套和两侧鞋底未见大块误删。细边不作为最终美术认证。步幅偏大、袖章归属和前后姿态衔接仍未解决，候选不得直接安装到运行目录。

## 修正与留存

第一版留下腾空图飘带与后腿之间的封闭棋盘格楔形区。最终版增加背景种子 (525,807)，只多清除该处 9,170 像素；蹬离图与第一版输出字节相同。[Probe 与检查笔记](../right_run_bridge_mask_20260914_probe1/review_notes.md) 完整保留。

新回归测试初次把该楔形范围的下界粗定为 y < 850，实际尖端延伸至 y857，产生一次测试失败。结合完整源图和深浅背景核对后，仅将测试边界改为 y < 860；没有为通过测试改动遮罩或源图。[首次日志](python_tests_v1.txt) 保留。

- [精确配方](../../../../tools/right_run_bridge_masks_20260914_v1.json)
- [来源、遮罩、输出 SHA256 和参数](report.json)
- `sources/` 是两张原 RGB 的字节副本，`masks/` 是 alpha 改动范围。
- 原生成图和提示词仍在 [第十四批源包](../right_run_inbetweens_20260914_v1/generation_provenance.json)，未修改其历史状态。
- 最终检查记录见 `python_tests_v2.txt`、`node_tests.tap`、`config_check.txt`；只报告实际执行的测试。

本轮不生图、不更新 public，不重复计入历史浏览器成绩。接下来按用户新增要求优先推进 [正式场景设计](../../../../docs/plans/2026-09-14-neon-relay-scene-design.md)，当前设计等待确认。

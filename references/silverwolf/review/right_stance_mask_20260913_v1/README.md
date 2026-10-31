# 右向站姿透明小样（未接入游戏）

这是第十批的候选，不是已完成的待机/跑停动画。内置 imagegen 两次返回 RGB 棋盘格后，用户明确允许对新 RGB 候选做限定背景遮罩；本包处理第一张，第二张因额外改动头发和袖章只保留来源。

- [1254×1254 透明 PNG](frames/right_stance_v1_masked.png)
- [源 RGB 字节副本](sources/right_stance_v1_masked.png)
- [实际删除遮罩](masks/right_stance_v1_masked.png)
- [源图/处理结果/遮罩联系表](right_stance_v1_review.png)
- [深色背景检查](../right_stance_mask_inspect_20260913_v1/dark.png) / [浅色背景检查](../right_stance_mask_inspect_20260913_v1/light.png)
- [同尺度站跑硬切 GIF](../right_stance_transition_20260913_v1/stand_run_compare.gif) / [静态取样](../right_stance_transition_20260913_v1/stand_run_compare.png)
- [生图原始提示词](../right_stance_20260913_v1/prompt.md) / [透明修正提示词](../right_stance_20260913_v2/prompt.md)

本次只把逐块审核背景遮罩内的 alpha 改为 0：1,228,102 像素（约 78.10% 画布）。所有 RGB 字节不变、遮罩外 RGBA 完全一致；没有缩放输出、平移、删除极淡点或全图颜色过滤。马尾上部一段不确定的浅色发丝区域保守保留，没有把浅色一律当背景。

配方：tools/right_stance_masks_20260913_v1.json。使用多处明确背景种子、保护多边形和九个人物检查点；大块外背景之外，马尾缝隙和手臂缝隙单独确认。probe1 有保护区过宽和漏清；probe2 一个种子点落在紫色头发边线上被工具拒绝；probe3 修正后复核，再生成此最终候选包。所有过程保留。

同尺度对照仅把完整 1254 画布显示为 768 逻辑单位，比例为游戏的 0.32×；没有生成新的 768 运行图。GIF 使用现有跑步帧和候选站姿硬切，没有伪造中间姿态。候选头部大小更接近跑步，但姿态跳变和衣饰细节仍需处理；持枪手臂和武器不在本图中。

本包没有替换任何 public 文件。完整使用边界与校验见 docs/SILVERWOLF_TENTH_BATCH_REPORT.md。

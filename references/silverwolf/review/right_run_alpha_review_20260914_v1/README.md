# 四张右向跑步透明小样 · 2026-09-14

四张原尺寸 RGBA 已完成限定背景处理，人物 RGB 与源图逐像素相同。仅供离线检查，未接入游戏；四个独立跑步姿态，不是完整流畅跑步动画。

## 先看效果

- [旧/新跑步同相位对比 GIF](run_comparison.gif) / [逐帧对照](run_strip.png)
- [站/起/跑/收深浅背景 GIF](transition.gif) / [七个姿态联系表](pose_strip.png)
- [四张深浅背景同尺度检查](cutout_strip.png)

两段 GIF 均 2 秒、40ms 采样。跑步使用 v14 的 480ms 周期与四帧权重，未叠帧；源图只有四个跑步姿态，站/起/收另各一张。新姿态共用一个中性原点，原图没有缩放、平移或裁剪。固定地面线不代表真实脚底接触。

起步到跑步、抬腿到收步仍有动作跨度，缺少蹬离和腾空中间姿态；头发与衣饰仍需复核。具体观察与边界见 [第十三批报告](../../../../docs/SILVERWOLF_THIRTEENTH_BATCH_REPORT.md)。

## 原尺寸透明图与遮罩

| 姿态 | RGBA | 深背景 | 浅背景 | 背景遮罩 | 原始 RGB 副本 |
| --- | --- | --- | --- | --- | --- |
| contact_a | [图](../right_run_mask_20260914_v1/frames/contact_a_masked.png) | [图](inspection/contact_a/dark.png) | [图](inspection/contact_a/light.png) | [图](../right_run_mask_20260914_v1/masks/contact_a_masked.png) | [图](../right_run_mask_20260914_v1/sources/contact_a_masked.png) |
| passing_a | [图](../right_run_mask_20260914_v1/frames/passing_a_masked.png) | [图](inspection/passing_a/dark.png) | [图](inspection/passing_a/light.png) | [图](../right_run_mask_20260914_v1/masks/passing_a_masked.png) | [图](../right_run_mask_20260914_v1/sources/passing_a_masked.png) |
| contact_b | [图](../right_run_mask_20260914_v1/frames/contact_b_masked.png) | [图](inspection/contact_b/dark.png) | [图](inspection/contact_b/light.png) | [图](../right_run_mask_20260914_v1/masks/contact_b_masked.png) | [图](../right_run_mask_20260914_v1/sources/contact_b_masked.png) |
| passing_b | [图](../right_run_mask_20260914_v1/frames/passing_b_masked.png) | [图](inspection/passing_b/dark.png) | [图](inspection/passing_b/light.png) | [图](../right_run_mask_20260914_v1/masks/passing_b_masked.png) | [图](../right_run_mask_20260914_v1/sources/passing_b_masked.png) |

有些查看器会显示 alpha=0 下保留的 RGB；判断残留背景请看这里真正合成的深浅背景，不看忽略 alpha 的原始通道预览。

## 校验与日志

- [审查报告](report.json)：59 项检查全部通过；其中包含 20 项像素检查。
- [Python 日志](python_tests.txt)：40 项通过，含四图配方精确重放；[Node 日志](node_tests.tap)：43 项通过。
- [配置同步](config_check.txt)：运行配置与兼容清单一致。public 161 文件含 142 PNG 与 v14 不变。
- [处理报告](../right_run_mask_20260914_v1/report.json) / [配方](../../../../tools/right_run_masks_20260914_v1.json) / [预览脚本](../../../../tools/build_right_run_alpha_review.py)
- [生成来源、七张原图与提示词](../right_run_selected_review_20260914_v1/README.md)：旧包保持当时的历史状态，不回写其授权字段。
- [本批构建文件 hash](bundle_hashes.json)：覆盖构建时生成的文件；本 README 与后续 closeout.json 是构建后的说明/复核，不在此清单内。

本批使用新的 probe、v1 和审查目录，原图、保护参数、失败候选及历史日志不删除。复跑工具必须指定新的输出目录，脚本拒绝覆盖已有目录。没有新的浏览器/性能/持枪验收结果。

# 第十四批：一侧蹬离／腾空小样（未完成）

新增两张 RGB 候选，另两张因生图额度限制未生成；未处理新图 alpha、未接入游戏。近侧蹬离步幅过大、袖章归属仍有问题，不能当作合格中间帧。

- [四姿态同尺度比较](one_side_bridge.png)
- [八格布局：未生成的两格明确留空](incomplete_eight_slot_layout.png)
- [逐姿态检查 GIF](one_side_study.gif)：四张各 400ms + 400ms 结束卡，不是完整跑步循环或实机时序。
- [完整问题与下一步](../../../../docs/SILVERWOLF_FOURTEENTH_BATCH_REPORT.md)

## 本批两张原图

| 新候选 | 原始图 | 提示词 | 尺寸与 alpha 元数据 |
| --- | --- | --- | --- |
| 近腿蹬离 | [图](../right_run_inbetweens_20260914_v1/push_off_near/candidate.png) | [提示词](../right_run_inbetweens_20260914_v1/push_off_near/prompt.md) | [元数据](../right_run_inbetweens_20260914_v1/push_off_near/output_metadata.json) |
| 远腿前导腾空 | [图](../right_run_inbetweens_20260914_v1/flight_far_lead/candidate.png) | [提示词](../right_run_inbetweens_20260914_v1/flight_far_lead/prompt.md) | [元数据](../right_run_inbetweens_20260914_v1/flight_far_lead/output_metadata.json) |

两张均 1254×1254 RGB，棋盘格画在图内，不是真透明。背景处理问题已发出但尚未获明确回复，因此源图没有脚本修改。

## 来源、限制与日志

- [工具原始路径与输入角色](../right_run_inbetweens_20260914_v1/generation_provenance.json)
- [429 额度错误](../right_run_inbetweens_20260914_v1/generation_failure.json) / [未生成的第三张提示词](../right_run_inbetweens_20260914_v1/push_off_far/prompt.md)
- [人工参考点](../../../../tools/right_run_bridge_landmarks_20260914_v1.json)：坐标不驱动图像变形；误差 ±10 原图像素。
- [检查报告](report.json)：23 项通过；[Python](python_tests.txt) 45 项、[Node](node_tests.tap) 43 项通过；[配置同步](config_check.txt)。
- [构建文件 hash](bundle_hashes.json)：不包含构建后新增的本 README 和 closeout.json。

服务提示额度在 2026-09-14 16:23:58 北京时间恢复，未保证届时可用，未设置自动重试或转用 API。当前包冻结为“实际两张/计划四张”的历史状态；后续重画另建版本目录，不覆盖输入、原图、失败记录或测试日志。public 全部 161 文件含 142 PNG 与 v14 一致。

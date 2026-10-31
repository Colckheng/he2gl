# 第十二批：重新生成的右向跑步四帧候选

按用户“修改原图达不到目的就生图”的要求，先以内置 imagegen 生成四个新姿态，再在 2026-09-14 继续时对三个问题做定向生图修正。总计七个生成输出，最终选择四张供继续审查。未修改 public，未对这些新 RGB 输出做脚本抠图。

## 查看结果

- [首轮与修正版四帧并排](correction_comparison.png)：上排为首轮，下排为当前选用小样。
- [2 秒循环对照 GIF](corrected_cycle.gif)：相同中性站姿、相同时钟；两轮新跑步前后对照，不是实战录制。
- [旧跑步与首轮新姿态对照](../right_run_rebuild_raw_review_20260913_v1/raw_pose_strip.png)
- [完整第十二批报告](../../../../docs/SILVERWOLF_TWELFTH_BATCH_REPORT.md)

棋盘格是生图输出中的 RGB 背景，不是真透明。没有偷偷删除它或把它冒充 alpha。当前四张仍不能直接作为游戏纹理使用。

## 当前选择的四张

| 相位 | 原图 | 提示词 | 当前结论 |
| --- | --- | --- | --- |
| 近侧前方承重 contact_a | [修正版](../right_run_corrections_20260914_v1/contact_a/candidate.png) | [局部修正](../right_run_corrections_20260914_v1/contact_a/prompt.md) | 去掉近侧前腿误加蓝圈，保留绑带 |
| 支撑/经过 passing_a | [修正版](../right_run_corrections_20260914_v1/passing_a/candidate.png) | [局部修正](../right_run_corrections_20260914_v1/passing_a/prompt.md) | 去掉蓝圈腿上错误绑带，腿缘/靴口也有轻微重画 |
| 远侧前方承重 contact_b | [首轮保留](../right_run_rebuild_20260913_v1/contact_b/candidate.png) | [生成提示词](../right_run_rebuild_20260913_v1/contact_b/prompt.md) | 近侧绑带腿后摆、银背板手套前摆 |
| 另一侧支撑/经过 passing_b | [修正版](../right_run_corrections_20260914_v1/passing_b/candidate.png) | [摆臂修正](../right_run_corrections_20260914_v1/passing_b/prompt.md) | 近侧手臂已前摆，腿部姿态基本保留 |

四张均为 1254×1254 RGB，visualAccepted=false。它们是可继续修整的四个关键姿态，不是已验收完整跑步。缺少更细的蹬离/腾空过渡，摆臂幅度、脚底接触与任意相位停步仍要动态检查。

## 保留的来源与证据

- [统一造型输入](../right_run_rebuild_20260913_v1/input_identity.png)来自第十一批新中性站姿；没有用旧跑步重画结果当作统一造型基准。
- [首轮四张来源及问题](../right_run_rebuild_20260913_v1/generation_provenance.json)，各姿态目录保留其完整 prompt.md、candidate.png、output_metadata.json。
- [三次局部生图修正来源](../right_run_corrections_20260914_v1/generation_provenance.json)
- [七个原始生成文件、工作区副本、输入与提示词 hash](generation_integrity.json)
- [30 项审查核验与输入 hash](report.json)
- [34 项 Python 测试日志](python_tests.txt) / [43 项 Node 测试日志](node_tests.tap)
- [预览冻结文件清单](bundle_hashes.json)涵盖生成预览时的源副本、GIF、比较图、报告与测试日志；本 README 和随后新增的 generation_integrity.json 不在该清单内。

对照完整画布映射至 768 逻辑单位后按 0.32× 绘制，所有新姿态共用同一中性原点，没有外框拉伸、逐帧自动贴地、身体叠加或脚本重画。每 40 ms 一次采样，总 2 秒；跑步以四个独立姿态各 120 ms 作示意，不代表已验证的实战时序。

复验：`python tools/build_run_correction_review.py --out NEW_DIRECTORY`。它只读输入、生成新审查目录，并重新运行既有 Python/Node 测试，不处理 alpha、不修改运行目录。本批 161 个 public 文件（含 142 张 PNG）与 v14 不变。

## 下一步所需的透明处理范围

待授权的目标仅为上表当前选择的四张（3 张修正版 + 1 张首轮 contact_b），不是七张全部批量处理。沿用逐块人工核对的背景连通遮罩，保留 RGB、保护区、参数和失败日志；不按全图颜色擦除、不直接替换游戏。此前三张站/起/收小样的授权不自动扩到此处。

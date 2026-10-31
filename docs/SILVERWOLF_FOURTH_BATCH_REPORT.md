# 第四批执行报告：右下徒手 run 清晰样板与站姿候选

日期：2026-09-08。阶段 4 已开始，但 idle/run 完整动画仍未验收。

## 已交付

1. **右下徒手 run 取消叠帧重影。** 旧效果是底图 alpha=1，再叠下一帧最高 0.55。现在仅 `run_unarmed + down_right` 的叠加系数为 0；未改六张原图、选帧权重、480 ms 循环、身体程序摆动、其他方向和持械动作。
2. **固定画布三栏对照。** 打开 [对照页](../public/motion-review.html)，或点击 Action Lab 中的 RUN 对照。旧 55%、低 20%、当前 0% 使用同一运行时采样器；可暂停、慢放、逐 1/60 秒步进、拖动相位和比较共用身体摆动。下方展示六张未裁边原图。
3. **60 Hz 离线身体对照视频。** [视频](../references/silverwolf/review/polish_motion_20260908_v7/run_comparison_60hz_offline.mp4)为 1120×440、288 编码帧、4.8 秒、十个完整周期，ffprobe 实测 60/1。所有源截图及逐帧相位保留。它不是实时实机录像，不含武器/战斗，不证明性能，也不代表 60 张独立美术帧。
4. **两版独立中性站姿候选。** 已生成、实际检查并保存提示词、工具输出副本、alpha 与 SHA-256；未将不合格候选放进正式资源。

在 72 ms 对照中，三栏实际叠加分别约 36.5%、13.3%、0%。旧版的头发、面部与腿部出现额外轮廓；降低系数仍有重影，无叠加消除了这一类问题。不过帧间姿态跳动依然存在，不能把“清晰”当成“动画流畅”。

## 素材检查结论

- 六张 run 原图均为 768×768 RGBA，alpha 下边界均为 y=720。顶部、侧边和主要姿态存在变化；统一下边界不能证明左右脚正确落地或无滑步。
- 多数帧为类似抬膝姿态，第 3 帧腿部展开较大；尚不能可靠标定完整交替接触顺序。这批没有臆造左右脚接触标签，也没有用逐帧缩放/裁边来隐藏漂移。
- [站姿 v1](../references/silverwolf/review/idle_candidate_20260908_v1/README.md)：站姿可用于讨论，但输出为 1254×1254 RGB，棋盘格是画进去的背景，透明像素为 0，拒绝接入。
- [站姿 v2](../references/silverwolf/review/idle_candidate_20260908_v2/README.md)：针对背景修正后获得 RGBA，约 78.27% 像素完全透明。但仍是 1254×1254，低 alpha 杂点延伸到主体外；整个画布等比映射到 768 坐标后，主要轮廓顶部约 y=87、可见高度约 639，原 run0 分别约 y=190、530，构图和比例不满足直接接入条件。
- **运行时 idle 仍使用 run 第 0 帧。正式人物/武器 PNG 与第三批快照 hash 完全相同。** 此次生成只是 review 候选，不是已完成 idle 动画。

生成方式：内置 imagegen，没有切换 CLI/API，也没有脚本抠图或修图。最终完整提示词分别保存在 [v1 prompt](../references/silverwolf/review/idle_candidate_20260908_v1/prompt.md) 与 [v2 prompt](../references/silverwolf/review/idle_candidate_20260908_v2/prompt.md)。

## 验证

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 八方向 / 47 动作 | file/HTTP 82 项通过 | [运行报告与可玩快照](../references/silverwolf/review/polish_runtime_20260908_v7/README.md) |
| 战斗事件 | file/HTTP 46 项通过 | [事件报告](../references/silverwolf/review/polish_events_20260908_v7/report.json) |
| 隔离 / 暂停 / 回放 | file/HTTP 46 项通过 | [实验室报告](../references/silverwolf/review/polish_lab_20260908_v7/report.json) |
| 视觉对照与实战接线 | file/HTTP 24 项通过 | [对照报告](../references/silverwolf/review/polish_motion_20260908_v7/report.json) |
| Node 规则 / 时间线 / 回放 / 身体采样 | 21 项通过 | 四个单元测试文件 |
| Python 素材审查 | 6 项通过 | `tools/test/test_audit_package.py` |

合计 **198 项浏览器检查、27 项工具测试通过**，两种协议无浏览器运行异常。新增测试包含：完整循环无叠加、仅指定动作/方向生效、实战与实验室一致、原版选帧/混合公式不变、负相位与循环接缝、审查页暂停与步进。配置生成检查和 game.js 语法检查通过。

专项报告记录运行时输入 hash，均与当前 public 和 v7 冻结文件匹配。运行快照共 163 个文件，SHA-256 校验通过；最终文档结论在采集后补写，快照文档保留当时状态。两协议同一 130 步脚本回放完全一致。[覆盖矩阵](../references/silverwolf/review/polish_coverage_20260908_v7/README.md)仍为 880 格、26 格有实操观测；未完成项目没有因本次采样检查而转为通过。

开发过程中保留 probe1（测试脚本语法错误）与 probe2（24 项通过），未覆盖旧结果；最终依据为本报告的 v7 证据。单元测试初次将四帧/六帧都固定在 72 ms 判断混合，导致夹具断言失败；改为各自第一段末期相位后通过，未为迁就测试改动动画时序。

## 复现与恢复

从项目根目录运行，输出必须是新目录：

```powershell
node tools/build/build_runtime_config.cjs --check
node --test tools/test/test_runtime_rules.cjs tools/test/test_replay_rules.cjs tools/test/test_action_timeline.cjs tools/test/test_body_animation.cjs
node tools/test/test_motion_review_browser.cjs --out references/silverwolf/review/motion_NEW --video
node tools/test/test_action_events_browser.cjs --out references/silverwolf/review/events_NEW
node tools/test/test_action_lab_browser.cjs --out references/silverwolf/review/lab_NEW
node tools/harness/capture_silverwolf_baseline.cjs --out references/silverwolf/review/runtime_NEW --verify
```

移除配置中的 `bodyAnimationProfiles.run_unarmed.down_right` 并重新运行配置生成器，可恢复旧混合；原素材和之前所有审查包保留。Python 审查工具已同步使用徒手 run 方向配置，避免 GIF 仍显示旧混合。新增 alpha 检查工具只读源图片，拒绝覆盖已有输出 JSON。

## 下一步

先得到比例、镜头、画布和边缘都合格的右下中性站姿，再补真实 idle 呼吸/重心帧及 run 交替接触姿态。随后用现有三栏对照检验循环和节奏，再做实机动态验收。持枪手部、遮脸和武器透视继续留在阶段 5；不扩大到其他方向。

brainstorming 技能把本批限定为已批准阶段 4 的小样验证；imagegen 技能要求参考原角色并逐次检查结果，因此两版未达接入条件的候选均被保留在审查区。设计与执行记录见 [本批设计](plans/2026-09-08-idle-run-sample-design.md)。

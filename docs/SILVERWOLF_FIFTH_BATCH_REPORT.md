# 第五批执行报告：右下独立中性待机基准

日期：2026-09-08。已接入一张独立站姿，仅限右下徒手 idle。多帧呼吸、跑停过渡和交替落脚仍待完成。

## 已实现

- 内置 imagegen 继续修正角色站姿，保留 v3/v4 原输出、输入、完整提示词和 alpha 测量。
- v3 的不透明棋盘格拒绝接入；v4 得到真透明图后，根据用户明确同意的限定范围，用脚本清理远离有效轮廓的极淡杂点并统一到 768×768。
- 只删除 2,603 个极淡像素，最大被删 alpha 5/255；保留有效轮廓周围的抗锯齿。整画布等比缩小，不裁切、不平移、不重画、不按轮廓拉伸。
- 实战与 Action Lab 的 `idle_unarmed + down_right` 使用独立单帧站姿，并取消该静态基准的程序摇摆。其他方向和持械 idle 仍保持原样。
- 用声明式原点补偿图片注册位置，同时等量补偿碰撞偏移；不将渲染对象位置写回已推进的物理对象，避免丢失同帧位移。
- 跑步、死亡、冲刺和切换动作恢复原原点/碰撞偏移。原 run PNG 和武器 PNG 未改。
- 对照页增加旧待机、未注册站姿和当前注册站姿的三栏比较，按实际 0.32× 比例展示同一碰撞盒。

## 产物与使用

- [运行站姿 PNG](../public/assets/sprites/silverwolf/idle/silverwolf_idle_down_right_00_v1.png)
- [处理参数、源图 hash 和人工标注](../references/silverwolf/review/idle_prepared_20260908_v1/README.md)
- [v3 最终提示词](../references/silverwolf/review/idle_candidate_20260908_v3/prompt.md) / [v4 最终提示词](../references/silverwolf/review/idle_candidate_20260908_v4/prompt.md)
- [同条件对照页](../public/motion-review.html)，下半页是本批站姿比较。

在 Action Lab 选择 `idle_unarmed`、`down_right` 后播放；或实战按 X 收起武器，向右下移动后停下。新站姿不代表多帧待机完成。

## 最终验证

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 八方向 / 47 动作完整回归 | file/HTTP 82 项通过，38 张运行纹理加载正常 | [运行报告与冻结快照](../references/silverwolf/review/polish_runtime_20260908_v8/README.md) |
| 战斗事件 | file/HTTP 46 项通过 | [事件报告](../references/silverwolf/review/polish_events_20260908_v8/report.json) |
| 实验室隔离 / 暂停 / 回放 | file/HTTP 46 项通过 | [实验室报告](../references/silverwolf/review/polish_lab_20260908_v8/report.json) |
| idle/run 对照、原点及真实键盘移动后待机 | file/HTTP 44 项通过 | [专项报告与截图](../references/silverwolf/review/polish_motion_20260908_v8/README.md) |
| Node 规则 / 事件 / 回放 / 身体采样和注册 | 24 项通过 | 四个单元测试文件 |
| Python 审查工具 / 限定图片准备 | 6 + 4 项通过 | `test_audit_package.py`、`test_prepare_idle_sprite.py` |

合计 **218 项浏览器检查、34 项工具测试通过**；两种协议无浏览器运行异常。配置生成一致性与 game.js 语法检查通过。三个专项的运行输入 hash 与当前 public 和冻结 v8 文件匹配；169 个快照文件 SHA-256 校验通过。最终文字记录在采集后补写，快照中的文档保留采集时状态。

两种协议的 130 步固定回放一致。原有所有 public PNG 与 v7 快照 hash 一致，仅新增独立站姿一张。覆盖矩阵仍为 [880 格、26 格有实操观测](../references/silverwolf/review/polish_coverage_20260908_v8/README.md)；其中只有右下徒手 idle 一格的素材来源变为独立单帧基准，视觉状态仍为 pending。

保留开发阶段 idle_probe1/2/3。probe2 的键盘夹具先后松开 D/S，在两次命令之间产生了一帧“只按 S”，所以最终朝向变成 down；改为同批发送双键松开后通过，没有修改游戏朝向规则。另核对本地 Phaser 实现：物理半宽使用 Math.floor，静止时物理 center 与显示锚点会有约 0.6px 的差值，真实输入检查使用小于 1px 的容差；原点补偿公式及反复切图几何保持不变另有精确测试。

本批是单帧静态基准，只输出站姿截图，不新增待机动画录像。第四批的 60 Hz 离线跑步视频不包含本次站姿。

## 复现

从项目根目录运行，输出目录必须是新目录：

```powershell
node tools/build/build_runtime_config.cjs --check
node --test tools/test/test_runtime_rules.cjs tools/test/test_replay_rules.cjs tools/test/test_action_timeline.cjs tools/test/test_body_animation.cjs
python tools/test/test_audit_package.py
python tools/test/test_prepare_idle_sprite.py
node tools/test/test_motion_review_browser.cjs --out references/silverwolf/review/motion_NEW
node tools/test/test_action_events_browser.cjs --out references/silverwolf/review/events_NEW
node tools/test/test_action_lab_browser.cjs --out references/silverwolf/review/lab_NEW
node tools/harness/capture_silverwolf_baseline.cjs --out references/silverwolf/review/runtime_NEW --verify
```

Python 需要 Pillow。本轮实际使用 Codex 配置的 Python 运行时；图片处理脚本只接受已有真透明 RGBA，不对不透明棋盘格做算法抠图。

## 视觉结论与边界

上一批报告记录的外框差异是真实数据，但不能只凭站姿比跑姿更高就证明骨架比例失真。本批增加头部轮廓、领口/躯干和鞋底人工比较，保留姿态造成的自然差异，不靠缩放拉齐外框。

当前版本已经有独立、双脚下落的中性站姿，可作为后续制作基准。头部轮廓略窄、局部线条和服饰细节仍需统一；跑姿前倾与站姿直立之间尚无过渡关键帧。`visualAccepted` 仍为 false。阶段 4 不标为完成。

配置中的 x 原点从 384/768 改为 465/768，是根据鞋底中心的人工注册；碰撞偏移同步 +81 源像素，碰撞宽高沿用 110×130。原图本身不移动。清空该静态姿态配置并重新生成运行配置即可回退到原跑姿首帧待机。

技能影响：brainstorming 将本批限定为原规划的单帧站姿基准；imagegen 保持身份参考并逐版检查。只有在用户明确授权后才执行有限脚本清理，未切换 CLI/API 或进行脚本重绘。执行设计见 [第五批设计](plans/2026-09-08-neutral-idle-base-design.md)。

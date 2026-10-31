# 第七批执行报告：Action Lab 实际位移预览

开始：2026-09-08；实现与最终回归：2026-09-10；归档复核及报告完成：2026-09-12。

## 结果与入口

Action Lab 已支持原地/实际位移双模式、回起点、起点标记、限长轨迹、累计路程与相对位移读数，并接入暂停、慢放、STEP 和固定动作脚本回放。本批 280 项浏览器检查、49 项工具测试通过。

这是独立实验室中的世界坐标直线预览，不是完整实战物理或任意键鼠输入回放。实战移动参数、动作时长、碰撞规则及人物/武器 PNG 没有改变；没有新增美术完成项。阶段 2、3、4 均保持未完成。

- [当前试玩入口](../public/index.html)
- [冻结可玩版本 v11](../references/silverwolf/review/polish_runtime_20260910_v11/snapshot/public/index.html)
- [位移暂停截图：file](../references/silverwolf/review/polish_travel_20260910_v10/file_travel_paused.png) / [HTTP](../references/silverwolf/review/polish_travel_20260910_v10/http_travel_paused.png)
- [设计与范围](plans/2026-09-08-lab-displacement-design.md)

使用：左下选择动作并按 PLAY，切换到“实际位移”；用 PAUSE/RESUME 暂停继续，STEP 逐步查看，“回起点”重新检查，LIVE 返回实战。在 LIVE 中选择位移模式只改变下次预览偏好，不移动实战角色。

## 位移和状态约定

纯规则模块 `public/lab-motion.js` 读取现有配置，模型标识为 `lab-linear-v1`。实验室 Arcade 世界仍暂停，由模拟时间显式推进角色坐标；角色、武器挂点、阴影、攻击采样随世界坐标更新，相机直接居中。

| 动作范围 | 规则 | 未碰到边界时的结果 |
| --- | --- | --- |
| 四种 run、两种 shoot_run | 315 世界像素/模拟秒 | 1 秒走 315，八方向等速 |
| dash | 860 世界像素/模拟秒，最多 250ms | 215 世界像素 |
| melee_dash_slash | 860 世界像素/模拟秒，最多 420ms | 361.2 世界像素 |
| 其余登记动作 | 不额外赋予位移 | 保持位置 |

- 普通播放按倍率推进模拟时间与距离；0.25 倍速播放 1 秒对应 78.75 世界像素。STEP 始终推进 1/60 模拟秒，不再乘倍率，跑步一步为 5.25 世界像素。
- 非循环冲刺到动作结束便停止移动并保持最终身体相位，不继续产生新的冲刺残影；既有特效仍可完成消退。暂停冻结相机、身体、子弹、特效及位移。
- 普通切动作、切方向保留当前位置和路径，支持观察跑—停、冲刺—停。实验室内切换模式或按“回起点”，会回到 `(1300, 900)`，清除路程、轨迹和当前动作子弹/特效，重开当前动作、停止 AUTO，并保留暂停状态。训练靶生命与命中计数不重置。
- 路径保留最近 240 点，超出时显示截断状态；累计路程不截断。起点与轨迹画在现有阴影平面（角色 y + 48），不是检测得到的脚底接触点。
- 边界由原始 `bodyCollider`、`origin`、`playerScale` 与世界尺寸计算。角色锚点名义范围为 x `[17.6, 2582.4]`、y `[31.872, 1790.272]`。到直线路径上第一个世界边界即停止，不滑边、不环绕、不暗中复位；转向离开边界可以继续走。
- 不模拟障碍碰撞、程序体型摆动造成的物理边界变化、侧移/独立瞄准输入或连续碰撞扫掠。这些数值不能直接当作实战物理验收结果。

## 事件、回放与隔离

大时间步跨越攻击事件时，实验室临时使用该事件 `phaseMs` 对应的沿途位置计算武器挂点和攻击，之后恢复帧末位置。专项用一次跨过突进斩的粗步验证：200ms 事件从 x=1472 采样，而非错误地从 x=1661.2 的冲刺终点结算；同一靶仍只命中一次。这没有新增连续扫掠判定。

版本 1 动作脚本新增可选 `motionMode: "in_place" | "travel"`。省略始终是原地，不受界面上次选择影响；非法模式在场景发生变更前拒绝。导出包含解析后的模式、`movementModel: "lab-linear-v1"`，每步含路程、位移、起点和边界状态。REPLAY 按当前模式执行内置脚本；EXPORT JSON 导出最近一次回放记录，而不是当前预览状态或视频。

```js
window.silverWolfActionDemo.replay({
  version: 1,
  seed: 7427,
  motionMode: "travel",
  steps: [
    { actionId: "run_unarmed", direction: "right", frames: 60 },
    { actionId: "dash", direction: "down_right", frames: 30 },
    { actionId: "idle_unarmed", direction: "down_right", frames: 30 }
  ]
});
```

该脚本产生 120 个固定 1/60 秒样本，累计路程 530 世界像素；file 与 HTTP 的完整 JSON 相同。原有 130 步脚本在两协议下也一致。这是同版本、固定动作/方向的确定性回放，不是任意键鼠录制。

新增 API：`setMotionMode()`、`resetPosition()`、`getMotion()`。LIVE 中复位返回 false，位移读数返回 null。进入/退出、重复进入和实战场景重启均已验证；未完成的实战蓄力、子弹、特效、相机和位置不会被实验室位移或复位改写。

## 测试与版本证据

所有浏览器组均包含 file 与 HTTP，两种协议未记录运行错误。

| 本批检查 | 通过数 | 证据 |
| --- | ---: | --- |
| 完整运行基线 | 82 / 82 | [v11 基线](../references/silverwolf/review/polish_runtime_20260910_v11/README.md) |
| 新增位移专项 | 62 / 62 | [travel v10](../references/silverwolf/review/polish_travel_20260910_v10/report.json) |
| 共享事件专项 | 46 / 46 | [events v10](../references/silverwolf/review/polish_events_20260910_v10/report.json) |
| 原实验室专项 | 46 / 46 | [lab v10](../references/silverwolf/review/polish_lab_20260910_v10/report.json) |
| 右下 idle/run 专项 | 44 / 44 | [motion v10](../references/silverwolf/review/polish_motion_20260910_v10/report.json) |
| 浏览器合计 | **280 / 280** | 不累计之前批次的通过数 |
| Node 工具/纯规则 | 33 / 33 | 运行规则 5、回放 5、时间线 8、身体采样 7、位移 8 |
| Python 工具 | 16 / 16 | 资产审查 6、限定站姿处理 4、候选审查包 6 |
| 工具合计 | **49 / 49** | 配置生成一致性与 JS 语法检查另行通过 |

位移专项覆盖八方向速度、慢放/单步、有限动作结束、暂停、边界、限长轨迹、沿途攻击事件、挂点/阴影/子弹、LIVE 隔离、复位语义、回放兼容、真实帧推进、重复监听及场景重启。

四组专项实际运行源是 v10 快照的 public，未声称重新在 v11 上运行。v10 与最终 v11 的 public 字节完全相同，v11 仅调整基线测试等待方式及归档文档/工具；四组 `sourceHashes` 已与 v11 快照及当前 public 逐项复核。09-12 归档时再次确认：

- [v11 校验清单](../references/silverwolf/review/polish_runtime_20260910_v11/snapshot_manifest.json) 的 181 个快照文件 SHA-256 一致。
- 当前 124 个 public 文件与 v11 冻结版本完全一致；快照文档保留采集时状态，本完成报告及总体规划在工作区另行更新，没有回写冻结文档。
- public 的全部 106 张 PNG 与第五批 v8 一致，其中包含未加载的历史素材；实际运行仍加载 38 张纹理：34 张 run、3 张武器、1 张独立静态 idle。
- [本次覆盖矩阵](../references/silverwolf/review/polish_coverage_20260912_v11/README.md) 仍为 880 格、26 格真实输入观测，全部完整视觉验收为 pending。实验室脚本检查不冒充新的实战覆盖单元格。
- 规格 50 项、运行登记 47 项；`melee_recover`、`dash_armed_primary`、`dash_armed_secondary` 仍未登记。

v11 包含实战八方向 VFR 录像：file 采集均值约 21.9fps、HTTP 约 21.7fps。它们不是新的 60fps 位移动画审查或用户设备性能验收。位移专项交付截图、数值断言和 JSON，没有声称生成专门的 60fps 位移视频。

## 测试中发现并修正的问题

### 暂停后的相机仍会取整

最初位移探针中，人物与业务状态均已冻结，但暂停后相机 x 仍从约 676.1411 变为 676（file），从约 677.9309 变为 677（HTTP）。检查本地 Phaser 实现确认：`stopFollow()` 不会关闭 `roundPixels`，渲染预处理仍会对滚动坐标取整。

修正为只在实验室关闭相机像素取整并直接居中；实战原有跟随、缓动、取整均保留。失败的 probe1/probe2、后续 probe3/probe4 与最终 v10 资料全部保留，没有覆盖失败证据。

### 基线不能把墙钟等待当作动作模拟时长

第一次完整 v10 基线中，file 协议两项失败：复活检查时动作仍受保护，随后的切手枪输入因此被拒绝。浏览器并行负载下，Phaser 的帧间隔平滑/限制使固定墙钟等待不保证模拟时间已走完；这不能直接判成复活规则错误。

只调整 `tools/harness/capture_silverwolf_baseline.cjs`：增加模拟时间/锁定已用时间证据，先等待可观测的复活完成、切枪就绪，再输入下一操作；每次最多等待 5 秒，超时仍失败。没有缩短动作、去掉保护锁或放宽事件时间断言。独立重采 v11 后 82 项全部通过；事件专项另有 46 项精确时序验证。原 v10 的失败基线保留。

## 复验入口与后续

在项目根目录执行；所有输出必须使用新的不存在目录，工具拒绝覆盖已有审查资料。

```powershell
node tools/build/build_runtime_config.cjs --check
node --test tools/test/test_runtime_rules.cjs tools/test/test_replay_rules.cjs tools/test/test_action_timeline.cjs tools/test/test_body_animation.cjs tools/test/test_lab_motion.cjs
python tools/test/test_audit_package.py
python tools/test/test_prepare_idle_sprite.py
python tools/test/test_idle_pose_review.py
node tools/test/test_lab_motion_browser.cjs --public-dir references/silverwolf/review/polish_runtime_20260910_v11/snapshot/public --out NEW_TRAVEL_DIRECTORY
node tools/test/test_action_events_browser.cjs --out NEW_EVENTS_DIRECTORY
node tools/test/test_action_lab_browser.cjs --out NEW_LAB_DIRECTORY
node tools/test/test_motion_review_browser.cjs --out NEW_MOTION_DIRECTORY
node tools/harness/capture_silverwolf_baseline.cjs --out NEW_BASELINE_DIRECTORY --verify
```

Python 环境需要 Pillow；本批使用桌面捆绑的 Python 运行时。浏览器脚本使用本地隔离 Chrome；视频基线需要 ffmpeg/ffprobe。

本批使用 brainstorming 核对已批准范围，因而保留原地模式，把名义位移限制在独立实验室，没有混入实战物理重写或美术扩张。writing-plans 当前不可用，使用已保存的执行清单；工作区无 Git 元数据，用新版本快照及 hash 保存证据。本批未生图，也未执行图片清理。

下一批优先补阶段 2/3 的组合输入、状态约束与可复现回放，先覆盖按住射击切枪、换弹中受击、死亡后的输入等连续场景。独立移动/瞄准记录、完整游戏并排对比与完整行为目录仍待推进。阶段 4 的呼吸、回落、跑停过渡及脚步接触姿态尚未完成；不合格呼吸候选继续拒绝接入。阶段 5 的持枪手臂、遮罩和方向透视也尚未验收。

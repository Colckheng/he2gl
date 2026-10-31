# 银狼打磨：第三批执行报告

日期：2026-09-06  
范围：阶段 2/3 的动作完成、取消、配置事件和近战有效判定；不代表完整战斗系统或美术验收完成。

## 本批变化

- 新增纯时间线 `public/action-timeline.js`，每次动作分配独立实例，记录已执行事件、命中过的目标和完成/取消状态。实战锁定动作与实验室共用它。
- 动作请求先结算到当前模拟时刻：到期时先完成再进入新动作；提前被高优先级动作打断时只取消一次，后续不再补发事件。
- 蓄力在配置的 800ms 发射；在结束帧先更新原动作武器的挂点，再生成子弹，之后才处理切换。新子弹仅推进出生后的时间。
- 死亡动作在 900ms 结束其锁，但维持死亡状态；复活在 720ms 恢复生命和控制。活着时不能用复活键重复回血，实验室仍可查看复活动作。
- F 和持刀按住射击统一通过动作入口；未被接受的 F 不推进连击序号。每刀每个训练靶最多命中一次，有效期内新进入范围的其他靶子仍可受击。
- 刀光使用同一有效窗，启动和收招阶段不判定命中。取消挥击时立即停止刀光和未来判定。
- 事件日志最多保留 256 条，包含实例、类型、计划/实际处理时间及命中对象或发射坐标。回放导出增加事件尾部、总数与截断标记，不会把截断日志称为完整历史。
- 从实际截图发现固定步长回放会抬高旧 HUD 的更新频率读数，已将 FPS 采样移至 Phaser 的真实渲染回调；逻辑采样不再更新 FPS，场景退出时移除监听。该读数仍不能替代规定设备的性能验收。

## 时间配置

这些是工程起始参数，后续将随动作美术样板校准，不是最终战斗手感验收值。

| 动作 | 总时长 | 有效事件/窗口 |
| --- | --- | --- |
| charged_shot_primary | 800ms | 800ms 发射 |
| revive | 720ms | 720ms 复活 |
| melee_slash_1 | 310ms | [90, 190)ms |
| melee_slash_2 | 350ms | [100, 220)ms |
| melee_dash_slash | 420ms | [120, 280)ms |

事件和窗口写在唯一配置 `public/assets/data/silverwolf_runtime_v1.json`；生成器检查未知/重复事件、超出周期、无效窗口和不支持的循环事件，兼容清单同步导出时间配置。

## 验证方法

- Node 纯逻辑：到期前/到期/跨大帧、取消互斥、死亡和复活、半开有效窗、暂停与时钟回退、整窗跨越、每实例目标去重、循环预览、非法配置。
- 浏览器事件专项：用真实场景的固定模拟时钟和训练靶夹具检验副作用，覆盖 file/HTTP；不以墙钟等待代替精确相位检查，也不将固定钟测试称为任意实战输入录制。
- 保留真实键鼠的八方向/47 动作回归，以及第二批的预览隔离、重启、焦点和回放回归。
- 每份专项报告保存被测源码和测试脚本 hash、事件明细、失败证据；版本快照只新增，不覆盖历史记录。

## 最终验证结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 八方向 / 47 动作完整回归 | file/HTTP 共 82 项通过 | [完整回归与可玩快照](../references/silverwolf/review/polish_runtime_20260906_v6/README.md) |
| 事件专项 | file/HTTP 共 46 项通过 | [事件报告](../references/silverwolf/review/polish_events_20260906_v6/report.json) |
| 预览隔离 / 回放 / FPS 回调 | file/HTTP 共 46 项通过 | [实验室报告](../references/silverwolf/review/polish_lab_20260906_v6/report.json) |
| Node 规则 / 回放 / 时间线 / 配置 | 17 项通过 | 三个 `test_*.cjs` 单元测试文件 |
| Python 素材审查工具 | 5 项通过 | `test_audit_package.py` |
| 配置生成与 JS 语法 | 通过 | 生成器 `--check`、`node --check` |

合计 **174 项浏览器检查、22 项工具测试通过**，两种协议均无浏览器运行异常。事件/实验室专项都针对同一不可变 v6 快照，报告内附运行代码和测试脚本 hash，并保留本次测试脚本副本。中间的 probe/v5 记录仍保留；最终验收依据为本节的 v6 报告。

固定脚本每次导出 130 步；重复执行一致，file/HTTP 的状态与事件记录也完全一致。当前 [覆盖矩阵](../references/silverwolf/review/polish_coverage_20260906_v6/README.md) 仍为 880 格，其中 26 格有实操输入观测，其余不冒充完整验收。

快照共 156 个文件，SHA-256 全部校验一致。报告所列运行入口/逻辑文件 hash 与当前代码一致；最终验收说明在快照完成后补写，快照中的文档保留采集当时状态。

## 使用

浏览器控制台查看当前场景的最近事件：

```js
window.silverWolfActionDemo.getEvents();
```

每条事件带有 `instanceId`、`actionId`、`type`、`phaseMs`、`at`、`processedAt`；其中 `at` 是计划模拟时刻，`processedAt` 是实际处理帧的模拟时刻。`hit` 另带 `targetId`；`fire` 带原武器 ID、方向、枪口和发射向量。

从项目根目录复现，输出目录必须为新目录：

```powershell
node tools/build/build_runtime_config.cjs --check
node --test tools/test/test_runtime_rules.cjs tools/test/test_replay_rules.cjs tools/test/test_action_timeline.cjs
node tools/test/test_action_events_browser.cjs --out references/silverwolf/review/events_NEW_VERSION
node tools/test/test_action_lab_browser.cjs --out references/silverwolf/review/lab_NEW_VERSION
node tools/harness/capture_silverwolf_baseline.cjs --out references/silverwolf/review/runtime_NEW_VERSION --verify
```

## 边界与下一步

- 跨越整个挥击窗的大帧会补一次窗口内采样；没有实现移动目标连续轨迹的碰撞扫描。普通子弹仍为离散碰撞，不能据此宣称高速碰撞已经完全解决。
- 普通连射仍沿用已有射速计时；本批统一的是锁定动作/预览的生命周期与配置事件，没有新增弹匣或改变弹药规则。
- 技能阶段自动衔接、交互结果、击退实际位移、任意实战输入回放、位移预览与新旧并排比较仍未完成。
- 三个未登记规格动作依然待后续补齐；人物和武器美术素材未改动，持枪遮脸、透视与跑步混合重影仍待处理。
- 下一批开始右下 idle/run 样板的同相位视觉审查，校准接触帧与混合效果；后续美术变化再反向校准挥击时机。

设计记录见 [本批设计与执行清单](plans/2026-09-06-action-events-design.md)。brainstorming 技能帮助明确范围与方案取舍：选择共享纯时间线，不扩大为完整战斗框架重构。

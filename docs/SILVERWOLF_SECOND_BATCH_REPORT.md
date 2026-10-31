# 银狼打磨：第二批执行报告

日期：2026-09-06  
范围：阶段 2/3 的预览隔离、暂停一致性、固定动作脚本回放。不是整个项目完成或美术验收。

## 本批交付

- **独立预览场景**：实战仍为 `combat-preview`，实验室使用 `action-lab`，两者共享纹理、动作定义和角色代码，但不共享角色、靶子、子弹、特效或随机状态。预览开始时暂停实战，LIVE 继续原现场。
- **一致的模拟时间**：业务计时不再依赖跨场景暂停仍增长的绝对时间。进行中的装填、蓄力、冲刺和复活保留剩余时间；靶子受击缩放和残影从独立 tween 改为随模拟时间更新。
- **面板生命周期**：DOM 监听集中在 `public/action-lab.js`，使用统一解绑；方向选项在重建前清空。退出时清理面板按键，防止延迟换弹/死亡/切枪。
- **固定动作脚本回放**：REPLAY 执行默认脚本，以 1000/60 ms 固定步长计算并停在末尾；EXPORT JSON 导出脚本与逐步角色、枪口、弹道、靶子、特效状态。随机源独立、固定种子，输入校验发生在改变场景之前。
- **浏览器专项回归**：新增 `tools/test/test_action_lab_browser.cjs`，记录源码 hash、测试脚本 hash、失败详情、暂停截图及回放 JSON；拒绝覆盖历史目录。

## 验证结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| Action Lab 专项 | file/HTTP 共 42 项通过，无浏览器错误 | [专项报告](../references/silverwolf/review/polish_lab_20260906_v4/report.json) |
| 固定回放 | 每次 130 步；重复执行完全一致，file/HTTP 记录也完全一致 | [file 回放](../references/silverwolf/review/polish_lab_20260906_v4/file_replay.json)、[HTTP 回放](../references/silverwolf/review/polish_lab_20260906_v4/http_replay.json) |
| Node 规则/配置/回放 | 9 项通过 | `node --test tools/test/test_runtime_rules.cjs tools/test/test_replay_rules.cjs` |
| Python 审查工具 | 5 项通过 | `python -m unittest discover -s tools -p test_audit_package.py -v` |
| 配置生成一致性 | 通过 | `node tools/build/build_runtime_config.cjs --check` |
| 八方向与 47 动作完整回归 | file/HTTP 共 82 项全部通过，无浏览器错误 | [新版快照与回归](../references/silverwolf/review/polish_runtime_20260906_v4/README.md) |

专项验证包含实战子弹/特效/镜头/动作时钟冻结、预览可命中自己的靶、LIVE 即时恢复、暂停后无漂移、16.667ms 单步、死亡/复活隔离、装填/冲刺恢复、12 次进出、3 次实战场景重启、按钮只绑定一次、焦点键不泄漏及慢速 AUTO。

本轮合计 124 项浏览器检查和 14 项工具测试通过；这是上述范围的自动检查结果，不代表所有动作已完成或视觉验收通过。

最终运行快照的 150 个文件 SHA-256 全部校验一致；专项测试的六个运行入口/逻辑文件 hash 与最终完整回归快照一致。最新 [动作覆盖矩阵](../references/silverwolf/review/polish_coverage_20260906_v4/README.md) 继续区分实际输入观测与未测试、待视觉验收项。

专项运行针对不可变 `polish_runtime_20260906_v3/snapshot/public`；六个运行入口/逻辑文件的 SHA-256 与当前版本一致。后续完整回归只调整测试等待和瞄准方式，没有更改对应运行代码。快照保留采集时的文档版本，本报告是后续验收结论。

## 复测过程中的问题

1. 首次沙箱内 Chrome 的 CDP 连接立即关闭，未产生有效检查；使用获准的隔离无头浏览器后正常。没有使用个人浏览器配置。
2. 刚生成特效就暂停时，首次暂停帧仍会提交显示变化。已修复为暂停前零时间提交姿态，并禁止零时间更新特效寿命/透明度；专项验证通过。
3. 焦点测试首次写错步枪 ID（`quantum_rifle`，实际为 `compact_rifle`），已修正测试，保留原失败报告。
4. 两个浏览器同时录制时，固定等待 900ms 不足以保证模拟中的蓄力结束；改为在有上限的等待中检查实际动作状态，未放宽断言。
5. 面板新增回放控件后，旧八方向测试的左下鼠标坐标落在面板按钮上。测试现在确认目标点确实属于画布，再沿同方向选择无遮挡距离；没有绕过面板输入隔离。

上述中间记录均保留于带 `probe` 或早期版本号的目录；不能把它们当作最终通过记录。

## 使用与复现

打开 `public/index.html`，选择动作和方向后 PLAY；PAUSE/STEP 控制实验室时间。LIVE 返回现场；移动/射击也会退出实验室，动作快捷键在实验室中不触发实战。

自定义动作脚本（浏览器控制台）：

```js
window.silverWolfActionDemo.replay({
  version: 1,
  seed: 7427,
  steps: [
    { actionId: "run_unarmed", direction: "down_right", frames: 60 },
    { actionId: "shoot_run_primary", direction: "right", frames: 60 },
  ],
});
```

最多 100 段、总计 3600 步。按动作段切换预览，段与段之间清理子弹/特效；它验证固定动作脚本及可重复状态，不模拟任意真实按键、动作打断或完整实战轨迹。导出的 samples 是逻辑采样，不是录制的视频帧。

从项目根目录复现，输出目录必须尚不存在：

```powershell
node tools/build/build_runtime_config.cjs --check
node --test tools/test/test_runtime_rules.cjs tools/test/test_replay_rules.cjs
node tools/test/test_action_lab_browser.cjs --out references/silverwolf/review/lab_NEW_VERSION
node tools/harness/capture_silverwolf_baseline.cjs --out references/silverwolf/review/runtime_NEW_VERSION --verify
```

本机系统 `python` 启动入口不可用，实际 Python 测试改用 Codex 提供的独立 Python 运行时执行，5 项通过，没有修改系统安装。

## 未完成与下一批

- 完成/取消事件仍未完全集中；到期帧有新输入时的先后顺序，以及死亡锁的结束生命周期需专门修正。
- 近战命中仍沿用已有完成时刻判定，尚未改为有效挥击时间段；蓄力结束转向时的事件/挂点更新顺序也待统一。
- 预览仍是原地动作展示；实际位移模式、实战组合输入录制和新旧并排比较未完成。
- 本批未更换身体关键帧或武器图。持枪遮脸、透视、手臂姿态和跑步混合重影仍是后续美术工作。
- 无头浏览器结果和导出采样不等于真实设备性能或 60fps 视频验收；阶段 2/3 继续保持未完全验收状态。

下一批先完成事件边界与中断规则，再进入右下 idle/run 样板和相同相位的视觉对比。

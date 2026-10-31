# 训练场环境样板续接与修复

日期：2026-10-15。

## 续接基线

10月2日已存在训练场环境实现、Blender模块、三处固定靶和专项脚本；主路线及状态文档仍停留在10月1日。本批保留既有实现并完成失败项修复，没有重建角色或场景资源。当前目录没有Git元数据，修改前的game.js和专项脚本保存在`references/environment/training_v1/repair_20261015_before/`。

## 问题与修复

旧review_v2记录的`Cannot read properties of null (reading 'drawImage')`在本批file/HTTP两入口均复现。退出动作实验室后，Phaser销毁其Text对象，但停止的Scene仍保留actionLabel等字段；全局resizeDisplay遍历到这些引用，在显示密度变化时调用setResolution，触发已销毁画布访问。

resizeDisplay现在先检查Text仍属于场景且仍持有帧源。暂停中的实战场景仍正常更新文字密度。专项新增退出实验室后DPR 2、重新进入后DPR 1.25、再次退出回到DPR 1及继续键盘移动的检查。

## 验证

| 检查 | 本次结果 | 证据 |
| --- | --- | --- |
| 修复前训练场 | 32项中两入口均在浏览器错误检查失败 | [原始失败报告](../references/environment/training_v1/review_20261015/report.json) |
| 修复后训练场 | 38项通过，file/HTTP各19项，无捕获浏览器错误 | [报告](../references/environment/training_v1/review_20261015_fixed/report.json) |
| 正式任务回归 | 16项通过，file/HTTP各8项 | [报告](../references/silverwolf/review/mission_20261015_environment_fix/report.json) |
| Node规则与资源 | 54项通过，0失败 | 执行命令见下方；结果记录于本次任务工具输出 |

```powershell
node tools/test/test_training_environment_browser.cjs references/environment/training_v1/review_20261015_fixed
node tools/test/test_3d_mission_browser.cjs references/silverwolf/review/mission_20261015_environment_fix
node --test tools/test/test_character_3d.cjs tools/test/test_runtime_rules.cjs tools/test/test_aim_input.cjs tools/test/test_combat_feedback.cjs
```

浏览器脚本拒绝覆盖已有证据，复验需换新输出目录。检查使用项目现有headless Chromium/CDP工具、真实键鼠输入，并明确记录位置、目标及预载夹具。覆盖模块加载、脚底碰撞、冲刺防穿透、绕障、前后遮挡、掩体挡弹、枪口预检查、固定靶复位、实验室隔离及显示密度；正式任务覆盖移动、射击、冲刺、碰撞、死亡与重开。浏览器密度模拟不等于物理显示器切换或完整设备认证。

已查看[当前训练场截图](../references/environment/training_v1/review_20261015_fixed/http_initial.png)，场景包含地板、墙体、掩体、控制台和固定靶。此次没有把场景视觉标为最终美术验收。

## 后续范围

完整训练场仍未交付：没有三模式选择、60秒挑战、无人机对练、完整训练暂停/重试和每轮结算。训练与正式任务仍存在冲刺方向/冷却及弹体寿命差异，不能据环境检查宣称战斗规则已经统一。

下一批按[训练场方案](plans/2026-10-01-training-ground-plan.md)第一阶段推进共享战斗规则和训练生命周期，将M1-07动作优先级与取消规则纳入；随后完成挑战、统计和对练。保留本批环境与正式任务回归。

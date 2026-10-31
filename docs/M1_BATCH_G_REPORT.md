# 批次G：60秒射击挑战

日期：2026-10-15。基于批次F自由练习闭环，完成训练场计时模式。具体玩法和截止规则见[挑战规则](plans/2026-10-15-training-challenge.md)。

## 已交付

- 在自由练习和60秒挑战之间切换，挑战有规则说明、开始按钮和3秒准备倒计时。
- 固定步枪、三处固定靶，每靶3点生命，击破900ms后原位恢复；挑战关闭换枪、近战和演示快捷键，保留移动、瞄准、射击及冲刺。
- 准备与挑战均可暂停／继续，失焦保持既有自动暂停；60秒截止冻结世界和分数，手动／实验室中止与正常完成分别显示。
- 重试回到说明页并恢复相同初始条件；返回自由练习恢复演示控制。
- 展示剩余时间、发射、命中、命中率和击破；不保存历史最佳成绩。

## 持续射击暴露的计分缺陷

首次完整运行虽通过原38项断言，但查看结果发现file入口76次命中却记了66次击破，违反每靶3点生命。旧条件只判断`respawnAt > simulationTime`；当复位时间已到、同帧尚未执行updateTargets时，弹体先击中了0生命靶子，再次记击破并推迟复位。

现在只要靶子仍带复位标记或生命不大于0，就不参与命中；由updateTargets恢复3点生命并清除标记后才重新接受攻击。修复同时适用于自由练习。新增纯逻辑边界复现及完整挑战的「每次击破至少3次命中、靶子生命不为负」检查。

首次报告和截图保留在`challenge_20261015_v1`，其空失败数组不构成正确计分验收；最终采用v2证据。

## 本次结果

| 范围 | 结果 | 证据 |
| --- | --- | --- |
| 完整60秒挑战 | file/HTTP各20项，共40项通过 | [最终报告](../references/environment/training_v1/challenge_20261015_v2/report.json) |
| 自由练习与动作回归 | 46项通过 | [报告](../references/environment/training_v1/challenge_free_regression_20261015_v2/report.json) |
| 环境、掩体与显示回归 | 38项通过 | [报告](../references/environment/training_v1/challenge_environment_20261015_v2/report.json) |
| 正式任务回归 | 16项通过 | [报告](../references/silverwolf/review/mission_20261015_challenge/report.json) |
| Node规则、资源、反馈与时间线 | 68项通过 | [日志](../references/environment/training_v1/challenge_unit_20261015_v2.log) |

共140项浏览器检查、68项Node检查通过。正式任务验证后仅修改训练场靶子复位门控与新增测试，正式任务运行文件未变；未重复运行无关的正式任务发射专项。

挑战专项使用真实CDP键鼠操作，没有位置、目标、时钟修改或加速夹具。两个入口都实际运行了完整60秒模拟时间；含暂停的实测墙钟约60.572秒和60.536秒（不含开始前准备倒计时）。file结果490发／165次命中／55次击破；HTTP结果499发／168次命中／56次击破。帧调度会影响持续按住时的发射数，相同初始条件不等于逐帧完全相同结果。

截止前观察到飞行弹体，HTTP最后观测为59,998.09ms；结束后继续等待、按射击和冲刺，成绩、位置、靶子与弹体状态不再改变。暂停／恢复、倒计时暂停、重试、演示键限制、实验室中止和返回自由练习均已检查。最终准备页、进行中和结算截图位于最终报告同目录，已查看准备页及结算画面。

## 复验与保全

```powershell
node tools/test/test_training_challenge_browser.cjs references/environment/training_v1/challenge_NEW
node tools/test/test_training_session_browser.cjs references/environment/training_v1/challenge_free_NEW
node tools/test/test_training_environment_browser.cjs references/environment/training_v1/challenge_environment_NEW
node tools/test/test_3d_mission_browser.cjs references/silverwolf/review/mission_challenge_NEW
node --test tools/test/test_training_session.cjs tools/test/test_runtime_rules.cjs tools/test/test_aim_input.cjs tools/test/test_combat_feedback.cjs tools/test/test_character_3d.cjs tools/test/test_action_timeline.cjs
```

使用新输出目录，脚本不会覆盖现有证据。修改前文件在`references/environment/training_v1/challenge_20261015_before/`，最终文件指纹在`challenge_final_20261015_hashes.json`。项目目录没有Git元数据，未创建Git提交。

## 仍未完成

无人机对练、移动靶、难度／辅助设置、个人最佳、完整新玩家体验和M2单关节奏验收仍未完成。当前是桌面键鼠验证，不代表移动触控或全部设备性能认证。下一批复用正式任务的无人机预警、弹体和伤害能力，完成受控对练、结果及重试。

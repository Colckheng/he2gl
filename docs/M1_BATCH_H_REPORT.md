# 批次H：扩大训练场与无人机对练

日期：2026-10-15。范围：用户确认扩大可走范围，并继续无人机对练。规则说明见[场地与对练方案](plans/2026-10-15-drone-training.md)。

## 交付结果

- 训练场由1280×640扩大为2560×960世界像素，宽2倍、深1.5倍、面积3倍。人物比例、高清资源、环境模块缩放和镜头倍率不变。
- 墙体、地板按新边界扩展，原掩体向外拉开并新增两处外侧掩体；靶位、控制台与无人机出生点重新安排。
- 新增无人机模式：数量1～3架、默认2架、可选无敌辅助、3秒准备、暂停、胜负、手动结束和同配置重试。
- 固定步枪，击破全部无人机成功；生命归零播放死亡动画并保持，战斗冻结。界面显示时间、命中率、击破／总数、实际受伤与生命，辅助状态始终标明。
- 提取`drone-combat.js`共用敌人绘制、移动、寻路、预警、弹体、命中和击退；伤害冷却共用`damageState`。正式任务只保留其地图、目标与任务状态适配。
- 返回自由练习恢复固定靶与演示按键，切换／重试清除敌人和弹体。没有更改正式任务地图和角色资源。

## 验证

| 范围 | 最终采用结果 | 证据 |
| --- | --- | --- |
| 扩场与无人机 | 38项通过，file/HTTP各19项 | [报告](../references/environment/training_v1/drone_20261015_v2/report.json) |
| 环境、掩体、显示 | 38项通过 | [报告](../references/environment/training_v1/drone_environment_20261015_v1/report.json) |
| 自由练习与动作 | 46项通过 | [报告](../references/environment/training_v1/drone_free_20261015/report.json) |
| 完整60秒挑战 | 40项通过，两协议真实完整时长 | [报告](../references/environment/training_v1/drone_challenge_20261015/report.json) |
| 正式任务操作 | 16项通过 | [报告](../references/silverwolf/review/mission_drone_20261015_v1/report.json) |
| 开始／恢复输入 | 18项通过 | [报告](../references/environment/training_v1/start_input_confirmed_20261015_v2/report.json) |
| 正式任务完整流程 | 32项通过，真实按键清两波／撤离，另有明确标记的受伤与碰撞夹具 | [报告](../references/silverwolf/review/relay_drone_20261015_v4/report.json) |
| 正式任务发射专项 | 34项通过，观测68次发射 | [报告](../references/silverwolf/review/shot_drone_20261015/report.json) |
| Node规则与时间线 | 81项通过 | [日志](../references/environment/training_v1/drone_unit_20261015_final.log) |

以上选定报告合计262项浏览器检查与81项Node检查通过；同一专项的早期重复运行不叠加计数。

无人机专项没有修改生命、敌人、位置或时钟，使用真实方向键进入旧地图边界之外，实际等待敌人攻击导致失败，再使用标明的辅助模式和鼠标瞄准射击击破全部敌人。检查暂停冻结敌人及弹体、重试恢复条件、数量选择和切换模式清理。死亡动画在独立结算时间里播放，不推进战斗。

纯逻辑测试另外验证受伤750ms保护、辅助免伤、胜负终止、三条出生点绕障路径，以及敌弹在掩体前被截获、无遮挡才命中玩家。自动瞄准成功不代表真人难度、躲弹手感或场地美术通过。

环境、自由练习、挑战和常规任务检查之后只补了无人机失败动画／文案及测试维护；这些修正不改变上述模式的玩法。无人机最终v2包含这些修正。截图已查看准备、扩大区域、失败及胜利相关画面中的代表画面。

## 测试维护与保留记录

旧正式任务长流程脚本仍假设鼠标一直保持射击，没有在UI释放输入后重新按下；固定绕圈也会漏掉躲在设备后的最后一架。更新测试按真实输入状态重新按下鼠标，并允许通过方向键沿避障路线靠近剩余目标。旧伤害夹具缺少弹体出生时间，旧碰撞夹具仍使用2D角色的48像素偏移，均更新为当前契约。没有改伤害、血量或时间来让任务通过。

旧报告`relay_drone_20261015`与`relay_drone_20261015_v2`保留其失败；v3已完成两协议通关和三次重开。最终v4使用新增的绕障测试操作，两协议共32项同样通过，采用v4作为最终完整任务证据。

用户澄清未注意准备倒计时后，未修改移动逻辑。诊断确认倒计时结束会清除已按住的输入，重新按键正常移动；第一版诊断把“持续按住也应移动”作为假设而失败，后续检查按现有输入安全规则验证。并行浏览器负载下短墙钟等待曾只产生21像素移动，已改为有限时等待实际位置达到条件，保留失败证据，不作为玩法卡死。

主要运行文件的修改前副本在`references/environment/training_v1/drone_20261015_before/`，最终指纹在`drone_final_20261015_hashes.json`。项目无Git元数据，未创建Git提交。

## 复验

```powershell
node tools/test/test_drone_training_browser.cjs references/environment/training_v1/drone_NEW
node tools/test/test_training_environment_browser.cjs references/environment/training_v1/drone_environment_NEW
node tools/test/test_training_session_browser.cjs references/environment/training_v1/drone_free_NEW
node tools/test/test_training_challenge_browser.cjs references/environment/training_v1/drone_challenge_NEW
node tools/test/test_relay_gameplay.cjs references/silverwolf/review/relay_drone_NEW
node --test tools/test/test_drone_training.cjs tools/test/test_relay_rules.cjs tools/test/test_training_session.cjs tools/test/test_runtime_rules.cjs tools/test/test_aim_input.cjs tools/test/test_combat_feedback.cjs tools/test/test_character_3d.cjs tools/test/test_action_timeline.cjs
```

输出路径需为新目录，避免覆盖证据。

## 下一步

三种训练模式均已接入。接下来优先人工试玩扩大场地后的移动、掩体和对练节奏，再推进M2正式单关体验。移动靶、难度预设、最佳成绩、最终美术、完整新玩家验收仍未完成；没有把桌面浏览器验证扩称为触控或全设备认证。

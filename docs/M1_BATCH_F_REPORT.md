# 批次F：动作共用规则与自由练习闭环

日期：2026-10-15。任务：M1-07首轮交付，以及训练场方案第一阶段的自由练习生命周期。没有制作新角色资源。

## 交付

- 将1400ms冲刺冷却、移动方向优先和950ms弹体寿命统一到共用规则／控制器，移除正式任务重复处理。
- 保留既有优先级，记录射击、冲刺、换弹、近战、受击、切枪的取消规则和输入窗口，见[规则表](plans/2026-10-15-action-and-training-rules.md)。
- 自由练习支持暂停／继续、失焦暂停、结束结算和完整重试。
- 新增每轮时间、枪械发射、命中、命中率及击破数；实验室预览结束本轮，演示不污染成绩。
- 通过场景生命周期重置对象和监听器，保留声音与画面设置。

## 本批验证

| 范围 | 结果 | 证据 |
| --- | --- | --- |
| 训练流程与动作键鼠专项 | file/HTTP共46项通过 | [报告](../references/environment/training_v1/session_rules_20261015_v2/report.json) |
| 环境与显示回归 | file/HTTP共38项通过 | [报告](../references/environment/training_v1/session_environment_20261015_v2/report.json) |
| 正式任务回归 | file/HTTP共16项通过 | [报告](../references/silverwolf/review/mission_20261015_session_v1/report.json) |
| 正式任务发射专项 | file/HTTP共34项通过，观测68次发射 | [报告](../references/silverwolf/review/shot_session_20261015/report.json) |
| Node规则／资源／反馈 | 56项通过 | [日志](../references/environment/training_v1/session_unit_20261015.log) |
| 动作时间线 | 8项通过 | [日志](../references/environment/training_v1/session_timeline_20261015.log) |

浏览器专项包含冲刺冷却、方向、换弹被受击取消、近战被受击取消、拒绝后不缓存切枪、暂停冻结弹体和靶子复位、结算后不计分、重试清空状态、重复重开、实验室隔离。位置／靶子和预载使用显式夹具；失焦使用合成window blur事件，未验证原生OS Alt+Tab。截图已检查桌面1280×720，非移动触控验收。

首轮失败记录保留在`session_rules_20261015_v1`和`session_environment_20261015_v1`：旧测试在重建期间立即访问已移除API，以及在已冻结的物理世界修改位置夹具后未同步碰撞体。修正测试的就绪等待及夹具同步后通过；没有恢复旧的“实验室返回后继续计分”行为来迎合旧断言。

修改前运行文件保存在`references/environment/training_v1/session_20261015_before/`。本目录没有Git元数据，未提交Git提交。

```powershell
node tools/test/test_training_session_browser.cjs references/environment/training_v1/session_rules_NEW
node tools/test/test_training_environment_browser.cjs references/environment/training_v1/session_environment_NEW
node tools/test/test_3d_mission_browser.cjs references/silverwolf/review/mission_session_NEW
node tools/test/test_shot_runtime_browser.cjs --entry index --out references/silverwolf/review/shot_session_NEW
node --test tools/test/test_training_session.cjs tools/test/test_runtime_rules.cjs tools/test/test_aim_input.cjs tools/test/test_combat_feedback.cjs tools/test/test_character_3d.cjs tools/test/test_action_timeline.cjs
```

输出目录应使用新名称，避免覆盖证据。

## 边界与下一步

本批完成自由练习基础流程和动作规则首轮验证，不宣称完整训练场完成。计时挑战、模式选择、无人机对练、难度／辅助设置和最佳成绩仍未实现；训练保留换枪和技能演示，正式任务仍为无限能量步枪。没有新增完整装备经济、宽松连招缓冲或所有动作组合认证。

下一批先接入60秒射击挑战，复用现有冻结与计分逻辑，补开始说明、时间到冻结、结果与同条件重试；之后进入无人机对练和M2正式任务节奏试玩。

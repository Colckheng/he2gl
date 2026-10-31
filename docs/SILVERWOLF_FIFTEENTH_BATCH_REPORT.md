# 第十五批：透明处理收尾，转向正式试玩场景

日期：2026-09-14。

## 结果

两张最新蹬离/腾空候选已按授权完成背景透明处理，原尺寸与 RGB 保持不变。它们仍有步幅、袖章和衔接问题，未替换游戏素材。

用户明确希望完善后制作正式游戏场景。本轮已检查地图、靶子、交互、UI 与测试接口，保存 [“霓虹中继站”设计草案](plans/2026-09-14-neon-relay-scene-design.md)。推荐一个有终端任务、无人机、上传、撤离和胜负重试的 3–5 分钟目标单关；正式场景代码尚未开始，等待用户确认方向。

总计划已调整优先级：下一步先交付能完成一局的关卡，不再把全部人物高级美术验收当成关卡的前置条件。未完成动作问题仍然保留，不默认为已解决。

## 透明处理与来源

范围仅为上一轮问题指定的两张 RGB 候选，用户本轮“继续”后执行。没有扩大到任意新候选，没有重画、全图颜色删除、缩放、裁剪或平移。

- 近腿蹬离：清除 1,213,227 个背景像素。
- 远腿前导腾空：清除 1,205,595 个背景像素。
- 两张均 1254×1254，17 × 2 个人物检查点保留。
- `sources/` 保存源图字节副本，`masks/` 保存精确 alpha 改动，`report.json` 保存参数与哈希。

逐张查看完整源图、坐标图、深浅合成结果。第一版在腾空图飘带与后腿之间漏掉封闭背景，最终版增加经核对的种子 (525,807)，只额外清除该楔形区的 9,170 像素。第一版完整保留；未观察到大块人物误删，不将此结论扩大成细边或完整动作美术验收。

图片、原始生成包、配方和留存入口：[两图透明处理包](../references/silverwolf/review/right_run_bridge_mask_20260914_v1/README.md)。本轮没有新生图调用，因此不宣称额度已经实测恢复。

## 实际验证

- 两张共 10 项像素保留检查通过。
- Python 工具测试 50 项通过（新增 5 项两图授权、像素、背景/人物点、局部修正和来源追踪回归）。
- Node 规则测试 43 项通过，运行配置和兼容清单同步。
- public 161 文件、其中 142 PNG，与 v14 快照内容完全一致。
- 未重跑浏览器，不重复引用历史浏览器成绩作为本次结果。

Python 首轮 49 通过、1 失败：新测试把已检查的背景楔形区下界粗定为 y < 850，而实际尖端是 y857。对照完整源图和深浅底确认后改为 y < 860，未改动图片或遮罩。首次日志与最终日志均保留。命令：

```powershell
& 'C:/Users/hengxing/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe' -m unittest discover -s tools -p 'test_*.py'
node --test tools/test/test_runtime_rules.cjs tools/test/test_replay_rules.cjs tools/test/test_action_timeline.cjs tools/test/test_body_animation.cjs tools/test/test_lab_motion.cjs tools/test/test_input_sequence_rules.cjs
node tools/build/build_runtime_config.cjs --check
```

## 下一步与停点

brainstorming 要求新范围先确认设计。因此只提出并保存场景方案，未在用户选定之前实现新玩法。writing-plans 不在可用技能中，以项目内的设计和逐步清单承接。

确认后按“可玩任务灰盒 → 敌人/碰撞/胜负 → 正式场景美术 → 引导/难度 → 两协议试玩回归”执行。保留训练场和全部日志；正式关卡界面不向玩家显示内部审查数据。

# 银狼打磨第一批执行报告

日期：2026-09-05

## 完成范围

阶段 1 建立基线已完成；阶段 2/3 已交付配置、基础状态规则与预览控制。人物与武器美术尚未进入新一轮制作，所有视觉最终验收保持待完成。

## 可查看的结果

- [九阶段规划与进度](SILVERWOLF_POLISH_EXECUTION_PLAN.md)
- [当前试玩入口](../public/index.html)
- [原版运行基线](../references/silverwolf/review/polish_baseline_20260905_v1/README.md)
- [新版运行审查](../references/silverwolf/review/polish_runtime_20260905_v2/README.md)
- [新版素材审查板](../references/silverwolf/review/polish_asset_audit_20260905_v2/review_board.html)
- [原版覆盖矩阵](../references/silverwolf/review/polish_coverage_20260905_v1/README.md)
- [新版覆盖矩阵](../references/silverwolf/review/polish_coverage_20260905_v2/README.md)

原版快照包含 public 全部运行依赖及当时文档、工具，138 个文件经过 SHA-256 校验。可以从快照直接试玩，或复制到独立目录恢复原版本，无需覆盖现在的工作区。

## 实测问题与修复

| 问题 | 原版证据 | 本批处理 | 新版结果 |
| --- | --- | --- | --- |
| 跑步预览冻结 | 6 个 run/shoot_run 预览的 runPhase 不推进 | 依据预览动作推进身体时间，并支持暂停/步进 | 两种协议通过 |
| 空格与鼠标朝向不同 | 瞄准右侧时，空格身体朝下、鼠标身体朝右 | 统一持械瞄准规则，移动方向与瞄准分开 | 两种协议通过 |
| 换弹打断受击 | H 后立即 R，锁定状态变为 reload_primary | 按动作配置优先级判断是否进入，拒绝同动作重启 | 两种协议通过 |
| 死亡后切枪改变装备 | K 后按 2，装备由步枪变为手枪 | 接受动作前不改变装备；死亡期间仅接受复活 | 两种协议通过 |
| 枪口逻辑点偏离贴图 | 图像 muzzle 标注变换与逻辑点误差最大约 31px | 用武器实际原点、缩放、旋转、位置变换所有图片点 | 浮点数误差范围内一致 |

枪口检查针对现有 PNG 的标注点。此项通过只代表坐标链一致，武器透视、持枪姿态、手部与人物结合仍需美术验收。

## 工程与工具变化

- 唯一编辑源为 public/assets/data/silverwolf_runtime_v1.json；构建工具生成本地脚本和两个兼容 manifest，支持 file://，无需额外打包依赖。
- 动作的时长、优先级、帧权重、透明混合、方向、武器参数集中维护；纯状态规则和坐标变换位于 public/action-rules.js。
- Action Lab 提供方向选择、1×/0.5×/0.25×、暂停、STEP（1/60 秒）、LIVE 返回；操作面板聚焦时屏蔽游戏移动/开火。
- 预览中的进度由同一函数计算；跑步时钟、武器摆动、非循环动作终点事件与预览时间关联。预览尚未独立成隔离场景，攻击预览仍可能命中训练靶；完整中断、事件与回放系统仍属于后续工作。
- FPS 读数依据实际帧回调间隔计算，取消此前用平滑模拟 delta 并封顶 120 的读法。无头浏览器结果不能视为用户设备性能验收。
- 审查包输出到新目录，拒绝覆盖；取消 rmtree 与默认复制历史截图；使用固定完整画布和原点，并依据当前运行配置生成联系表/GIF。
- 显式提供运行目录时校验其快照与素材、配置、game.js 的 hash，拒绝混用不同版本；缺少运行资料时明确标记 not_supplied。
- 规格 50 项、实际登记 47 项；按方向和兼容武器展开共 880 单元格。26 个单元格有真实输入观测，不能据此声称全部组合均已验证。

## 验证记录

| 验证 | 结果 |
| --- | --- |
| 原版浏览器基线 | 72 项：62 通过，10 失败（5 类缺陷 × 2 协议） |
| 新版浏览器回归 | 82 项全部通过，file:// 与 HTTP 均无运行异常 |
| 运行素材加载 | 34 张身体关键帧 + 3 张武器，全部加载 |
| Node 规则与配置测试 | 5 项通过 |
| Python 审查工具测试 | 5 项通过 |
| 配置及兼容 manifest 同步检查 | 通过 |
| 原版快照文件校验 | 138 项一致 |

录像通过 CDP 采样并保留真实时间戳，输出可变帧率 MP4；新版两条录像平均采集约 31fps。GIF 每 20ms 采样，循环 480ms。两者均未作为 60fps 最终动作质量凭证。

## 复现命令

在项目根目录执行：

```powershell
node tools/build/build_runtime_config.cjs
node tools/build/build_runtime_config.cjs --check
node --test tools/test/test_runtime_rules.cjs
python -m unittest discover -s tools -p test_audit_package.py -v
node tools/harness/capture_silverwolf_baseline.cjs --verify
```

最后一条命令自动创建新的日期目录，不会覆盖已有审查。浏览器自动检测本机 Chrome/Edge，可通过 SILVERWOLF_BROWSER 环境变量指定可执行文件。需要 Node 22+；Python 审查工具需要 Pillow；ffmpeg 用于生成录像。

使用新捕获目录建立审查包与矩阵（将 CAPTURE_PATH 替换为捕获工具打印的路径，OUTPUT_PATH 必须尚不存在）：

```powershell
python tools/audit/build_silverwolf_audit_package.py --public-dir CAPTURE_PATH/snapshot/public --runtime-dir CAPTURE_PATH/runtime --out OUTPUT_PATH
node tools/build/build_action_coverage.cjs CAPTURE_PATH MATRIX_OUTPUT_PATH
```

## 下一批

优先完善动作事件与预览隔离、确定性回放和新旧对比；随后开始右下 idle/run 样板。现有跑步混合重影、武器遮脸/透视和手部美术仍需重点打磨。

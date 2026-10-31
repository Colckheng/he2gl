# 第六批执行报告：呼吸候选未通过，完成固定画布审查

日期：2026-09-08。本批没有接入新的呼吸动画。一次轻吸气编辑、两次针对透明背景的修正均返回 RGB 棋盘格图；候选保持未通过，游戏继续使用第五批的独立单帧中性站姿。

## 本批实际产物

- [只读候选审查页](../references/silverwolf/review/idle_breath_review_20260908_v1/index.html)：可直接打开，支持 0.32× 游戏比例、1× 整画布、深/浅/绿色背景，以及同位置交替闪看。
- 同时显示不动的基准、不动的候选、同位置交替图。全部按完整源画布显示，不裁边、不跟踪原点、不按外框对齐、不做叠帧。
- 靴底参考点沿用基准的人工标注 `(401,724)`、`(529,710)`，约 ±3 源像素；橙框标示请求修改的肩胸区域。它们不是自动测出的候选接触点，不能单独证明脚底稳定。
- 新增 `build_idle_pose_review.py` 及本地 HTML/JS 模板，将 PNG 原字节、提示词、元数据和校验清单冻结到新目录，拒绝覆盖已有审查。
- 格式门槛单独检查 RGBA、透明像素、可见内容和 768×768；更大真透明正方形只标为可以进入限定准备流程，不会自动处理。任何技术结果均不自动赋予美术通过状态。

## 生图与拒绝结论

使用 **内置 imagegen 编辑模式**，没有调用 CLI/API。唯一角色基准是第五批已接入的站姿。目标只要求肩胸轻微上抬，固定头部、腰腿、靴底、完整画布位置。

| 输出 | 实际格式 | 结论与完整提示词 |
| --- | --- | --- |
| [轻吸气 v1](../references/silverwolf/review/idle_breath_candidate_20260908_v1/inhale.png) | 1254×1254 RGB，透明像素 0 | 背景及局部细节不合格；[提示词](../references/silverwolf/review/idle_breath_candidate_20260908_v1/prompt.md) |
| [背景修正 v2](../references/silverwolf/review/idle_breath_candidate_20260908_v2/inhale.png) | 1254×1254 RGB，透明像素 0 | 棋盘格变色但没有透明通道；[提示词](../references/silverwolf/review/idle_breath_candidate_20260908_v2/prompt.md) |
| [背景修正 v3](../references/silverwolf/review/idle_breath_candidate_20260908_v3/inhale.png) | 1254×1254 RGB，透明像素 0 | 再次失败；[提示词](../references/silverwolf/review/idle_breath_candidate_20260908_v3/prompt.md) |

这些是一个吸气意图的三个修订输出，不是三个已完成的呼吸状态。固定画布下还能观察到眼镜点状高光、肩部图案及腰部细节重绘；不能将它们统称为合理呼吸变化。尚未证明脚底稳定，也没有制作回落帧或闭环动画。

用户此前允许的处理范围仅限已有真透明 RGBA 的低 alpha 杂点清理与整画布等比缩放。这三张都不符合输入条件，因此 **本批没有脚本抠图、清理或重采样输出 PNG**。审查页 drawImage 的显示比例不改变原文件。没有用整个人物缩放或双帧重影冒充呼吸。

全部原输出仍在内置生成目录，并以相同字节保存到上述项目目录；各目录 README 记录原路径，alpha_metadata.json 记录 SHA-256 和实际格式。

## 验证结果

| 本轮检查 | 结果 | 证据 |
| --- | --- | --- |
| 新候选审查页 file / HTTP | 34 / 34 通过 | [报告和截图](../references/silverwolf/review/polish_idle_candidates_20260908_v9/README.md) |
| 原 idle/run、实战/实验室、注册/碰撞、真实键盘移动停止 | 44 / 44 通过 | [专项 JSON](../references/silverwolf/review/polish_motion_20260908_v9/report.json) |
| Node 规则 / 时间线 / 回放 / 身体采样 | 24 / 24 通过 | 四个现有单元测试文件 |
| Python 原审查 / 限定准备 / 新候选审查 | 6 + 4 + 6 全部通过 | 三个工具测试文件 |
| 运行配置生成一致性 | 通过 | `node tools/build/build_runtime_config.cjs --check` |
| 运行文件不变校验 | 123 个 public 文件均与 v8 相同 | 新审查测试报告 publicIntegrity：新增/删除/改变均 0 |

本轮共 **78 项浏览器检查、40 项工具测试通过**。正常页面无浏览器错误；故意缺一张候选的故障夹具验证可见错误及控件禁用，预期错误单独记录。新页面 JS 和浏览器检查脚本的语法检查通过。

没有重跑上一批 82 项完整行为、46 项事件和 46 项实验室专项，也没有新建可玩运行快照。运行文件完全不变，原 [v8 可玩快照](../references/silverwolf/review/polish_runtime_20260908_v8/snapshot/public/index.html) 与历史验证仍保留；本轮 44 项 idle/run 重新实测。不能把历史检查重复计入本轮总数。

新增审查包的 11 项文件 hash 通过；没有新增动画录像，600ms 闪看是人工定位差异的审查方式，不是呼吸周期或性能测量。动作覆盖矩阵不变，阶段 4 仍未完成。

## 复现

在项目根目录运行，Python 需 Pillow，输出必须为新目录。本轮实际使用 Codex 配置的 Python：
`C:/Users/hengxing/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe`。

```powershell
python tools/test/test_idle_pose_review.py
python tools/audit/build_idle_pose_review.py public/assets/sprites/silverwolf/idle/silverwolf_idle_down_right_00_v1.png references/silverwolf/review/idle_breath_candidate_20260908_v1/inhale.png references/silverwolf/review/idle_breath_candidate_20260908_v2/inhale.png references/silverwolf/review/idle_breath_candidate_20260908_v3/inhale.png --out references/silverwolf/review/idle_review_NEW
node tools/test/test_idle_pose_review_browser.cjs --source references/silverwolf/review/idle_review_NEW --out references/silverwolf/review/idle_checks_NEW
node tools/test/test_motion_review_browser.cjs --out references/silverwolf/review/motion_NEW
node tools/build/build_runtime_config.cjs --check
node --test tools/test/test_runtime_rules.cjs tools/test/test_replay_rules.cjs tools/test/test_action_timeline.cjs tools/test/test_body_animation.cjs
python tools/test/test_audit_package.py
python tools/test/test_prepare_idle_sprite.py
```

## 后续与技能影响

不继续扩大这组不合格候选。呼吸制作需要先获得真正局部保真且透明合格的单张编辑结果，再补回落和循环；现有静态基准继续保留。不据三次失败推断工具永久不支持透明，也不擅自切到需新授权的 CLI/API 路径。

工程工作可按总体规划阶段 2–3 与素材制作并行推进。下一批先补不依赖新图的 Action Lab 实际位移预览，再回到呼吸、跑停过渡和 run 接触姿态。不会因此将阶段 4 标记为完成或提前扩展八方向。

brainstorming 将本批限定为已批准样板的小规模关键帧试作；imagegen 的原图/透明检查使不合格输出留在审查区，没有导入游戏。writing-plans 技能不可用，执行采用 [第六批设计与清单](plans/2026-09-08-idle-breathing-sample-design.md)。

# 银狼 · 霓虹中继站与动作训练场

最后同步：2026-10-31。

2026-10-31 新增实时 3D 对比样板 `realtime-review.html`：加载 `realtime_v1/silverwolf.glb`，验证连续 360° 鼠标跟随、8 方向相对步态、遮挡与枪口锚点，并与 2D 图集同屏对照。该页需本地 HTTP，不替换正式资源；结果见[对比判决](../docs/plans/2026-10-31-realtime-comparison.md)。

训练场可走范围已扩大到2560×960，面积为原来的3倍，人物尺寸与镜头倍率保持。支持自由练习、60秒射击挑战和1～3架无人机对练，含暂停、结束、完整重试及成绩，见[批次H](../docs/M1_BATCH_H_REPORT.md)。

这是 Phaser 浏览器游戏原型。当前角色采用同一 Q 版 3D 模型在 Blender 中制作动作，再导出八方向透明图集供 2D 游戏播放。角色已接入原生高清资源；完整商业游戏仍在规划与打磨中。

项目当前状态与制作约定见 [项目状态与资源工作流](../docs/PROJECT_STATUS_AND_ASSET_WORKFLOW.md)，后续阶段、任务拆分和验收标准见 [长期路线图](../docs/PROJECT_ROADMAP.md)。

## 试玩入口

| 入口 | 用途 | 当前内容 |
| --- | --- | --- |
| [index.html](index.html) | 正式任务原型「霓虹中继站」 | 接入中央终端、抵御无人机、完成上传并撤离，含胜负结算与重开 |
| [training.html](training.html) | 自由训练与动作实验室 | 武器切换、靶子、47 个动作的八方向预览、慢放与单步 |
| [realtime-review.html](realtime-review.html) | 实时 3D 对比样板（实验页） | GLB 角色、连续 360° 瞄准、8 方向相对步态、2D 同屏对照；需本地 HTTP |

前两个页面均可直接在浏览器打开本地文件，也支持通过本地 HTTP 服务访问。实时 3D 样板因 ES Module 与 GLB 加载限制必须走 HTTP：在项目根目录运行 `node tools/serve_realtime.cjs`（或 `npm run serve`），访问 `http://127.0.0.1:8420/public/realtime-review.html`。它们默认使用当前 3D 高清角色资源，旧链接中的 `?sample=chibi3d` 不再是必要条件。首次打开等待角色资源载入；更新资源后刷新页面。

## 正式任务操作

| 操作 | 按键 |
| --- | --- |
| 移动 | WASD / 方向键 |
| 瞄准 | 鼠标 |
| 射击 | 左键 / 空格，支持按住连续射击 |
| 冲刺 | Shift |
| 接入终端 | 靠近中央终端后按 E |
| 暂停 / 继续 | Esc，或右上角暂停按钮 |

正式任务当前固定使用步枪，无限弹药，无需换弹。冲刺有冷却且不提供无敌。仅支持键盘与鼠标；训练场的换枪、模拟死亡和技能演示快捷键不属于正式任务操作。

子弹从当前枪口指向有效准星目标，枪焰和拖尾使用同一方向；目标过近或在枪口后方时保留前向。松开再按不会重置射击冷却。正式任务中枪口伸入掩体会被挡住，墙后目标不会因此受伤。

开火、命中敌人、击中掩体、击杀和受伤各有短音效。实际受伤会播放轻受击动作，期间仍可移动；敌人命中后有短闪和小幅击退，靠墙时不会被推入障碍。

“声音与画面”提供音量、静音、画面轻震和反馈强度：正式任务在简报/暂停菜单内，训练场在右下角折叠面板。首次实际键鼠操作后启用声音，设置自动保存。暂停和失焦停止余音；调整设置后点击场地继续。强度影响声音和额外表现，不改变伤害或击退距离。

## 训练场与动作实验室

训练场沿用移动、瞄准与攻击操作，并提供：

进入即开始自由练习。按Esc或点击「暂停」冻结世界与计时；失焦会自动暂停，需要手动继续。「结束本轮」冻结成绩，「重新开始」恢复角色、靶子、弹体、冷却和统计，保留声音与画面设置。新面板记录本轮枪械发射数、命中率和击破数，近战不混入枪械成绩。

点击「60秒挑战」查看规则，再点击「开始挑战」。3秒准备倒计时后使用固定步枪，在60秒内提高击破数与命中率；三处固定靶均需3次命中，击破900ms后原位恢复。挑战只开放移动、瞄准、射击和冲刺，换枪／近战／技能等演示快捷键关闭。暂停不扣准备或挑战时间，到时冻结成绩和飞行弹体；手动结束或进入实验室显示中止。「重新挑战」恢复相同初始条件并回到说明页。切换模式会清空本轮，不保存历史最佳成绩。

点击「无人机对练」，可选1～3架（默认2架）和无敌辅助，随后开始。红线锁定攻击位置，及时横移躲弹或利用掩体；击破全部敌人成功，生命归零失败并播放倒地动画。结果显示用时、命中率、击破数和受伤情况。无敌辅助始终标明，重试保留本次配置。对练同样固定步枪；暂停、结束和实验室中止沿用既有流程。

冲刺与正式任务共用1400ms冷却，有移动输入时沿移动方向冲刺；弹体共用950ms寿命。进入动作实验室会结束当前计分，返回后点击「重新开始」继续新一轮。动作打断与有效窗见[动作规则](../docs/plans/2026-10-15-action-and-training-rules.md)。

| 功能 | 按键 |
| --- | --- |
| 步枪 / 手枪 / 刀 | 1 / 2 / 3；Q 轮换 |
| 收起武器 / 换弹演示 | X / R |
| 冲刺 / 近战 | Shift / F；持刀时也可按住攻击 |
| 模拟轻受击 / 重受击 | H / J |
| 模拟死亡 / 复活 | K / L |
| 蓄力射击 / 技能演示 | C / V / B |
| 交互演示 | E / G |
| 大招开始 / 循环 / 结束 | N / M / Z |
| 挑衅 / 胜利动作 | T / Y |

右上「动作实验室」可选择动作、朝向、播放速度，支持暂停、1/60 秒单步、原地预览与名义直线位移。预览时实战世界暂停；Esc 或「返回试玩并收起」退出。实验室保留原47动作预览；新版相对步态在正常步枪试玩中检查。实验室的实际位移模式不模拟完整关卡碰撞。

「脚本回放」按固定步长运行预设动作脚本；「导出记录」下载其 JSON 状态与事件记录，不是视频或任意键鼠录制。训练场的换弹目前不消耗弹匣，部分技能与交互只有动作和效果演示。

## 当前角色资源与显示

- 原47个动作及收步共408图集、9,016帧；新增步枪8身体朝向×8移动方向的跑步/跑射128图集与64收步图集，共6,656帧。两库合计 **600图集、15,672个原生渲染帧**。动作资源齐全不代表对应玩法均已完成。
- 帧源从模型直接渲染为 768×768，固定模型比例、正交镜头和逻辑原点 `(0.5, 0.7)`。游戏统一缩放 `0.5463414634146342`，不会按动作轮廓重新调整人物高度。
- 高清图集只去除同组帧共同的透明边缘，并保留完整画布注册数据。高分屏按设备像素密度渲染，最高 2 倍；角色世界尺寸、碰撞尺寸和瞄准坐标不随显示密度改变。
- 步枪腿部按身体朝向与实际移动方向选择相对步态，跑步相位按实际位移推进；沿同一路径移动时转身不改变步频，跑射之间保留相位。松键立即停止物理移动，并播放120ms骨骼收步；再次移动或攻击可立即中断收步。
- 当前武器随模型一起预渲染，逐帧枪口与握点供发射和特效使用。旧独立 2D 武器挂载实现及旧生图资源保留为兼容与历史资料。
- 图集按需加载，步枪定向预载当前跑步、跑射、收步与邻近身体朝向，纹理缓存上限32张。原高清PNG库约478.2MiB，新增相对步态约376.78MiB，并非首屏全部加载。首次新组合仍可能短暂等待解码。

高清资源规格与重建说明见 [原生高清动作资源](../references/silverwolf/model3d/animation_hd_v1/README.md)；相对步态工程与独立清单见 [实战步态资源](../references/silverwolf/model3d/relative_gait_v2/README.md)，当前验证与限制见 [批次C报告](../docs/M1_BATCH_C_REPORT.md)。

## 维护入口

以下路径均相对项目根目录。资源制作沿用「模型与骨骼动作 → 固定镜头原生渲染 → 图集与锚点校验 → 游戏预览」流程。

| 文件 / 目录 | 用途 |
| --- | --- |
| `public/game.js`、`public/character-3d.js` | 共享角色控制、图集加载、动作采样、固定注册与高清显示 |
| `public/aim-input.js`、`public/action-rules.js` | 瞄准与发射规则、共用弹体碰撞几何 |
| `public/combat-feedback.js`、`public/combat-feedback.css` | 五类本地短音效、音量/静音/震动/强度设置及生命周期清理 |
| `public/relay-scene.js`、`public/relay-rules.js`、`public/relay-ui.js` | 正式任务场景、任务规则与界面 |
| `public/action-lab.js`、`public/action-timeline.js`、`public/lab-motion.js` | 独立预览、动作事件与实验室位移 |
| `public/assets/data/silverwolf_runtime_v1.json` | 动作与游戏参数源配置 |
| `public/assets/data/silverwolf_3d_actions.json` 及同名 JS | 当前高清动作清单、帧尺寸、时长、锚点与裁切注册 |
| `public/assets/sprites/silverwolf/3d_hd_v1/` | 当前游戏使用的高清图集 |
| `public/assets/data/silverwolf_relative_gaits.json` 及同名 JS | 步枪相对步态独立清单、步幅、相位与收步映射 |
| `public/assets/sprites/silverwolf/relative_v2/` | 跑步、跑射及收步192图集 |
| `references/silverwolf/model3d/animation_v2/silverwolf_all_actions.blend` | 可编辑骨骼动作工程 |
| `references/silverwolf/model3d/animation_hd_v1/` | 高清原生帧、候选清单与校验报告 |
| `references/silverwolf/model3d/relative_gait_v2/` | 相对步态Blender工程、原生帧、来源指纹与验证报告 |
| `tools/blender/silverwolf_3d_library.py`、`tools/blender/silverwolf_3d_gestures.py`、`tools/blender/silverwolf_3d_props.py` | Blender 动作、手势、武器与渲染脚本 |
| `tools/build/pack_3d_hd.py` | 高清验证与打包，生成候选清单 |
| `tools/blender/relative_gait_contract.py`、`tools/build/build_relative_gait_library.py` | 相对步态参数、骨骼动作、原生渲染与工程验证 |
| `tools/build/pack_relative_gait_library.py`、`tools/audit/validate_relative_gait_library.py` | 独立步态打包、完整发布与注册/收步验证 |
| `public/realtime-review.html`、`public/realtime-review.js` | 实时 3D 对比样板页：GLB 加载、偏航/相对步态映射、2D 对照与遮挡探针 |
| `references/silverwolf/model3d/realtime_v1/` | 实时样板 GLB、可编辑工程与导出报告 |
| `tools/serve_realtime.cjs`、`tools/test/test_realtime_comparison_browser.cjs` | 本地 HTTP 入口与五道门浏览器验证 |

在项目根目录执行 `node tools/build/build_runtime_config.cjs` 同步生成运行配置，再执行 `node tools/build/build_runtime_config.cjs --check` 检查。角色重建参数和候选清单接入步骤以高清资源文档为准；`animation_v2` 的 384 版流程与旧打包器仅用于旧版资源，不能覆盖当前高清清单。

按修改范围选择现有验证：`tools/test/test_character_3d.cjs`检查采样与注册，`tools/test/test_pack_3d_hd.py`检查打包，`tools/test/test_locomotion_runtime_browser.cjs`检查原移动回归，`tools/test/test_relative_clips.cjs`及`tools/test/test_relative_runtime_browser.cjs`检查相对步态，`tools/test/test_shot_runtime_browser.cjs`检查发射瞬间、冷却和伤害，`tools/test/test_3d_mission_browser.cjs`检查任务行为，`tools/audit/check_3d_display.cjs`检查显示密度。当前射击结果见[批次D报告](../docs/M1_BATCH_D_REPORT.md)，相对步态证据见批次C报告；旧显示与打包回归保留在高清资源文档中。

## 当前边界与下一步

M1批次B的身体方向迟滞、近身瞄准保护、首发方向与切页/UI输入释放继续有效。批次C已把相对步态接入两入口的步枪实战：各64组组合、合计647项断言及16项正式任务回归通过。详见 [批次C报告](../docs/M1_BATCH_C_REPORT.md)。手枪与近战仍沿用原步态；完整网格穿插、最终美术及长局性能尚未验收。

批次D已统一发射方向与冷却；[批次E](../docs/M1_BATCH_E_REPORT.md)新增声音、命中/受击动作与可调反馈，相关验证使用`tools/test/test_combat_feedback.cjs`及`tools/test/test_feedback_runtime_browser.cjs`。下一步整理动作优先级和取消规则，再打磨完整任务节奏；音色和密集交战观感仍需实际试玩。具体顺序以长期路线图为准。

47 个动作的覆盖、自动检查通过与高清升级，不能替代逐动作美术验收或整局体验验收。技能、弹药与成长体系、完整教程和设置、存档、平台适配及发布准备仍需按路线图推进。人物模型的署名与使用限制沿用源模型资料，发布范围尚未完成确认。

本次同步前的 README 完整保留在 [历史归档](../docs/archive/2026-09-26-public-readme-before-sync.md)。旧批次报告、旧动作对照页和生成候选用于追溯，不代表当前资源制作路线。

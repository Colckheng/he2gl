# He2GL Project Status and Asset Workflow

最后更新：2026-07-31

## 1. 当前总方向

本项目目标是制作一个 2.5D 俯视角射击游戏原型。视角参考 MOBA/英雄联盟式读图，角色美术方向是 Q 版纸片人/剪纸感 sprite，而不是完整立绘或写实角色。

当前开发策略已经重新调整：

- 先暂停三月七，把银狼打磨到足够稳定、足够漂亮、足够可玩。
- 银狼作为项目第一个“完美角色基准”。
- 等银狼角色动作、武器、战斗手感、运行预览、审查流程都稳定后，再回到三月七。
- 后续生图方式改变：不再依赖 ChatGPT 临时对话/CDP/image2 网页流水线作为唯一方式；资产生成改为直接生成，然后本地处理、审查、接入。
- 所有资产不再只看单张效果，必须经过：规格化、动图预览、游戏内截图、审查结论。

## 2. 当前可运行原型

入口：

- `public/index.html`
- 直接打开：`file:///D:/github/he2gl/public/index.html`
- 若本地服务可用，也可用：`http://127.0.0.1:5178/`

核心运行文件：

- `public/game.js`
- `public/styles.css`
- `public/README.md`

当前原型能力：

- Phaser 浏览器原型。
- 2.5D 俯视角战斗场景。
- 银狼 8 向奔跑。
- 120 FPS 渲染目标。
- 64 步动画时间线，使用重复帧/交叉淡入缓解低独立帧数带来的不流畅。
- 独立通用武器挂载，不再把角色与武器强制融合成整张射击帧。
- 主武器、手枪、近战刀三类通用武器。
- 移动、瞄准、射击、近战挥砍、后坐力、枪口火光、子弹、命中反馈。
- 简单靶子与 HUD。
- `file://` 打开时有手动图片加载逻辑，避免本地文件 CORS 问题。

## 3. 银狼进度

银狼当前是项目主线与可接受基准。

已完成：

- 官方/参考图收集。
- 8 向奔跑素材。
- 动作规格化。
- 原型接入。
- 独立武器挂载。
- 主武器、手枪、近战刀通用武器资源。
- 武器旋转、握点、枪口点、辅助握点、前后层级控制。
- 移动中射击。
- 向下射击特效修正。
- `down_right` 方向曾追加 6 帧版本，用于改善斜下移动的动作质量。
- Runtime smoke test 脚本：`tools/cdp_game_smoke.cjs`。

关键素材路径：

- 银狼奔跑帧：`public/assets/sprites/silverwolf/run/`
- 银狼旧融合射击帧归档：`public/assets/sprites/silverwolf/shoot/`
- 通用武器：`public/assets/sprites/weapons/universal_set_v1/`
- 武器 rig manifest：`public/assets/data/weapon_rig_manifest_v1.json`
- 银狼参考与生成记录：`references/silverwolf/`
- 通用武器参考与处理记录：`references/weapons/`

当前银狼路线判断：

- 旧的“角色与武器融合射击帧”方案已降级为归档资料，不作为当前主路线。
- 当前主路线是“角色空手动作 + 独立武器挂载 + 手部遮罩/特效补强”。
- 这个方案更适合多角色、多武器、多方向扩展。

银狼仍需打磨：

- 角色奔跑每个方向的流畅度与尺寸一致性。
- 枪械挂载在所有方向的手感与遮挡层级。
- 武器最好补更多方向或预渲染角度，减少单张右向武器旋转带来的透视违和。
- 手部遮罩需要更美术化，当前偏程序占位。
- 射击时脚步与上身动作还可以更自然。
- 场景、敌人、UI、特效仍是占位性质。

## 4. 三月七进度

三月七已经完成第一轮素材探索，但尚未达到银狼进度。

已完成：

- 官方/参考图收集：`references/march7th/source/`
- 参考 contact sheet：`references/march7th/source/march7th_reference_contact_sheet.jpg`
- 第一轮风格锁定。
- 第一轮 8 向奔跑 sheet。
- 规格化拆帧：`public/assets/sprites/march7th/run/`
- 三月七 8 向联系表：`references/march7th/generated/action_normalized_v1/demo/march7th_action_normalized_8dir_contact_v1.png`
- GPT 审查。
- Gemini 审查包与审查。

关键结论：

- 三月七身份识别大体可用。
- 风格接近银狼项目基准。
- 但是不能直接进入 Phaser 预览。

主要问题：

- `down_right` 和 `left` 手部有武器/冰箭/弓弦残留。
- `up_left` 朝向不成立，读起来像 `up`。
- `down_left` 腿部动作断层，有多腿/断腿错觉。
- `up` 头部比例偏小。
- `up_right` 脚底基线漂移，手部与裙边粘连。
- 头发、裙摆等边缘有绿边/背景杂色。

三月七后续修复方案：

- 暂停，不继续接入原型。
- 等银狼做成项目基准后再恢复。
- 恢复时不再一次性生成完整 8 向。
- 先生成 4 个母版方向：
  - `right`
  - `up_right`
  - `up`
  - `down_right`
- 再用脚本镜像生成：
  - `left`
  - `up_left`
  - `down_left`
- 当前 `down` 可临时保留。

已准备但暂不执行：

- 三月七 Gemini 审查记录：`references/march7th/gemini_review_action_normalized_v1.md`
- 下一轮修复提示词：`references/march7th/image2_march7th_master_directions_v4.md`
- 下一轮处理脚本：`tools/process_march7th_master_directions_v4.py`
- Gemini 审查包脚本：`tools/build_gemini_review_package.py`

## 5. 审查流程经验

之前的流程：

1. 收集官方/用户参考图。
2. 做 reference contact sheet。
3. 写生成提示词。
4. 通过 ChatGPT/CDP 网页会话上传参考并生成。
5. 下载生成图。
6. 拆帧、去背景、规格化、命名。
7. 生成 contact sheet/GIF。
8. GPT 审查。
9. Gemini 审查。
10. 通过后接入 Phaser。

踩坑：

- 临时 ChatGPT 对话不能稳定生成图片。
- CDP 登录态容易过期。
- 一次性生成 8 向容易造成方向重复、斜向不成立、部分行缺失。
- AI 很容易把三月七的弓/冰箭混进角色动作，这与独立武器挂载冲突。
- 只看 sprite sheet 不够，必须看 GIF 和游戏截图。
- 镜像可以解决左右一致性，但不能解决错误透视；母版方向必须先成立。

新流程：

1. 先明确角色或武器当前目标。
2. 直接生成资产，不再依赖旧 CDP 网页作为默认路径。
3. 生成时尽量少方向、少目标，先做高质量母版。
4. 本地脚本做透明化、规格化、镜像、命名。
5. 输出 contact sheet、逐方向 GIF、游戏内截图。
6. 自审 + 外部审查。
7. 只把通过资产接入 `public/assets`。

## 6. 银狼下一阶段路线

银狼接下来分两大步。第一步只研究和完善银狼动作与战斗系统；第二步再研究地图。

### 第一步：银狼动作与战斗系统

目标：

- 动作精细度至少达到 60fps 播放验收。
- 设计通用持枪动画，不把角色和某把枪永久融合。
- 完善银狼各状态动作：
  - 不移动时 8 向站立。
  - 不持枪 8 向奔跑。
  - 持枪 8 向奔跑。
  - 站立射击。
  - 跑动射击。
  - 主武器/副武器/近战切换。
  - 近战准备和挥砍。

60 帧标准：

- 游戏运行目标保持 120fps。
- 动作验收至少按 60fps 播放。
- 每个循环动作最终导出 60 帧时间轴版本。
- 不要求所有帧一开始都是手工/AI 独立帧；可以用关键帧、补间、crossfade、程序时间线导出 60 帧，但最终观感必须过关。

当前第一轮实际任务：

1. 使用已生成的 `references/silverwolf/review/current_silverwolf_audit/` 做银狼体检。
2. 先做 `down_right` 的 `run_unarmed` 60fps 样板。
3. 样板通过后，扩展到 8 向 `run_unarmed`。
4. 制作 8 向 `idle_unarmed`。
5. 制作主武器的通用持枪样板：
   - `idle_armed_primary_down_right`
   - `run_armed_primary_down_right`
   - `shoot_run_primary_down_right`
6. 主武器体系稳定后再扩展到手枪和近战。

详细规格见：

- `docs/SILVERWOLF_DEVELOPMENT_PLAN.md`
- `docs/SILVERWOLF_ACTION_SYSTEM_SPEC.md`

注意：银狼第一步不是只规划 P0，也不是边做边扩展。当前已经把 P0/P1/P2/P3 的完整动作目录、资源命名、状态机、manifest、验收标准都纳入第一步规划。执行时按批次推进，但结构一次性设计完整。

### 第二步：地图

暂不展开。

银狼动作体系稳定后再进入：

- 地面材质。
- 科幻城市/空间站战斗场地。
- 掩体。
- 敌人/靶机。
- UI 图标。
- 技能与命中特效。

## 7. 当前停止点

当前最新决策：

- 三月七暂停。
- 银狼恢复为主线。
- 旧的 ChatGPT/CDP 网页工作流降级为历史记录。
- 后续由本地直接生成资产、处理并审查。

下一步应做：

1. 为银狼生成最新审查包。
2. 逐方向检查银狼 run 与 weapon rig。
3. 先修最影响游戏观感的问题。
4. 验证原型截图与动图。
5. 银狼达到稳定基准后，再回到三月七。

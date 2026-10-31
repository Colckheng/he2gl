# 银狼角色打磨第二批：手部接触与抬枪动态

日期：2026-10-15。状态：独立动态样板已交付；未替换正式角色、未修改操作判定。承接[第一批](CHARACTER_POLISH_POSTURE_BATCH_1.md)，对应[专项计划](plans/2026-10-15-character-polish.md)CP-B01接触精修与CP-B02的待机/瞄准衔接部分。连续射击与后坐尚未制作，CP-B02不标记整体完成。

## 查看结果

- [交互预览](../references/silverwolf/review/character_aim_20261015_v1/index.html)：四方向、播放/暂停、单步、时间滑块、正常/半速/四分之一速，左侧可选择上一批静态待机或瞄准作参照。支持file与HTTP。
- [四视角动画](../references/silverwolf/review/character_aim_20261015_v1/four_view_motion.webp)：25FPS、1.6秒，按约420×420显示画布排版，不按人物轮廓拉伸。
- [握枪近景对照](../references/silverwolf/review/character_aim_20261015_v1/grip_detail.png)、[动态关键帧](../references/silverwolf/review/character_aim_20261015_v1/transition_strip.png)。
- [训练场瞄准帧](../references/silverwolf/review/character_aim_20261015_v1/browser/down_right_020.png)：隔离的场景预览，截图标明未接入玩法。
- [可编辑动画工程](../references/silverwolf/model3d/character_aim_study_v1/silverwolf_idle_aim.blend)。

## 问题与修改

上一批左腕已靠近前握把，但手指仍明显向下垂；右手和拇指主要沿用通用握拳，未明确适配步枪握把。骨骼诊断同时显示，枪托与肩部仍有可改善的距离。

本批将武器空间作为双手接触的共同参照：右腕与枪的根部不再重合，左腕也不直接等同于前握把接触点。新增左右手掌朝向、逐节手指弯曲和拇指收拢，右手食指保持待瞄准的前伸姿态；这是非开火序列，不冒充已经制作扣扳机动作。

枪身进一步靠近肩部。瞄准时右肩骨参考点到枪托中心约0.0375模型单位；低位待机约0.1035，反映由低位准备到靠肩的过程。该数据只是骨骼/物体参考点距离，不是皮肤与枪托网格贴合证明。

正常尺寸下侧面原有的垂手现象减轻，斜向握枪更紧凑。手指被枪身遮挡的部分仍需结合其他视角检查，完整网格穿插不在本批通过范围内。

## 动态序列与实现

| 时间段 | 姿态 |
| --- | --- |
| 0—0.24秒 | 保持低位持枪 |
| 0.24—0.60秒 | 抬枪、调整胸肩与头部，进入瞄准 |
| 0.60—1.00秒 | 保持瞄准 |
| 1.00—1.40秒 | 枪身回落、身体恢复 |
| 1.40—1.60秒 | 回到低位持枪，闭合预览循环 |

动作由骨骼姿态驱动，没有图像交叉淡入或逐帧缩放。抬枪360ms、回落400ms是本次美术观察时间，不是正式输入响应设计；接入时须允许即时射击和必要打断，不能让玩家等待完整抬枪。

四视角为down/right/down_right/up，每视角41帧（包含1.6秒重复端点），共164张768×768原生帧。播放使用0—39帧，逐帧滑块允许查看端点40。手腕/前握把随枪的姿态一致求解，每帧导出枪口、握点及骨骼诊断。

候选图集采用统一固定裁切(190,140)—(578,590)，每帧388×450，6列7行，单图集2328×3150；保留768×768 sourceSize及裁切偏移，运行时仍使用原点(0.5,0.7)和缩放0.5463414634146342。四图集PNG总量约6.72MiB；这是当前样板文件体积，不能据此推断完整动作库显存或性能。

## 验证与边界

| 检查 | 结果与解释 |
| --- | --- |
| 帧完整性/裁切 | 四方向各41帧均存在，透明轮廓全部在固定裁切内 |
| 手腕目标误差 | 左右腕全样本最大约3.36e-7模型单位；只证明IK达到设定位置 |
| 脚部参考点 | 脚部IK世界位置漂移为0；未将其等同于鞋底像素完全不滑 |
| 枪口连续性 | 相邻帧枪口最大位移约5.19原生像素，约2.83世界像素；此数值是记录，不是普适美术阈值 |
| 首尾闭合 | 轮廓边界一致，枪口/握点端点差最大约0.0001原生像素；少量渲染色值差异已单列 |
| 工程保存后重开 | 在9个时间点比较受控骨骼头位置与武器矩阵，记录误差为0；不是全部网格逐顶点复验 |
| 交互页 | file/HTTP各4视角、拖动/单步/播放通过 |
| Phaser场景预览 | 四图集全部41帧注册检查与定时播放通过；保存24张场景关键帧 |
| 浏览器合计 | 23项检查通过，失败0，浏览器错误0 |
| 正式资源保护 | public角色数据、game.js与character-3d.js的前后哈希一致 |

证据：[制作/工程复验](../references/silverwolf/model3d/character_aim_study_v1/report.json)、[资源检查](../references/silverwolf/review/character_aim_20261015_v1/asset_checks.json)、[首尾比较](../references/silverwolf/review/character_aim_20261015_v1/endpoint_checks.json)、[浏览器报告](../references/silverwolf/review/character_aim_20261015_v1/browser/report.json)。

场景验证在原训练场暂停后加载候选图集并播放角色帧，不涉及候选射击事件或角色控制器。没有将图集展示通过计为玩法接入通过；本轮不需要为未改动的战斗系统重复整套回归。

本批工程构建、164帧渲染、烘焙及保存重开检查约67.09秒（当前机器，Blender 5.2.2 LTS）。该数字不含全部审查工作，也不是跨设备性能承诺。

## 制作源与复现

- `tools/audit/build_character_aim_study.py`：手部接触参数、姿态时序、渲染、四通道烘焙与重开检查；输出目录必须全新。
- `tools/audit/build_character_aim_review.py`：候选图集、四视角WebP与HTML，不发布public资源。
- `tools/audit/check_character_aim_study.cjs`：file/HTTP预览检查、隔离Phaser场景的帧注册与播放检查。
- `tools/audit/inspect_character_grip.py`：上一批候选的只读骨骼/武器空间诊断。
- 本次权威制作脚本快照保留在`references/silverwolf/model3d/character_aim_study_v1/source_snapshot/`，报告记录哈希。

```powershell
& 'D:\Steam\steamapps\common\Blender\blender.exe' --background --threads 4 --python tools/audit/build_character_aim_study.py -- --output character_aim_reproduction_01
```

`--probe`只渲染各方向低位和瞄准两帧，但仍保存完整时间线。原probe目录与完整study目录均保留。预览/浏览器工具目前指定本批路径，新批次须明确改为新的源与输出路径，不能覆盖既有检查记录。

源工程同时保存body/face/root/weapon通道，手掌、手指与拇指包含在受控骨骼关键帧内。工程可直接播放本次序列；重新生成仍以脚本及其快照为准，手工工程修改需另行纳入导出路径。

## 下一步

以当前瞄准姿态为基础制作单发/连发后坐、回稳和停火，重点检查枪口位移与射击事件对应，以及手部接触在后坐中是否稳定。随后再处理快速开火、瞄准切换和跑射衔接；当前不批量扩展剩余方向，不替换正式角色，不标记整个角色已经定稿。

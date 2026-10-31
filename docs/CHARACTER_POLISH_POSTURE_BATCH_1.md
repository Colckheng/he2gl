# 银狼持枪姿态样板：第一批记录

日期：2026-10-15。对应[专项计划](plans/2026-10-15-character-polish.md)的最小基线、候选隔离与CP-B01静态姿态小样。状态：样板可评审，尚未最终美术通过，未替换游戏角色。

## 交付入口

- [交互对照页](../references/silverwolf/review/character_polish_20261015_posture_v3/index.html)：切换持枪待机/瞄准、正面/侧面/斜向/背面，正常尺寸与放大检查，训练场同位置截图。
- [瞄准四视角板](../references/silverwolf/review/character_polish_20261015_posture_v3/aim_hold_primary_comparison.png)：上排原姿态重渲染，下排第二版候选。
- [候选Blender工程](../references/silverwolf/model3d/character_polish_v2/silverwolf_rifle_posture_candidate.blend)：当前保存斜向瞄准静态姿态，保留模型与骨骼，不是完整动画工程。
- [制作参数与哈希](../references/silverwolf/model3d/character_polish_v2/posture_report.json)、[浏览器记录](../references/silverwolf/review/character_polish_20261015_posture_v3/report.json)、[页面检查](../references/silverwolf/review/character_polish_20261015_posture_v3/page_check.json)。

## 实际修改

候选仅在独立制作脚本中覆盖持枪待机和静止瞄准的姿态参数，没有修改公共角色清单、原动作制作逻辑或玩法代码。

1. 将右手和枪身向身体收近，调整肩胸、头部与轻微屈膝关系，改善侧面承力轮廓。
2. 双脚略加宽并前后错位，保留原脚底高度和固定人物缩放。
3. 第一版发现左手腕可达性改善后，手掌仍未正确朝向前握把；第二版将支撑接触点与手腕枢轴分开，加入腕部方向调整。
4. 两动作各四视角，共8个候选静态姿态；每版配同条件原姿态重渲染，共16张原生768图片。v1和v2均保留。

第一版测得旧待机腕部到支撑目标距离约0.04136模型单位、旧瞄准约0.01801；第一版候选分别约0.00571和近零。该指标只说明手腕IK可达性，不是手掌/手指接触质量。第二版主动把腕部放在支撑接触点下方，不能继续以腕部到接触点“越小越好”判断成败。

## 基线与证据边界

当前工具重渲染与旧发布原生帧并非逐像素一致。8组的轮廓边界相同，6组alpha完全相同；两组侧面的alpha全画布平均绝对差约0.000027/255，RGB全画布平均绝对差约0.011—0.015/255。差异已记录在[像素检查](../references/silverwolf/review/character_polish_20261015_posture_v3/baseline_pixel_check.json)，没有将细微渲染差异归因于姿态改进。

训练场对照使用实际Phaser场景，在暂停后临时替换内存中的人物纹理，固定原点(0.5,0.7)和缩放0.5463414634146342，截图上有“静态姿态对照、非玩法接入”标识。它证明候选在当前场景中的静态尺寸与观感，不证明移动、射击、碰撞或动态锚点已经接入。

另保存现有版本的D/S/A/W真实按键移动采样：16张截图与位置/动作/时间记录，生成按采集间隔播放的WebP。它是稀疏采样基线，不是完整逐帧录像，不能用来完成阶段A的全部动态验收。

## 验证结果

- 独立Blender第二版渲染及保存约5.42秒；第一版约23.15秒。二者都包括16张图，冷热环境不同，不能作为批量渲染性能保证。
- 渲染前后受保护的public角色数据文件、game.js与character-3d.js哈希一致。
- 浏览器16张训练场对照均完成，人物位置/比例一致，浏览器错误为0。
- 对照页8种动作/视角组合图片加载正常，放大控件有效，浏览器错误为0。
- 未执行完整游戏回归：本轮没有接入正式资源和玩法。后续动态接入时需运行专项计划要求的受影响检查。

第一次浏览器采集在返回Phaser纹理管理器对象时触发CDP序列化错误；已改成不返回该对象，并另建v3目录重新采集。失败的v2采集目录保留，不计作通过。

## 制作源与复现

权威制作入口为`tools/audit/probe_character_polish.py`中的参数及左腕调整，调用原制作工具的probe模式。生成本次v2资源时的脚本快照位于`references/silverwolf/model3d/character_polish_v2/source_snapshot/`，可与报告哈希核对。

之后给当前工具增加了新输出目录参数和已有目录拒绝覆盖检查。复现应选新的目录名，例如：

```powershell
& 'D:\Steam\steamapps\common\Blender\blender.exe' --background --threads 4 --python tools/audit/probe_character_polish.py -- --output character_polish_reproduction_01
```

输出只能是model3d下新的直接子目录。脚本不支持覆写已有目录；旧源模型位于比例工程中，路径由既有工具约定。生成的工程目前用于查看与编辑静态姿态；若手工修改，必须同步权威参数或另建工程烘焙导出路径，不能认为重跑脚本会自动保留手工变化。

`tools/audit/review_character_posture.cjs`负责隔离浏览器截图；`tools/audit/build_character_posture_review.py`负责固定裁切对照板与HTML。二者本批路径固定，新增采集批次须使用新证据目录。对照板为统一裁切/缩放，没有逐姿势归一化。

## 判断与下一步

侧面和斜向的枪身距离、站姿支撑较原姿态有所改善。正面仍有明显透视缩短，背面受头发遮挡，手指包握和枪托接触还不能标记为最终通过。全网格穿插、其他方向、动态循环、武器连续瞄准方案均未在本批验收。

阶段状态：CP-A01/A04完成本次静态样板所需的来源登记与隔离；阶段A完整动态矩阵仍待补。CP-B01已交付四视角候选，待继续精修与评审，不能标成最终完成。CP-B02及后续未开始。

下一批先细查前握把手指包握、右手扳机区和枪托接触，再做待机→瞄准的短动态样板；确认接触与姿态连续后进入射击后坐。继续保留当前游戏角色，样板通过后再扩方向和正式接入。

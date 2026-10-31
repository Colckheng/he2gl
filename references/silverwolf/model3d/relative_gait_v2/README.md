# 银狼相对步态v2：实战版本

2026-09-30。步枪8身体朝向×8屏幕移动方向，分别导出跑步/跑射128图集及64组120ms收步，共192图集、6,656个原生768帧。已接入训练场与正式任务。[完整交付与限制](../../../../docs/M1_BATCH_C_REPORT.md)。

## 制作参数

同一Q版模型、正交镜头3.5、原点(0.5,0.7)、显示缩放0.5463414634146342。半步0.27模型单位、接触比例0.28、移动315世界像素/秒；屏幕纵向逆投影按30°俯角补偿。周期只依屏幕移动方向，身体转向不改变同一路径的物理步频。

侧移使用垂直于局部移动的恒定前后错位，摆动段抬脚；支撑段仍为抵消角色位移的直线轨迹。参数和分类见tools/blender/relative_gait_contract.py。

## 文件

- [Blender工程](silverwolf_relative_gaits.blend)、[动作映射](action_library.json)：128组，每组body、face、root、weapon四通道。编辑时同时选择对应通道；工程默认显示身体朝右向右跑步。
- frames/run、frames/shoot及frames/stop：原生RGBA帧与逐帧枪口/握点。每组跑步/跑射24帧；收步8相位×7帧。
- [候选清单](manifest.json)：发布后与public/assets/data/silverwolf_relative_gaits.json一致；图集存入public/assets/sprites/silverwolf/relative_v2/。
- [来源指纹](authoring_sources.json)、[骨骼测量](support_motion.json)、[保存工程验证](saved_action_validation.json)、[打包](atlas_validation.json)、[注册与收步端点](integration_asset_validation.json)。
- [实战最终证据索引](../../review/m1_batch_c_20260930/report.json)。

## 重建

从项目根目录运行：

```powershell
& 'D:\Steam\steamapps\common\Blender\blender.exe' --background --threads 4 --python tools/build/build_relative_gait_library.py -- --mode probe
& 'D:\Steam\steamapps\common\Blender\blender.exe' --background --threads 4 --python tools/build/build_relative_gait_library.py -- --mode all
& 'C:\Users\hengxing\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' tools/build/pack_relative_gait_library.py --publish
& 'C:\Users\hengxing\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' tools/audit/validate_relative_gait_library.py
node tools/test/test_relative_runtime_browser.cjs --out references/silverwolf/review/NEW_RELATIVE_CHECK
```

all导出跑步/跑射/收步、保存工程并重开验证。render、stops、build、audit可单独执行；--bodies接受逗号分隔朝向。中断后--resume根据来源指纹复用已完成帧，修改源后不可混用。打包不带--publish时仅更新已完成图集与候选报告；只有192组全部完整才可发布清单。正式原47动作清单不会被覆盖。

收步首帧复用相应跑步相位原帧，末帧复用对应身体朝向的旧高清待机；中间为骨骼插值。尚未另做shoot姿态起始收步、完整鞋底接触或全网格碰撞验证。

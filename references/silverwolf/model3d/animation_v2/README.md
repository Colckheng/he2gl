# 银狼统一 3D 风格动作库

覆盖现有游戏清单的全部 **47 个动作 × 8 个方向 = 376 组动作、7,224 帧**。包含徒手与三种武器的站立/跑动、射击、换弹、切换、近战、受击、冲刺、技能、倒地、死亡、复活及交互动作。

2026-09-26：训练场与正式任务已切换为 [原生高清资源](../animation_hd_v1/README.md)。本目录保留 384 版帧源和可编辑骨骼工程；新增 32 组收步后共 408 图集、9,016 帧。[移动衔接与清晰度修正](../locomotion_polish_v1/README.md) 记录步幅校准和停步过渡。

## 查看与编辑

- 游戏：`public/training.html?sample=chibi3d`，在动作实验室选择动作、朝向和播放速度；支持原地、实际位移、暂停和单步。
- `all_actions_preview.gif`：12 个代表动作的统一慢放概览，来源为实际导出帧。
- `review/all_actions_01.jpg` 至 `06.jpg`：全部47个动作的关键帧检查板。
- `review/eight_directions.jpg`：模型真实旋转的八方向，未使用水平镜像代替。
- `silverwolf_all_actions.blend`：可编辑工程，保留每个动作的身体、面部、整体姿态和武器4组配对Action；配对表在场景属性 `silverwolf_action_library`。
- 在 Blender 文本编辑器打开 `tools/select_silverwolf_3d_action.py`，修改 `ACTION_ID` 后运行，即可同步切换四组Action及时间轴。武器握点用位置约束跟随右手，编辑身体姿势时也会跟随。

## 统一坐标与显示

所有动作沿用同一Q版模型、骨骼长度、材质、固定正交相机和画布。角色及骨架整体缩放始终为1。相机正交范围3.5，为倒地及伸展动作留出空间；全部帧采用384×384透明画布，地面原点为归一化坐标(0.5,0.7)。游戏统一显示缩放1.0926829268292684，抵消相机扩大与导出分辨率变化，保持之前约190像素的站立高度。

不逐帧裁切、不按动作重新归一化人物高度，也不叠加旧版身体拉伸和旋转。屈膝、前倾、倒地的自然轮廓高度变化保留。枪械与刀是本次制作的3D网格，随手部一起渲染；枪口和握点逐帧投影，供游戏发射与特效使用。

## 资源与运行时

图集：`public/assets/sprites/silverwolf/3d_v2/{action}/{direction}.png`，每张4列，12至24帧，376张合计约204.5 MiB。逻辑元数据及枪口坐标：`public/assets/data/silverwolf_3d_actions.json` 和同名JS。

当前初始加载八方向徒手待机及初始持械状态的待机、跑步和收步；切换持械状态时提前载入对应资源。其余动作按需加载，纹理缓存上限32。首次加载的实验室预览等资源就绪再计时；非循环动作停在末帧，死亡不会反复起身倒下。动作事件和关卡逻辑保留。

## 验证

- `atlas_validation.json`：含收步的408图集、9,016帧通过PNG/RGBA、固定尺寸、非空透明区域、边缘留白和完整帧序列检查；包含逐帧及图集SHA-256。
- `../../review/actions_3d_complete_20260924/report.json`：file与HTTP入口遍历376组动作，各取4个时间点，共3,008个采样；检查统一缩放、原点、碰撞尺寸、去除旧叠图、武器锚点、缓存上限和重复播放。
- `../../review/mission_3d_complete_20260924_v3/report.json`：正式关卡file/HTTP双入口的真实按键移动、射击、冲刺、脚底碰撞、失败时死亡播放与重开全部通过。失败结算冻结战斗，死亡动画单独播放一次并保持末帧。
- `../../review/auto_3d_timing_20260924/report.json`：轮播按导出动作的真实时长播放，完整保留2.4秒待机循环。生成配置同步检查通过。
- `audit_source.json`：可编辑工程47动作的四通道切换、固定比例及镜头检查；死亡/倒地末姿势与复活初姿势一致。
- 全部动作均有骨骼姿势，关键帧检查板供后续逐项美术评审。资源覆盖与程序检查不等同于逐帧商业成品验收。

## 384 版历史重建流程

当前默认高清版请使用 [高清重建流程](../animation_hd_v1/README.md)。下列流程说明本目录旧版帧源；不要用旧版打包器覆盖高清清单。

1. 用宿主Python运行 `tools/build_3d_manifest.py` 生成47动作清单。
2. 用Blender Python运行 `tools/silverwolf_3d_library.py -- --mode build` 构建可编辑动作工程。
3. 用Blender Python运行同脚本 `-- --mode all --resume`，输出所有方向。可用 `--actions action_a,action_b` 限定重建范围；姿势变化时省略 `--resume` 以重新渲染对应动作。
4. 用带Pillow的宿主Python运行 `tools/pack_3d_library.py --complete`，验证并打包图集及逐帧锚点。
5. 运行 `tools/review_full_3d.py` 生成检查板与动图。

骨骼及渲染主脚本是 `tools/silverwolf_3d_library.py`；通用手势见 `tools/silverwolf_3d_gestures.py`；武器网格见 `tools/silverwolf_3d_props.py`。本次没有创建skill。

源人物模型署名神帝宇 / miHoYo。人物模型使用限制沿用 `../source/星穹铁道——银狼/使用规则.txt`；当前为本地开发资源，未进行外部发布。

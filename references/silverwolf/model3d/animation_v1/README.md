# 银狼 Q 版：右下待机与跑步

本轮范围：右下方向的 `idle_unarmed`、`run_unarmed`。其他方向和动作仍为原资源。

## 预览

- `idle_run_preview.gif`：两段实际导出帧的循环预览。
- `run_pose_review.png`：跑步六个关键姿势及游戏缩放下的大小。
- `silverwolf_idle_run.blend`：可编辑工程，包含待机、跑步骨骼动作及面部动作。
- 游戏入口：项目 `public/training.html?sample=chibi3d`，在现有实验室使用“Q版待机 / Q版跑步”按钮。

## 动作与坐标

待机32帧、2.4秒循环，包含轻微呼吸和眨眼；跑步24帧、0.48秒循环，包含脚部IK、摆臂、轻握拳、身体起伏及发梢摆动。

全部输出为768×768透明PNG，地面原点固定为(384,690)，正交镜头缩放固定2.05。模型和骨架整体缩放始终为1；游戏显示缩放为0.32。头身比例不随帧变化。跑步中因屈膝和身体前倾产生的自然姿态高度变化保留。

支撑脚轨迹按315像素/秒的游戏速度折算，支撑阶段相对身体向后匀速移动；IK关闭骨骼拉伸。动画源文件保持原位循环，实际位移由游戏负责。

资源位于 `public/assets/sprites/silverwolf/chibi3d_v1/{idle,run}/down_right_NNN.png`。

## 已完成的资源检查

56张图数量、尺寸、透明通道和画布边缘均通过检查；循环端点脚踝位置一致。脚踝目标误差小于0.00015 Blender单位，支撑脚踝的速度偏差小于0.004 Blender单位/秒。检查详情见 `frame_validation.json` 和 `motion_report.json`。

上述数值验证脚踝控制和输出，不等同于全部鞋底像素完全无滑动，也不代表其他动作已验证。关键姿势已人工查看；游戏内结果以实验室预览和对应浏览器检查为准。

游戏接入已通过 file / HTTP 两种入口检查：新序列20项、原有坐标注册60项均通过；相关单元测试33项通过，生成配置与源JSON一致。新序列检查覆盖全部56帧、两次完整循环、固定缩放与原点、零叠图、碰撞框不跳动，以及新旧资源切换。报告与实际游戏截图见 `../../review/chibi_sequences_20260921_final/`；旧注册回归见 `../../review/body_registration_1789963927270/`。

复现：`tools/silverwolf_blender_animate.py -- --render all`（由 Blender Python 执行）输出源工程及游戏帧；`tools/review_chibi_animation.py` 生成资源检查和预览。

源模型署名神帝宇 / miHoYo；用途限制沿用 `../source/星穹铁道——银狼/使用规则.txt`。本轮为本地开发验证，未发布模型。

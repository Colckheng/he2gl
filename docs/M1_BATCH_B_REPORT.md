# M1 批次B：四类步态小样与输入修正

开始：2026-09-27；收尾：2026-09-29。对应M1-03单朝向样板和M1-02输入实现。输入修正已进入训练场及正式任务；新步态目前在独立Phaser对照页，未替换正式角色动作。

## 交付入口

- [四类步态对照页](../references/silverwolf/model3d/relative_gait_v1/index.html)：前进、后退、左右侧移，旧/新并排，实际位移驱动相位，支持暂停和慢放。
- [可编辑Blender工程](../references/silverwolf/model3d/relative_gait_v1/silverwolf_relative_gaits.blend)及[制作说明](../references/silverwolf/model3d/relative_gait_v1/README.md)。
- [固定相位对照](../references/silverwolf/model3d/relative_gait_v1/contact_sheet.html)、[四步态原生帧概览](../references/silverwolf/model3d/relative_gait_v1/contact_sheet.jpg)。
- [输入修正与验证记录](../references/silverwolf/review/m1_batch_b_input_20260927/README.md)：已改内容、复现方式、结果和限制。

## 四类步态

同一身体朝右、步枪持械，4类×24帧，共96个原生768帧、4张裁切图集。固定镜头、原点(0.5,0.7)、显示缩放0.5463414634146342；没有按动作轮廓重新缩放。正式408图集与9,016帧资源库保持不变。

后退重新制定支撑/摆动轨迹与抬脚高度，不反放前进动画。侧移采用前后错位的交叉步；首版扩大行程导致腿部伸展过度，已缩短步幅并重新测量，失败参数和报告保留在样板目录的attempt_01文件。

| 小样 | 屏幕移动 | 周期ms | 原步态平均支撑滑移 | 新小样平均支撑滑移 | 新小样最大支撑滑移 |
| --- | --- | ---: | ---: | ---: | ---: |
| 前进 | 右 | 607.15 | 0.63 | 0.63 | 1.90 |
| 后退 | 左 | 444.01 | 629.98 | 1.28 | 3.20 |
| 左侧移 | 上 | 285.44 | 445.47 | 1.37 | 4.98 |
| 右侧移 | 下 | 285.44 | 445.45 | 1.37 | 4.98 |

滑移单位为世界像素/秒，角色名义速度315。来自[连续骨骼测量](../references/silverwolf/model3d/relative_gait_v1/support_motion.json)：每周期120个区间，只比较支撑段脚踝位移；新旧各用自身的接触时序及循环时长。这不证明鞋底全部像素零滑动，也不是浏览器离散帧、关卡碰撞或全部64组合的测量。

30°正交投影下，同样315屏幕世界像素/秒，上下移动对应的模型地面速度是左右移动的两倍，所以侧移周期较短。四类小样不能直接用一个统一周期播放；下一批扩展时需保留这种位移标定，并继续检查快速侧移的观感。

保存工程包含body、face、root、weapon四组动作通道及手腕跟随约束。重新打开后检查20个关键姿势的脚踝/枪口位置及16个关键帧之间的比例与手腕绑定，见[工程验证](../references/silverwolf/model3d/relative_gait_v1/saved_action_validation.json)。这不是全网格穿插或鞋底接触验证。

## 已接入的输入修正

- 连续瞄准保留，身体八方向采用5°迟滞；边界附近小幅移动不再反复翻向。
- 人物中心16/24世界像素保护，近身保留最后有效方向；DPR不改变世界半径。
- 无鼠标瞄准时，先解析本帧移动，再决定第一发方向；普通射击与动作事件共用规则。
- 进入UI、离开画布、隐藏页面或窗口blur时释放键鼠、清除无效目标、停止移动；返回后旧按住状态不自动续射。
- 暂停恢复释放输入，按住Esc不会因键盘重复事件反复切换；失效时取消尚未完成的冲刺/近战/蓄力攻击，避免返回后补发。

## 验证与范围

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 纯输入规则 | 8项通过 | tools/test/test_aim_input.cjs |
| 真实键鼠输入 | 45项通过 | [输入报告](../references/silverwolf/review/m1_batch_b_input_20260927/report.json) |
| 正式任务回归 | 16项通过，file及HTTP入口 | [任务报告](../references/silverwolf/review/m1_batch_b_input_mission_20260927/report.json) |
| 步态样板页 | 27项通过 | [浏览器报告](../references/silverwolf/model3d/relative_gait_v1/review_check.json) |
| 高清样板打包 | 4图集、96帧，约5.64MiB | [图集验证](../references/silverwolf/model3d/relative_gait_v1/atlas_validation.json) |

输入验证实际切换Chromium标签，触发visibilitychange；原生OS Alt+Tab未专项实测。输入测试预载了本次步枪图集，因此不是冷启动或首次换方向加载验证。样板页用相同位移滚动地面，保留游戏显示尺寸，但没有关卡碰撞、射击、跑射和收步混合。截图与离线脚踝测量分别记录，不互相替代。

## 下一批

进入M1-04：扩展身体朝向/相对移动选择，处理斜向、相位、跑射、收步和预载，在实际关卡中验收64种输入组合。当前正式游戏仍使用原步态，不能称为实战侧移滑步已修好。

M1-05仍需统一枪口到目标、子弹、拖尾和枪焰，处理枪口后方目标及松射击重置冷却；此次输入修正不代表全部弹道和射速问题解决。

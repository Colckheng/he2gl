# 第五批 idle/run 审查 v8

- [完整对照截图](file_review.png) / [HTTP 对照截图](http_review.png)
- [游戏内右下独立待机](file_neutral_idle_runtime.png) / [HTTP 运行画面](http_neutral_idle_runtime.png)
- [专项检查与输入 hash](report.json)：file/HTTP 共 44 项通过。
- [当前交互页](../../../../public/motion-review.html)：上半页保留 run 叠加对照，下半页新增独立站姿注册比较。
- [冻结交互页](../polish_runtime_20260908_v8/snapshot/public/motion-review.html)

单帧站姿只用于右下徒手 idle；原点 x=465，碰撞偏移同步 +81 源像素。原 run 和武器 PNG 未改。原点注册不写回物理对象位置，保留已推进的物理步。

新增检查覆盖：独立纹理加载、静态姿态不摇摆、无残留叠加、其他方向/持械 idle 不变、跑步/死亡/冲刺/切换恢复原注册、反复切图不移动物理盒、已推进物理步不被复位、真实键盘右下移动并同时松键后回到独立待机。

Phaser 本地代码对碰撞半宽使用 Math.floor，因此显示锚点与物理 center 可有小于 1px 的差异；专项保留实际读数，不当作新姿态的坐标漂移。

本批输出静态基准截图，未生成新的待机动画视频。呼吸、重心变化、跑停过渡和完整视觉验收均待完成。

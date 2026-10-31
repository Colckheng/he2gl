# 站跑水平原点对照

左侧 BEFORE：第八批 v13 的原点；右侧 REGISTERED：第九批逐帧腰部水平原点。相同的源 PNG、0.32× 固定比例和关键帧时间线；站立 400ms、跑步两个 480ms 周期、再站立。本包只渲染身体，不包含枪、实战物理或程序摆动，不是性能验收。

| 方向 | 动态对照 | 静态取样 |
| --- | --- | --- |
| 右 | [GIF](right.gif) | [PNG](right.png) |
| 右上 | [GIF](up_right.gif) | [PNG](up_right.png) |
| 上 | [GIF](up.gif) | [PNG](up.png) |
| 左上 | [GIF](up_left.gif) | [PNG](up_left.png) |
| 左 | [GIF](left.gif) | [PNG](left.png) |
| 左下 | [GIF](down_left.gif) | [PNG](down_left.png) |
| 下 | [GIF](down.gif) | [PNG](down.png) |
| 右下（未改） | [GIF](down_right.gif) | [PNG](down_right.png) |

绿色线为固定世界原点。腰部人工标注和源坐标表见 ../registration_20260913_before_final 与 ../registration_20260913_after。报告里的水平离散范围只基于这些人工参照点，不能当作整个人体零抖动的证明。头身比例、白边、持枪手臂及接触帧仍待修整。

生成工具：tools/build_registration_comparison.py。所有图像源 hash 和配置 hash 保存在 report.json；PNG 源文件没有被写入。

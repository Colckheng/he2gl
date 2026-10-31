# 第九批报告：站跑逐帧水平对齐

日期：2026-09-13。延续玩家体验优先方案及用户“继续”。本批只做已批准的原点校准，不生图、不抠图、不拉伸人物，不删除日志。

## 已落地与实际画面判断

- 七个四帧方向、共 28 帧按人工腰部中线设置独立水平原点，方向偏移保留站姿朝向感。原本整个人物在画布内左右漂移的问题得到校正；右下六帧 v2 保持不变。
- 奔跑和复用 run 纹理的占位动作统一查当前纹理的校准；原点变化同步等量补偿碰撞偏移，不重置物理步、世界位置或速度。已有站姿原点不改。
- 帧权重、480ms 周期、0.32× 基础比例、原纵向起伏、程序摆动与全局零叠加不改。兼容测试临时启用叠加时，下一帧使用自己的原点；退出测试恢复为 0。
- 配置保存逐帧源版本、源 SHA256、人工坐标文件 SHA256、方法和未验收标志。更换源版本必须重新标注，不能沿用旧坐标。

已逐方向看过同世界原点、同显示比例的前后联系表。水平滑动减少，但站跑头身比例差异仍明显，不能通过整体缩放修复；少帧脚步、细白边、悬浮武器和遮脸没有在本批解决。所有 `visualAccepted` 保持 false。

## 本批验证记录

| 检查 | 结果 | references/silverwolf/review/ 下证据 |
| --- | --- | --- |
| 实际 Phaser 原点、全部 34 帧 × 三种比例、碰撞补偿 | 60 / 60 | registration_browser_20260913_v2 |
| 中文界面、真实八向移动/逐键松开、站立、切枪与返回 | 66 / 66 | registration_player_20260913_v2 |
| 事件边界 | 46 / 46 | registration_events_20260913_v1 |
| 实验室隔离 | 46 / 46 | registration_lab_20260913_v1 |
| 名义位移 | 62 / 62 | registration_travel_20260913_v1 |
| 既有 idle/run 与站姿检查 | 46 / 46 | registration_motion_20260913_v1 |
| 最终可玩快照完整基线 | 82 / 82 | polish_runtime_20260913_v14 |
| Node 单测 | 43 / 43 | registration_20260913_after/node_tests.tap |
| Python 工具测试 | 24 / 24 | registration_20260913_after/python_tests.txt |

专项与完整冻结基线合计 408 项浏览器检查，均执行 file 和 HTTP 两种协议；43 项 Node 与 24 项 Python 单测通过。测试通过不等于美术完成或用户设备性能验收。

## 前后证据与可复验配置

- [八方向动态与静态对照](../references/silverwolf/review/registration_comparison_20260913_v1/README.md)：左右同相位，固定比例，无程序摆动；2 秒循环 GIF 是离线身体审查，不是实战录像。
- 初始未标注 / 坐标 / 初始标注表保存在 registration_20260913_before、registration_20260913_landmarks、registration_20260913_marked；修正四个腰侧落点后的最终标注在 registration_20260913_before_final。接入后表在 registration_20260913_after。
- 人工标注：tools/data/character_registration_landmarks_20260913.json。目标偏移是人工校准，不是自动骨架识别；按定义对齐后的腰部水平离散为零，不代表整个人物姿态无跳动。
- `node tools/build/install_body_registration.cjs` 默认只核验，`--install` 仅机械写配置；已有不同校准会拒绝覆盖。`node tools/build/build_runtime_config.cjs --check` 同时校验当前源图 hash 与派生配置。

## 失败记录与范围限制

- registration_browser_20260913_v1：两协议各一个叠加兼容用例失败。测试调用漏传 480ms 周期，采样器收到无效时间；修正夹具后 v2 全部通过，未为此更改运行逻辑。
- registration_player_20260913_v1：八个斜向松键断言失败。记录显示已站住、位置不再变、跑步时钟停止；但测试先松纵向键再松横向键，中间一帧使角色朝剩余按键转向，旧断言仍要求原斜向。
- 同一未修改测试在第八批冻结 public 复现六个同类失败，记录在 registration_player_previous_build_20260913_probe1。不是本批注册造成的物理回归。v2 显式等待第一键释放后的剩余方向，再松第二键；检查最终方向与站姿、时钟、速度和位置稳定。输入和朝向逻辑没有改。
- 既有 47 个登记动作、50 项规格、46 张运行纹理不变；缺少 melee_recover、dash_armed_primary、dash_armed_secondary。完整呼吸动画、持枪手臂、站跑过渡姿态和实战输入回放仍未完成。

## 下一步

先做右向/斜向一个“站立—起步—跑步—收步”美术小样，统一头身比例并核对手臂与武器遮挡；保持旧图、源图与失败候选。细白边继续按逐帧背景遮罩和人物保护范围处理，不能恢复下半幅全局颜色删除。原九阶段规划尚未整体完成。

## 最终归档与日志保留

- [v14 可玩快照与完整基线](../references/silverwolf/review/polish_runtime_20260913_v14/README.md)：244 个冻结文件哈希完整，当前 public 的 161 个文件与快照相同。报告、总计划及本批清单在测试结束后补记收尾结果；冻结副本保留当时尚待收尾的文档，不回写旧快照。
- 上一版 public 的全部 142 张 PNG 字节不变，无新增或删除 PNG；运行配置除新增 `runBodyRegistrations` 之外与 v13 深度一致，避免误改速度、时间线、站姿、武器或碰撞参数。
- [22 项最终一致性核对](../references/silverwolf/review/registration_20260913_after/closeout.json)全部通过：六组专项源码 hash、完整快照、当前运行目录、源图/标注/对照 hash 及保存的单测日志。复验命令：`node tools/audit/verify_body_registration_package.cjs NEW_JSON_FILE`。
- [新覆盖矩阵](../references/silverwolf/review/registration_coverage_20260913_v1/README.md)仍为 880 格 / 26 格实操观测；完整视觉状态保持 pending。
- 原图、失败探查、v1/v2 测试、旧版本复现、截图、GIF、视频、配置和历史日志全部保留。没有递归清理或删除；无 Git 元数据，未创建提交。回看旧版本请打开旧快照，不覆盖当前工作区。

# He2GL · 银狼「霓虹中继站」

单人 2.5D 俯视角动作射击原型（Phaser 3）与实时 3D 角色对比样板（Three.js）。
个人学习与自用项目；角色及素材版权归原权利人，不做对外分发。

![实时 3D 对比样板：角色连续 360° 跟随瞄准](docs/assets/readme/realtime-3d.png)

> **克隆后能直接看的是实时 3D 对比样板**：`npm run serve`，再打开 <http://127.0.0.1:8420/public/realtime-review.html>。
> 正式任务和训练场用到的角色图集不在仓库里，需先由 `tools/build/` 重建，见[保护清单](#保护清单不要随手搬或清理)。

## 运行

| 入口 | 方式 |
| --- | --- |
| 正式任务「霓虹中继站」 | 打开 `public/index.html`：WASD 移动、鼠标瞄准、左键射击、Shift 冲刺、E 接入终端 |
| 训练场 / 动作实验室 | 打开 `public/training.html`：自由练习、60 秒挑战、1～3 架无人机对练、47 动作预览 |
| 实时 3D 对比样板 | `npm run serve` → <http://127.0.0.1:8420/public/realtime-review.html>（GLB 与 ES Module 需 HTTP，`file://` 下页面会给出提示） |
| 单测 | `npm test`（13 个 `node:test` 文件，115 项，秒级） |
| 实时对比门禁 | `npm run test:browser:realtime`（五道门 25 项断言；需本机 Chrome/Edge，脚本自起静态服务并写出 `report.json` 与截图） |

前两个入口页支持 `file://` 与本地 HTTP。`npm run serve` 即 `node tools/serve_realtime.cjs`，以仓库根为根目录、默认端口 8420（`node tools/serve_realtime.cjs 9000` 可改端口），同时提供 `/public/index.html` 与 `/public/training.html`。

## 当前进度

- M1 战斗手感：批次 A–H 已交付，最新是[批次H](docs/M1_BATCH_H_REPORT.md)（训练场扩至 2560×960、接入 1～3 架无人机对练）。
- 八方向图集已冻结扩展：连续 360° 跟随在原理上做不到。实时 3D 样板已验证技术可行——单条 GLB（约 7.0MB）替代 600 图集 / 15,672 帧 / 1.2G 图集，见[实时对比判决](docs/plans/2026-10-31-realtime-comparison.md)。
- 下一步：「实时角色接入训练场」实验（先补描边与接地阴影，再同屏试玩），之后才进入 M2 单关节奏试玩。

`docs/` 下 30+ 份批次报告（M1_BATCH_A~H、SILVERWOLF_*_BATCH_REPORT、角色打磨批次）是逐轮交付与验收的历史记录，此处不逐份展开；当前事实以[状态文档](docs/PROJECT_STATUS_AND_ASSET_WORKFLOW.md)为准。

## 目录地图

| 路径 | 职责 |
| --- | --- |
| `public/` | 运行时代码与资源：三个入口页、规则模块、`assets/data` 清单与图集 |
| `docs/` | 主路线、当前状态、批次报告与 `plans/` 设计记录 |
| `references/` | 源与证据（约 7.0G）：`silverwolf/model3d/` 可编辑 `.blend` 工程与原生渲染帧、`silverwolf/source/` 原始立绘、`silverwolf/review/` 审查证据、`environment/` 训练场环境、`legacy-sprites/` 清退旧图集（只移不删）、`scratch/` 临时件 |
| `tools/` | 分桶脚本：`harness/` 夹具、`build/` 构建、`audit/` 审查、`test/` 门禁、`blender/` 动作库、`data/` 数据、`external/` 外发；索引见 [tools/README.md](tools/README.md) |

## 保护清单（不要随手搬或清理）

运行时图集与渲染帧体积大但可重建，因此**不在版本库内**（`.gitignore` 排除 `public/assets/sprites/` 与 `references/**/*.png`），克隆后需由 `tools/build/` 从 `.blend` 重建。以下路径不可再生或仍被引用：

- `references/silverwolf/model3d/source/`：原始模型导入源（PMX 与贴图，源 zip 只在本地）；重建链路的真正源头。
- `references/silverwolf/model3d/**/*.blend`（12 个已入库）与 `references/environment/training_v1/training_environment.blend`：可编辑骨骼工程；1.2G 图集可由它们重建，这些不可再生。
- `public/assets/sprites/silverwolf/3d_v2/`：`tools/build/pack_3d_hd.py` 的输入源，不是历史残留。
- `public/assets/sprites/silverwolf/{3d_hd_v1,relative_v2}/`：当前运行时图集（分别由 `silverwolf_3d_actions.json`、`silverwolf_relative_gaits.json` 引用）。
- `public/assets/sprites/silverwolf/{chibi3d_v1,idle,run}/` 与 `public/assets/sprites/weapons/`：仍被运行时清单或 `motion-review` 引用。
- `references/silverwolf/review/**`：文档与批次报告链接的证据路径，`report.json` 入库、截图仅留磁盘。

## 文档入口

- 当前状态与资源契约：[docs/PROJECT_STATUS_AND_ASSET_WORKFLOW.md](docs/PROJECT_STATUS_AND_ASSET_WORKFLOW.md)
- 后续路线与验收：[docs/PROJECT_ROADMAP.md](docs/PROJECT_ROADMAP.md)
- 实时 3D 判决与证据：[docs/plans/2026-10-31-realtime-comparison.md](docs/plans/2026-10-31-realtime-comparison.md)
- 运行说明（按键、维护入口）：[public/README.md](public/README.md)

# He2GL · 银狼「霓虹中继站」

单人 2.5D 俯视角动作射击原型（Phaser 3）与实时 3D 角色对比样板（Three.js）。
个人学习与自用项目；角色及素材版权归原权利人，不做对外分发。

## 运行

| 入口 | 方式 |
| --- | --- |
| 正式任务 / 训练场 | 直接打开 `public/index.html`、`public/training.html`，或 `npm run serve` 后访问 |
| 实时 3D 对比样板 | `npm run serve` → <http://127.0.0.1:8420/public/realtime-review.html>（GLB 与 ES Module 需 HTTP） |
| 单测 | `npm test`（115 项，秒级） |
| 实时对比门禁 | `npm run test:browser:realtime`（需本机 Chrome/Edge） |

## 目录地图

| 路径 | 职责 |
| --- | --- |
| `public/` | 运行时代码与资源：三个入口页、规则模块、`assets/data` 清单与图集 |
| `docs/` | 主路线、当前状态、批次报告与 `plans/` 设计记录 |
| `references/` | 源与证据：`.blend` 可编辑源、模型导入源、渲染帧、`review/` 审查证据、`scratch/` 临时件、`legacy-sprites/` 清退旧图集（只移不删） |
| `tools/` | 分桶脚本：`harness/` 夹具、`build/` 构建、`audit/` 审查、`test/` 门禁、`blender/` 动作库、`data/` 数据、`external/` 外发；索引见 [tools/README.md](tools/README.md) |

## 保护清单（不要随手搬或清理）

- `references/silverwolf/review/**`：文档与批次报告链接的证据路径，`report.json` 入库、截图仅留磁盘。
- `public/assets/sprites/silverwolf/3d_v2/`：`tools/build/pack_3d_hd.py` 的输入源，不是历史残留。
- `public/assets/sprites/silverwolf/{3d_hd_v1,relative_v2}/`：当前运行时图集。
- `public/assets/sprites/silverwolf/{chibi3d_v1,idle,run}/` 与 `weapons/`：仍被运行时配置或 `motion-review` 引用。
- `references/silverwolf/model3d/**/*.blend` 与 `model3d/source/`：重建链路的源头；1.2G 图集可重建，这些不可再生。

## 文档入口

- 当前状态与资源契约：[docs/PROJECT_STATUS_AND_ASSET_WORKFLOW.md](docs/PROJECT_STATUS_AND_ASSET_WORKFLOW.md)
- 后续路线与验收：[docs/PROJECT_ROADMAP.md](docs/PROJECT_ROADMAP.md)
- 实时 3D 判决与证据：[docs/plans/2026-10-31-realtime-comparison.md](docs/plans/2026-10-31-realtime-comparison.md)
- 运行说明：[public/README.md](public/README.md)

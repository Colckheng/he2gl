# tools 索引

脚本按用途分桶，命名前缀仍然保留（`build_` / `audit_` / `test_` …），桶内即用途。
Windows + Git Bash；Node ≥ 20（`npm test`）；Python 脚本依附 Blender，不独立运行。

## 入口

| 文件 | 用途 |
| --- | --- |
| `serve_realtime.cjs` | 本地 HTTP 服务（仓库根），实时 3D 对比页与正式页手工入口 |

## 分桶

| 目录 | 内容 | 文件数 |
| --- | --- | --- |
| `harness/` | 浏览器验证公共夹具：Chrome 启动、CDP 封装、静态服务器、键鼠辅助 | 2 |
| `build/` | 资产构建与导出：打包图集、生成清单、导出 GLB、运行时配置、环境与武器构建 | 25 |
| `audit/` | 审查页与证据包：模板页生成、探针、审计、验证包 | 44 |
| `test/` | 单测（`node:test`）与浏览器门禁（CDP） | 49 |
| `blender/` | Blender 动作库与脚本：`silverwolf_3d_library`、手势、道具、步态契约 | 10 |
| `data/` | 掩码、地标、序列规则等 JSON 数据 | 22 |
| `external/` | 桌面控制与 ChatGPT 采集脚本（成品外发流程） | 8 |
| `idle_pose_review/` | 待机候选逐帧审查页（静态页，非脚本） | 2 |

## 运行方式

```bash
npm run serve                     # 实时 3D 对比页 + 正式页本地入口
npm test                          # 13 个 node:test 单测文件（115 项）
npm run test:browser:realtime     # 实时对比五道门（需本机 Chrome/Edge）
node tools/test/test_training_environment_browser.cjs [输出目录]   # 训练场门禁
```

浏览器门禁通过 `tools/harness/capture_silverwolf_baseline.cjs` 启动无头 Chromium；
输出目录约定在 `references/silverwolf/review/<名称>_<日期>/`，已存在目录不会覆盖。

## 约束

- 脚本内的 `ROOT` 均按 `tools/<bucket>/<file>` 深度计算（Node 用 `../..`，Python 用 `parents[2]`）。
  新增脚本请沿用所在桶的写法；跨桶 Python 导入通过文件顶部的 `_sys.path` 引导块。
- `build/pack_3d_hd.py` 以 `public/assets/sprites/silverwolf/3d_v2/` 为输入生成 HD 图集，
  该目录是构建源，不是历史残留。
- 历史批次报告中的命令按当时路径记录；现行路径以本索引与各 README 为准。

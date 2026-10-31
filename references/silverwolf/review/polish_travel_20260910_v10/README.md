# Action Lab 位移专项

采集：2026-09-10；本索引补写：2026-09-12。file / HTTP 各 31 项，共 62 项检查通过。证据与冻结的测试脚本均保留，本索引不改动原报告或采样数据。

- [完整检查及 sourceHashes](report.json)
- [file 暂停截图](file_travel_paused.png) / [HTTP 暂停截图](http_travel_paused.png)
- [file 位移回放](file_travel_replay.json) / [HTTP 位移回放](http_travel_replay.json)：各 120 步，完整 JSON 一致，累计路程 530 世界像素。
- [本次测试脚本](test_runner.cjs)
- [最终可玩快照 v11](../polish_runtime_20260910_v11/snapshot/public/index.html)
- [第七批完整报告](../../../../docs/SILVERWOLF_SEVENTH_BATCH_REPORT.md)

实际运行源是 `polish_runtime_20260910_v10/snapshot/public`。该目录与最终 v11 的 public 字节完全相同，sourceHashes 已与 v11 及当前 public 校验；没有声称在 v11 上重新执行专项。

这是独立实验室的 `lab-linear-v1` 名义直线模型，非完整实战物理回放、连续碰撞或脚底接触验收。原地模式保留；到边界停止，轨迹最多 240 点，累计路程不截断。

此前的 `polish_travel_20260910_probe1` / `probe2` 保留相机暂停后取整漂移的失败结果，`probe3` / `probe4` 保留后续修正检查。最终通过数只统计本目录，不累计探针和历史批次。

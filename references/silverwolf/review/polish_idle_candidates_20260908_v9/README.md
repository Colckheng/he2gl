# 第六批候选审查页测试

file / HTTP 各 17 项，共 34 项通过。见 [report.json](report.json)，[file 截图](file_review.png)、[HTTP 截图](http_review.png)。

被测页面：[冻结只读审查包](../idle_breath_review_20260908_v1/index.html)。该包按原字节保存基准、三张候选、提示词和元数据；11 项包内文件 hash 全部一致（清单自身不作自指 hash）。

验证了暂停、手动切帧、600ms 硬切闪看、候选切换、1×/0.32× 固定整画布、背景切换、无叠帧、输入边界与缺图失败提示。实际 Canvas drawImage 调用被只读记录以检查源图未被裁边、各栏目标坐标一致、globalAlpha=1。缺图夹具故意不复制 candidate_01.png，其错误单独记录为 expectedMissingAssetErrors；正常页面没有浏览器错误。

publicIntegrity 与第五批 v8 清单逐一比较：123 个 public 文件完全相同，新增/删除/改变均为 0；本批没有运行时修改。审查脚本本身不实例化 Phaser，也没有存储或网络写入代码。本测试不宣称素材美术通过。

`test_runner.cjs` 是本次实际执行脚本的副本；`missing_asset_fixture` 是新建的故障夹具，不是丢失了原始候选。

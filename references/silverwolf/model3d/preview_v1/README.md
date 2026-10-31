# 银狼 3D 转 2D：第一张视角样图

- `silverwolf_down_right.png`：768×768 RGBA 透明图，右下方向，原模型比例。
- `silverwolf_preview.blend`：已打包纹理的可编辑工程，包含骨骼、放松站姿、材质、灯光和正交镜头。
- `preview_settings.json`：固定镜头参数、缩放和脚底参考点。

使用用户提供的根目录模型压缩包，模型编辑署名为神帝宇，版权署名为 miHoYo。原包使用规则见 `../source/星穹铁道——银狼/使用规则.txt`，注明允许改造，禁止商用及模型二次配布。本目录为本地效果验证，未发布模型。

导入环境：Blender 5.2.2 LTS、MMD Tools 4.5.14。插件仅从本项目的 vendor 目录加载，没有保存到用户默认插件配置。导入488根骨骼、1个网格，11张纹理均可读取，包含插件随附的2张共用toon纹理。

本轮仅完成静态预览；未制作动作、未验证动作切换、未改造为Q版。后续所有方向与动作需共用固定镜头缩放和脚底参考点，不能逐帧按可见包围盒重新适配大小。

复现脚本：项目 `tools/silverwolf_blender_import.py` 和 `tools/silverwolf_blender_preview.py`。后者从导入工程开始，重建本目录的预览工程和图片。

# 银狼四类相对步态小样

制作：2026-09-27；交付记录：2026-09-29。身体朝右，步枪持械；前进、后退、左侧移、右侧移共96帧。新动作仅在[对照页](index.html)，正式游戏图集未替换。完整结果见[批次B报告](../../../../docs/M1_BATCH_B_REPORT.md)。

## 资源与规则

- [可编辑工程](silverwolf_relative_gaits.blend)：四种步态各有body、face、root、weapon Action；名称映射见[action_library.json](action_library.json)。在Blender中选择同一步态的四个动作通道一起播放；默认显示前进，50FPS时间基准。
- [作者参数](authoring_contract.json)：固定768画布、正交镜头3.5、原点(0.5,0.7)、显示缩放0.5463414634146342、屏幕世界速度315。
- frames/保留每步态24张原生透明帧及逐帧枪口/握点；atlases/为去除共同透明边缘后的图集。[样板清单](sample_manifest.json)记录sourceSize恢复所需的packedFrame，禁止按不同轮廓缩放。
- [支撑脚测量](support_motion.json)、[保存工程验证](saved_action_validation.json)、[打包验证](atlas_validation.json)、[浏览器验证](review_check.json)。
- [浏览器固定相位对照](contact_sheet.html)、[原生帧概览](contact_sheet.jpg)。预览使用真实导出像素，不重新绘制人物。

前进保留既有标定；后退重新设置接触比例、步幅和抬脚；侧移沿实际模型地面方向制作前后错位交叉步，保持支撑段匀速。俯角30°导致上下屏幕移动的模型地面速度更快，对应侧移周期285.44ms；前进607.15ms、后退444.01ms。

当前测量仅覆盖四条轴向路径、连续骨骼支撑脚踝；没有验证全部鞋面接触、网格穿插或64种移动/身体组合。侧移播放较快，后续跑射和收步接入仍需实际观感检查。

## 重建

从项目根目录运行：

```powershell
& 'D:\Steam\steamapps\common\Blender\blender.exe' --background --python tools/build_relative_gait_sample.py -- --mode all
& 'C:\Users\hengxing\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' tools/pack_relative_gait_sample.py
& 'C:\Users\hengxing\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' tools/build_relative_gait_review.py
node tools/check_relative_gait_review.cjs
```

生成器复用现有模型与骨骼工具，输出只在本目录。probe仅测量；render仅导出帧；build仅存可编辑动作并重新打开验证；all运行全部。渲染中断可使用--resume；脚本/作者参数指纹变化会拒绝混用旧帧。修改骨骼源或依赖工具后应完整重建，当前尚非通用增量构建系统。

attempt_01_contract.json与attempt_01_support_motion.json保留失败的侧移大步幅测量，不计为完成结果；review_failure.png为初次页面检查失败留档，最终以review_check.json为准。

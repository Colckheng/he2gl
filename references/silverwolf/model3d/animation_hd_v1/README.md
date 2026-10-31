# 银狼原生高清动作资源

这套资源从同一 Blender 模型直接渲染 768×768 透明帧，包含 47 个动作 × 8 方向及 32 组收步图集，共 408 图集、9,016 帧。

逻辑画布仍为 768×768，原点为 (0.5, 0.7)，显示缩放为 0.5463414634146342。与旧版的 384×384 × 1.0926829268292684 占用相同世界尺寸。每个图集使用所有帧透明轮廓的并集加 4 像素留白，`packedFrame` 保存其位置；Phaser 按完整 sourceSize 恢复帧注册。没有按姿势拉伸或归一化人物高度。

`atlas_validation.json` 记录每个原生帧与图集的校验和、轮廓范围、固定裁切位置、尺寸、完整性以及边缘留白。所有图集限制在 4096×4096 内。`settle_endpoint_validation.json` 验证 512 个高清收步端点。

当前 408 图集、9,016 原生帧全部通过，缺失和错误均为 0；PNG 共约 478.2 MiB，最大图集边长 3280。移除共同透明边缘后，整库解码面积比旧版减少约 54%；游戏仍按需加载，缓存上限 32 张图集，不会一次载入整库。

## 最终验证

- `../../review/runtime_hd_validation_20260926.json` 汇总 file/HTTP、训练场/正式任务的 54 项实键移动检查和 16 项任务回归：跑步、转向、收步、重启、射击打断、撞墙、冲刺、死亡保持及重开通过。四种组合均为 0 跑步资源闪帧、0 收步资源缺失。
- `../../review/trimmed_3d_browser_hd_v2/report.json`：Canvas/WebGL 下完整画布与带裁切元数据的图集具有相同角色注册、脚底、碰撞和武器坐标。Canvas 像素一致；WebGL 存在极少量 1/255 的纹理坐标量化差异。
- `../../review/clarity_display_after_hd_verified/report.json`：56 项显示检查通过，覆盖 file/HTTP、DPR 1/1.25/2、训练场/正式任务、窗口缩放、真实鼠标与设备密度变化。
- 同目录 `text_density.json`：8 项高分屏提示文字检查通过；`comparison.png` 是同动作、同帧、同显示尺寸的真实浏览器前后对照。
- `tools/test/test_pack_3d_hd.py` 6 项打包测试；角色与运行规则 16 项单元测试通过，runtime 生成配置同步检查通过。

## 重建

在项目根目录，用 Blender Python 执行：

```
tools/blender/silverwolf_3d_library.py -- --mode all --frame-size 768 --output references/silverwolf/model3d/animation_hd_v1
tools/blender/silverwolf_3d_library.py -- --mode stops --frame-size 768 --output references/silverwolf/model3d/animation_hd_v1
```

可使用 `--directions` 或 `--actions` 分组；`--resume` 只适用于姿势和渲染参数均未改变的中断续跑。

完成后，用含 Pillow 的宿主 Python 执行 `tools/build/pack_3d_hd.py --complete`。打包器只有在全部帧通过后才生成本目录的候选 `manifest.json`，不会直接覆盖游戏的当前清单。将通过审核的候选同步为 `public/assets/data/silverwolf_3d_actions.json` 及同名 JS 后，执行 `node tools/build/build_runtime_config.cjs` 与 `--check`。

打包器支持以已经发布的高清清单重建，缩放不会重复减半。`tools/build/build_3d_manifest.py` 也保留已发布的高清布局。

原生帧源保留在 `frames/`，可编辑骨骼动作工程仍是 `../animation_v2/silverwolf_all_actions.blend`。模型署名及使用限制沿用源模型；没有外部发布。

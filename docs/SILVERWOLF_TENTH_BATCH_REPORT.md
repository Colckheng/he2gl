# 第十批报告：右向站姿透明小样

日期：2026-09-13。本批推进既定美术小样路线，不改变玩法。brainstorming 用于核对已批准的“先单方向小样，再扩展”范围；imagegen 用于姿态制作；两次 RGB 输出之后，用户明确授权新候选限定脚本背景遮罩。没有自动转用 CLI/API，没有直接替换游戏素材。

## 这次实际完成了什么

1. 以内置 imagegen 编辑当前右向跑步首帧，得到双脚承重、手臂放松的站姿候选 v1；头部大小更接近跑步参考，而不是继续缩放旧小头站姿。
2. v1 和仅请求修透明的 v2 都是 1254×1254 RGB，透明像素为 0。v2 还改动马尾空隙、袖章等非背景细节，两张均未按原输出接入。
3. 用户回复“允许新候选限定遮罩处理”后，对 v1 做逐块背景遮罩。最终得到原尺寸 RGBA：背景遮罩内 1,228,102 个像素 alpha 变为 0，约占 78.10%；全部 RGB 字节不变，遮罩外 RGBA 完全等于源图。
4. 补上马尾与手臂缝隙漏清，缩小错误画宽的保护区；深色、浅色背景下复核头发、衣领、皮肤、双手和两只鞋底。没有启用全图外缘白色带清理，没有删除不确定的浅色发丝。
5. 保存 0.32× 同尺度站跑硬切对照：旧站姿、新透明候选分别接相同跑步帧，完整画布映射到 768 逻辑单位仅用于显示。未生成 768 运行图，也未伪造中间帧。

## 当前结论与未完成部分

透明候选可继续用作姿态审查，但还不能把它当成已验收的完整动作。头部大小有改善，站跑硬切仍有姿态和重心跳变；袖章、腰带等细节与跑步参考仍有差异。没有专用持枪手臂，武器悬浮与遮脸未修复。

用户本次遮罩授权明确“不直接替换游戏素材”。因此当前 public 的 161 个文件与第九批 v14 全部一致，包括全部 142 张 PNG；没有覆盖原图或升级视觉验收状态。刷新游戏不会看到这张候选，这一轮的新结果在小样包中。

## 交付与来源

- [透明小样包与全部入口](../references/silverwolf/review/right_stance_mask_20260913_v1/README.md)
- [透明 PNG，1254×1254](../references/silverwolf/review/right_stance_mask_20260913_v1/frames/right_stance_v1_masked.png)
- [深色背景检查](../references/silverwolf/review/right_stance_mask_inspect_20260913_v1/dark.png) / [浅色背景检查](../references/silverwolf/review/right_stance_mask_inspect_20260913_v1/light.png)
- [站跑硬切 GIF](../references/silverwolf/review/right_stance_transition_20260913_v1/stand_run_compare.gif) / [静态对照](../references/silverwolf/review/right_stance_transition_20260913_v1/stand_run_compare.png)
- 内置生图提示词：[v1 姿态编辑](../references/silverwolf/review/right_stance_20260913_v1/prompt.md)、[v2 透明修正](../references/silverwolf/review/right_stance_20260913_v2/prompt.md)。原输出、输入副本、尺寸/alpha/hash 均在对应目录。
- 限定遮罩配方：tools/data/right_stance_masks_20260913_v1.json；九个人物检查点、多处独立背景种子和保护多边形均记录。原 RGB、遮罩、输出与处理工具 hash 保存在小样包。
- 仅用于预览的人工鞋底参考点为 (669,1182)、(863,1158)，不等于自动脚底接触检测。绘制时完整画布统一映射后，参考均值落到既有 +48 阴影参考面；原点并未写入运行配置。

## 本次验证

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| RGB 保留、遮罩外像素、精确 alpha 变更、画布一致性 | 5 / 5 | right_stance_mask_inspect_20260913_v1/report.json |
| Python 工具与新候选配方回归 | 28 / 28 | 同目录 python_tests.txt |
| 既有 Node 规则/配置单测 | 43 / 43 | 同目录 node_tests.tap |
| 素材、配方、来源、对照与当前运行文件核验 | 17 / 17 | 同目录 closeout.json |

路径前缀均为 references/silverwolf/review/。本批没有修改运行文件，未重跑或重复计入第九批的 408 项浏览器检查，也未创建虚假的新可玩版本。所有数值通过都不能代替动态、美术与用户试玩验收。

复验：`node tools/audit/verify_right_stance_package.cjs NEW_JSON_FILE`；像素与工具回归：`python -m unittest discover -s tools -p 'test_*.py'`。所有输出命令使用新目录/新文件，不覆盖旧证据。

## 保留的失败

- v1、v2 内置生图：假透明 RGB，完整保留。v2 非背景重画同样记录，不继续把它作为新身份基准。
- mask probe1：马尾封闭缝隙、手臂缝隙漏清，保护区域过宽；结果保留。
- mask probe2：背景种子 (395,369) 实际落在紫色头发边线上，工具直接拒绝，未输出处理图。失败记录及配方保留，未通过放宽阈值绕过检查。
- mask probe3：改为已核对的空隙种子并修正保护边界，通过视觉复核。随后以相同像素规则生成最终 v1 小样包。

## 接下来

先校准这张中性小样的衣饰细节，制作明确的起步/收步过渡与持枪手臂小样，再做同镜头检查；通过后才按独立版本接入。完整八方向造型、呼吸动画和武器融合仍未完成。原图、失败候选、日志和旧可玩快照继续保留。

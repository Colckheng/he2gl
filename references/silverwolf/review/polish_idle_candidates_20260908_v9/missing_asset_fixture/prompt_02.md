# 轻吸气候选 v2 / 透明提取

模式：内置 imagegen 编辑，未使用 CLI/API。

输入（唯一编辑目标）：`references/silverwolf/review/idle_breath_candidate_20260908_v1/inhale.png`。

最终提示词：

```text
Use case: background-extraction
Input image 1: EDIT TARGET. This is a single game sprite with an unwanted baked gray/white checkerboard backdrop.
Primary request: remove only the checkerboard background and output actual transparent RGBA PNG. Every empty pixel outside the character and in openings must have alpha 0. No checkerboard pattern may remain in the transparent area.
Invariants: preserve the character exactly as in this image, unchanged in all RGB details and placement. Preserve full square 1254x1254 canvas, identical empty margins, same figure size, no recentering and no cropping. Do not repaint or restyle the person. Keep every boot, leg, hand, eye, clothing detail and hair strand in its present position. Keep natural antialiasing only at the character edges; no scattered low-alpha pixels across the background.
Avoid: new art, checkerboard/solid replacement background, shadow, glow, outline changes, scale changes or movement.
Return one genuinely transparent RGBA PNG, not a preview of transparency.
```

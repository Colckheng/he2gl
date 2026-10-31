# 轻吸气候选 v3 / 再次透明提取

模式：内置 imagegen 编辑，未使用 CLI/API。

输入（唯一编辑目标）：`references/silverwolf/review/idle_breath_candidate_20260908_v1/inhale.png`。v2 仍是 RGB，故回到 v1，复用第五批成功的精简透明提取提示词。

最终提示词：

```text
Use case: background-extraction.
Input: one existing standing character sprite, edit target.
Extract the existing character onto a genuinely transparent RGBA PNG. Preserve all character details, exact pose, full-canvas position, character scale, framing, colors and proportions unchanged. Only remove the surrounding gray and white patterned background, including the spaces between hair strands, legs and accessories. Empty background pixels must be alpha zero. Clean antialiased character edges, no stray speckles or halos. Keep the same square full canvas; do not crop, zoom, recenter or redraw the character. No text or additional objects.
```

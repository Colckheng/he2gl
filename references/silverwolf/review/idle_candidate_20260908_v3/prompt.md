# 右下中性站姿 v3 — 内置 imagegen

输入 1：public/assets/sprites/silverwolf/run/silverwolf_run_down_right_00_v2.png（身份/比例参考）。
输入 2：../idle_candidate_20260908_v2/silverwolf_idle_down_right_candidate_v2.png（站姿意图参考）。
原输出：C:/Users/hengxing/.codex/generated_images/01a06f96-7106-71e2-ad78-9a58ca620569/exec-90575880-ffbd-4bd6-8ce6-4499e27b526e.png

## 完整提示词

Use case: identity-preserve.
Asset type: ONE transparent 2.5D chibi game character neutral idle sprite.
Image 1 is the primary edit target and the exact identity, drawing style, proportions, clothing, camera elevation and full-canvas registration reference. Image 2 is ONLY a reference for the relaxed standing action; do NOT copy its longer-looking torso, larger framing or its stray edge pixels.
Primary request: change Image 1's RUNNING POSE into a neutral planted standing pose facing down-right at the same elevated three-quarter camera. Keep its head and face size, short compact torso, short chibi limbs, costume design and delicate original linework. Straighten the torso moderately, lower both legs and put both boot soles on the ground, arms comfortably lowered with empty hands. Keep the body compact; do not make the character taller by lengthening the torso or legs. Two arms, two legs, balanced weight, one boot slightly ahead.
Invariants: original silver-gray high ponytail, black bow with blue-purple dots, iridescent goggles above forehead, gray eyes, white collar, short black jacket, black shorts/belts, purple-blue sash, fingerless gloves, black-purple boots. Match original Image 1, not a redesigned adult/taller figure.
Framing: retain the generous original empty top and left margins. Full square canvas; request 768x768 RGBA PNG. If a different square raster size is required, keep the SAME normalized layout and character scale relative to the FULL CANVAS: ground/lowest sole at about 93% image height, head width about 29% of canvas. Character stands with feet centered near x=56% canvas width. No tight cropping or auto-fit to the bounding box. Whole character and accessories inside frame. Do not force the standing hair-bow top to equal the running pose if that would distort proportions.
Background: ACTUAL alpha transparency, all empty exterior pixels alpha=0, not an illustration of a checkerboard. Clean anti-aliased silhouette without colored halos, isolated speckles, or semi-transparent noise outside the character.
No text, watermark, grid, labels, ground, cast shadow, weapon, duplicate character or sprite sheet.

# 轻吸气候选 v1

模式：内置 imagegen 编辑，未使用 CLI/API。

输入（唯一编辑目标）：`public/assets/sprites/silverwolf/idle/silverwolf_idle_down_right_00_v1.png`。

最终提示词：

```text
Use case: precise-object-edit
Asset type: one exact next animation keyframe for an existing 768x768 transparent RGBA game sprite.
Input image 1: EDIT TARGET, the currently approved neutral standing Silver Wolf sprite. This is the actual frame to modify, not inspiration for a redraw.
Primary request: make only a very subtle inhalation pose by lifting the jacket shoulders and upper chest by about 3 pixels in the original 768x768 coordinates, with a tiny natural rise of the fur collar. Keep the abdomen/waist anchored. The hands may follow by at most 1 pixel. The character is calmly breathing while standing still.
Composition/framing: preserve EXACT full square canvas framing, all empty margins, same camera and elevated down-right three-quarter facing, same character size and position.
Invariants: preserve the original face, gaze, silver hair silhouette, glasses, hair bow, every costume detail and coloring. Entire head and ponytail stay unchanged. Pelvis, legs, both boots and both sole contact points stay exactly fixed. Lower hanging purple straps stay unchanged. Only subtle local jacket/upper torso/fur-collar articulation. Do not widen or enlarge the head, do not shift or scale the figure, do not translate the image, do not change either foot.
Scene/backdrop: preserve real transparent alpha. Return a standalone PNG with genuine RGBA transparency and clean transparent margins. Never paint a checkerboard, black, white or colored background.
Avoid: new pose, redrawing character identity, moved boots, full-body scaling/stretching, outline glow, new props, ground shadow, text, border, sprite sheet or multiple views.
Return only this single breathing-in sprite, ideally 768x768.
```

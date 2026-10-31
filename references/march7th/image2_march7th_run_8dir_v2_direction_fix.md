# IMAGE2 REQUEST - March 7th 8 Direction Run Sheet v2 Direction Fix

Please strictly use **image2** to generate the requested game sprite sheet.

Important:
- You must use image2.
- Do not answer with a plan.
- Do not explain the workflow.
- Do not ask follow-up questions.
- If image2 is unavailable, reply only: `IMAGE2_UNAVAILABLE`
- If image2 is available, generate the image directly.

Uploaded references:
1. `march7th_reference_contact_sheet.jpg`
   - Official March 7th Preservation identity reference.
2. `chatgpt_image_05_1254x1254.png`
   - Approved March 7th style-lock generated in the previous round.
   - Preserve the same face, pink hair, blue-white-pink outfit, waist camera, flowers, and semi-chibi 2.5D paper-doll style.
3. `chatgpt_image_11_887x1774.png`
   - Previous run sheet attempt.
   - Use it only as a style/scale reference.
   - Do not copy its direction mistakes.
4. `silverwolf_action_normalized_8dir_contact_v1.png`
   - Correct direction-row reference for the runtime.

Generate exactly **one image**:

`march7th_run_8dir_4f_sheet_v2`

Production sprite sheet requirements:
- 8 rows x 4 columns.
- Pure green background: `#00ff00`.
- No labels, no text, no borders, no UI, no shadows, no scenery.
- Four running frames per row.
- Same character scale and foot baseline across all 32 frames.
- Default March 7th Preservation outfit.
- No weapon in hands.
- No bow weapon.
- No sword, no red blade, no red weapon-like strip behind the waist.
- Keep only the turquoise camera as the clear accessory.

Critical direction row order and readability:
1. `right`
   - Exact right side profile.
   - Face points to screen right.
2. `up_right`
   - Back-facing right diagonal.
   - Mostly back of head, back shoulder, back of outfit visible.
   - Do not show full face or chest.
   - This row must not look like down_right.
3. `up`
   - Exact back view, facing away from camera.
4. `up_left`
   - Back-facing left diagonal.
   - Mostly back of head, back shoulder, back of outfit visible.
   - Do not show full face or chest.
   - This row must not look like normal left.
5. `left`
   - Exact left side profile.
   - Face points to screen left.
6. `down_left`
   - Front-facing left diagonal.
   - Face/chest partially visible, moving toward screen lower-left.
7. `down`
   - Exact front view, facing camera.
8. `down_right`
   - Front-facing right diagonal.
   - Face/chest partially visible, moving toward screen lower-right.
   - This row must not repeat right; it must clearly be more front-facing than row 1.

Identity locks:
- Short pale pink hair with soft outward tips.
- Bright cyan-pink eyes.
- Blue-white sailor-style collar and white sleeves.
- Blue waist bow.
- Black-blue skirt.
- Flower motifs.
- Blue shoes.
- Small turquoise camera at waist.
- Cheerful but readable game sprite expression.

Quality priorities:
- Direction accuracy is more important than adding costume detail.
- Keep character identity stable across every row.
- Keep the animation usable as a Phaser top-down run cycle.

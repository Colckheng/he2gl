# IMAGE2 REQUEST - March 7th 2.5D Run Sprite Sheet v1

Please strictly use **image2** to generate the requested game art.

Important:
- You must use image2.
- Do not answer with a plan.
- Do not explain the workflow.
- Do not ask follow-up questions.
- If image2 is unavailable, reply only: `IMAGE2_UNAVAILABLE`
- If image2 is available, generate the images directly.

Uploaded references:
1. `march7th_reference_contact_sheet.jpg`
   - Official March 7th Preservation visual reference.
   - Preserve these identity features: pale pink short hair, bright cyan-pink eyes, cheerful face, blue-white-pink outfit, sailor collar, blue bow at waist, black-blue skirt, white sleeves, flower motifs, blue shoes, small turquoise camera at waist.
   - Use the default Preservation outfit, not March 7th's sword outfit.
2. `silverwolf-style-lock-v1.png`
   - Runtime art style reference.
   - Match this semi-chibi 2.5D paper-doll game sprite style, thick clean outlines, compact proportions, readable head, simplified costume details.
3. `silverwolf_action_normalized_8dir_contact_v1.png`
   - Runtime animation sheet reference.
   - Match this game scale, direction row logic, foot baseline consistency, frame spacing, and sprite readability.

Generate exactly **two images**:

Image A: `march7th_style_lock_v1`
- A compact style-lock concept sheet for March 7th in the same game sprite style.
- Include front view, back view, side-view head, palette swatches, and the small turquoise camera accessory.
- No weapon in hands.
- No bow weapon.
- White or very light neutral background is acceptable for this concept sheet.

Image B: `march7th_run_8dir_4f_sheet_v1`
- A production sprite sheet for direct game processing.
- 8 rows x 4 columns.
- Row order from top to bottom:
  1. right
  2. up_right
  3. up
  4. up_left
  5. left
  6. down_left
  7. down
  8. down_right
- Four frames per row, left to right: run frame 01, 02, 03, 04.
- Character must be March 7th default Preservation outfit.
- Same semi-chibi 2.5D paper-doll sprite style as the Silver Wolf runtime sheet.
- No weapon in hands.
- No large bow weapon.
- Keep the small waist camera accessory visible when possible.
- Every frame must keep the same character size, same head/body ratio, same foot baseline, same costume identity.
- Use a flat pure green background: `#00ff00`.
- No shadows, no ground oval, no scenery, no text labels, no UI, no borders.
- Each grid cell must contain exactly one complete character frame.
- Leave enough green margin so later frame splitting will not cut hair, sleeves, camera, skirt, shoes, or motion pose.

Quality priorities:
- Stable March 7th identity across all 32 frames.
- Smooth running cycle.
- Correct 2.5D direction readability.
- Consistent scale with the provided Silver Wolf runtime sheet.
- Clean silhouette suitable for a Phaser top-down shooter.

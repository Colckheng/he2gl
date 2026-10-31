# Right stance v2: alpha correction only

Tool: built-in imagegen, edit.
Input: references/silverwolf/review/right_stance_20260913_v1/candidate.png.
Use case: background-extraction.

Remove the painted gray-and-white checkerboard BACKGROUND from this existing sprite and output a genuinely transparent PNG with an RGBA alpha channel. The checkerboard currently consists of opaque colored pixels; it is NOT transparency. Make every background/checkerboard pixel alpha 0. Do not output any checkerboard pattern, white/black fill, texture, floor, light outline or shadow.

Change ONLY the background/transparency. Preserve this exact single character's pose, face, hair, goggles, jacket, pale fluffy collar, hands, shorts, exposed skin, purple hanging fabric and both boots. Preserve the existing canvas framing, character size and proportions. Clean alpha boundaries must follow the outer dark ink outline without erasing pale hair/collar, skin or white boot soles. Preserve enclosed transparent gaps around the arms, legs and ponytail as real alpha too. Do not repaint, add details or substitute another standing character. No text, no sheet, no duplicates.

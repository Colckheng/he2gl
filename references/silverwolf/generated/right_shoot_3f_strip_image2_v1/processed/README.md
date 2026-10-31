# Silver Wolf Right Shooting 3F v1

Status: approved first-pass right-direction shooting strip.

Source:
- `..\silverwolf_hacker_handcannon_image2_v3_option_1_2172x724.png`

Processed outputs:
- `silverwolf_shoot_right_3f_strip_v1_transparent.png` - transparent full strip after chroma-key removal.
- `frames\silverwolf_shoot_right_00_v1.png` - aim / charge.
- `frames\silverwolf_shoot_right_01_v1.png` - fire peak.
- `frames\silverwolf_shoot_right_02_v1.png` - recoil / recover.
- `demo\silverwolf_shoot_right_3f_preview_sheet_v1.png` - static preview sheet.
- `demo\silverwolf_shoot_right_3f_preview_v1.gif` - looped animation preview.
- `demo\silverwolf_shoot_right_3f_run_compare_v1.png` - comparison with existing right-run frame.

Notes:
- The strip is 2172x724 and splits cleanly into three 724x724 cells.
- Final frames are normalized to 768x768 transparent PNGs.
- This is a moving-fire style shoot animation: the legs keep some forward motion while the hand cannon fires.
- Good enough as the seed for extending right-facing combat animation. If a stationary firing stance is required later, generate a separate idle-shoot strip.


# Silver Wolf Shoot Left 3F - image2 v1

## Source

- Raw image2 strip: `../silverwolf_hacker_handcannon_image2_v3_option_1_1994x789.png`
- Direction target: `run_8dir_v2/frames/silverwolf_run_left_00_v1.png`
- Timing reference: `right_shoot_3f_strip_image2_v1/processed/demo/silverwolf_shoot_right_3f_preview_sheet_v1.png`
- Weapon identity reference: `integrated_right_shoot_seed_image2_v2_refine/processed/silverwolf_integrated_right_shoot_seed_v2_frame_768.png`

## Processing

- Chroma key removed from green background (`#03f906`).
- Raw transparent strip written to `silverwolf_shoot_left_3f_strip_v1_transparent.png`.
- Split into three slots with x-bounds `[0, 665, 1329, 1994]`.
- Normalized output frames are 768x768 transparent PNGs.
- Output anchor is tuned for the existing 768x768 Silver Wolf run frame canvas.

## Outputs

- `frames/silverwolf_shoot_left_00_v1.png` - aim / charge
- `frames/silverwolf_shoot_left_01_v1.png` - fire peak
- `frames/silverwolf_shoot_left_02_v1.png` - recoil / recover
- `demo/silverwolf_shoot_left_3f_preview_sheet_v1.png`
- `demo/silverwolf_shoot_left_3f_preview_v1.gif`
- `demo/silverwolf_run_to_shoot_left_preview_v1.gif`
- `demo/silverwolf_run_to_shoot_left_contact_v1.png`

## QA Notes

- Direction reads as true left / west.
- Integrated weapon stays attached to the character and points left in all three frames.
- Frame 01 has the clearest muzzle flash and reads as the fire peak.
- The weapon makes the frame wider than run-only sprites, but character scale remains close enough for the current integrated-weapon shooting set.

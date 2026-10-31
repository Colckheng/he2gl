# Silver Wolf Shoot Down-Left 3F - image2 v1

## Source

- Raw image2 strip: `../silverwolf_hacker_handcannon_image2_v3_option_1_1996x788.png`
- Direction target: `run_8dir_v2/frames/silverwolf_run_down_left_00_v1.png`
- Timing reference: `left_shoot_3f_strip_image2_v1/processed/demo/silverwolf_shoot_left_3f_preview_sheet_v1.png`
- Diagonal perspective reference: `up_left_shoot_3f_strip_image2_v1/processed/demo/silverwolf_shoot_up_left_3f_preview_sheet_v1.png`
- Weapon identity reference: `integrated_right_shoot_seed_image2_v2_refine/processed/silverwolf_integrated_right_shoot_seed_v2_frame_768.png`

## Processing

- Chroma key removed from green background (`#00ff00`).
- Raw transparent strip written to `silverwolf_shoot_down_left_3f_strip_v1_transparent.png`.
- Split into three slots with rounded-third x-bounds `[0, 665, 1331, 1996]`.
- Normalized output frames are 768x768 transparent PNGs.
- Cells are centered on the existing 768x768 Silver Wolf sprite canvas without scaling.

## Outputs

- `frames/silverwolf_shoot_down_left_00_v1.png` - aim / charge
- `frames/silverwolf_shoot_down_left_01_v1.png` - fire peak
- `frames/silverwolf_shoot_down_left_02_v1.png` - recoil / recover
- `demo/silverwolf_shoot_down_left_3f_preview_sheet_v1.png`
- `demo/silverwolf_shoot_down_left_3f_preview_v1.gif`
- `demo/silverwolf_run_to_shoot_down_left_preview_v1.gif`
- `demo/silverwolf_run_to_shoot_down_left_contact_v1.png`

## QA Notes

- Direction reads as down-left / southwest, with a front-left character angle.
- Integrated weapon stays attached to the character and points down-left in all three frames.
- Frame 01 and 03 are clean aim/recover poses; frame 02 has a clear cyan fire peak.
- Existing run frames include a ground shadow while this shooting strip is transparent-only. Keep that difference in mind when adding engine-side shadows.

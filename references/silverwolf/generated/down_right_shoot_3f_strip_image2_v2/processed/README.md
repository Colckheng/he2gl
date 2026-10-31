# Silver Wolf Shoot Down-Right 3F - image2 v2

## Source

- Raw image2 strip: `../silverwolf_hacker_handcannon_image2_v3_option_1_1942x809.png`
- Direction target: `run_8dir_v2/frames/silverwolf_run_down_right_00_v1.png`
- Front perspective reference: `down_shoot_3f_strip_image2_v1/processed/demo/silverwolf_shoot_down_3f_preview_sheet_v1.png`
- Timing reference: `right_shoot_3f_strip_image2_v1/processed/demo/silverwolf_shoot_right_3f_preview_sheet_v1.png`
- Weapon identity reference: `integrated_right_shoot_seed_image2_v2_refine/processed/silverwolf_integrated_right_shoot_seed_v2_frame_768.png`

## Processing

- Chroma key removed from green background (`#00ff00`).
- Raw transparent strip written to `silverwolf_shoot_down_right_3f_strip_v2_transparent.png`.
- Split into three slots with rounded-third x-bounds `[0, 647, 1295, 1942]`.
- Normalized output frames are 768x768 transparent PNGs.
- v2 was scaled up by 1.17x after splitting and aligned to a 665px bottom visual anchor to match the accepted shooting set.

## Outputs

- `frames/silverwolf_shoot_down_right_00_v2.png` - aim / charge
- `frames/silverwolf_shoot_down_right_01_v2.png` - fire peak
- `frames/silverwolf_shoot_down_right_02_v2.png` - recoil / recover
- `demo/silverwolf_shoot_down_right_3f_preview_sheet_v2.png`
- `demo/silverwolf_shoot_down_right_3f_preview_v2.gif`
- `demo/silverwolf_run_to_shoot_down_right_preview_v2.gif`
- `demo/silverwolf_run_to_shoot_down_right_contact_v2.png`

## QA Notes

- Direction reads as down-right / southeast, slightly side-favored but still clearly below-horizontal.
- Integrated weapon stays attached to the character and points down-right in all three frames.
- v1 was rejected because the fire peak crossed a cell boundary and created cut fragments after three-way splitting.
- v2 resolves the cell-boundary issue; no chopped weapon or particle fragments are visible after splitting.
- Existing run frames include a ground shadow while this shooting strip is transparent-only. Keep that difference in mind when adding engine-side shadows.

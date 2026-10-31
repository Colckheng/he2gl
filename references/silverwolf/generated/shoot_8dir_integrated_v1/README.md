# Silver Wolf Integrated Shooting 8-Direction Set v1

Status: accepted canonical set for the current prototype pass.

This folder collects the adopted shooting frames into one game-facing location. Each frame is 768x768 transparent PNG, with Silver Wolf and her hacker handcannon baked together as one sprite.

## Contents

- `frames/` - 24 canonical shooting frames, 8 directions x 3 frames.
- `manifest.json` - frame size, direction order, timing, and source-version notes.
- `demo/silverwolf_shoot_8dir_3f_contact_v1.png` - all directions and all three shooting frames.
- `demo/silverwolf_shoot_8dir_fire_peak_compass_v1.png` - fire-peak frame in compass layout.

## Direction Order

1. `right`
2. `up_right`
3. `up`
4. `up_left`
5. `left`
6. `down_left`
7. `down`
8. `down_right`

## Frame Timing

- Frame `00`: aim / charge, 130ms
- Frame `01`: fire peak, 150ms
- Frame `02`: recoil / recover, 130ms

## QA Notes

- All 24 canonical frames were checked as 768x768 RGBA PNGs.
- `down_right` uses source v2; source v1 was rejected because the fire peak crossed the cell boundary after splitting.
- The run set currently includes ground shadows, while this shooting set is transparent-only. Prefer engine-side shadows for consistency.

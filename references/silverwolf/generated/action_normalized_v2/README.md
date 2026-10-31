# Silver Wolf Action Normalized v2

Status: applied to `public/assets/sprites/silverwolf`.

This pass improves the current prototype action feel without regenerating art:

- Run frames have the bright baked ground shadow removed.
- Run and shoot frames are shifted to a shared 720px lower visual boundary.
- Shooting frames are scaled by 1.14x before alignment to reduce the visible size mismatch against run frames.
- The original source sets are preserved in `run_8dir_v2` and `shoot_8dir_integrated_v1`.

## Outputs

- `run/` - 32 normalized run frames.
- `shoot/` - 24 normalized integrated weapon shooting frames.
- `demo/silverwolf_action_normalized_8dir_contact_v1.png` - run and shoot comparison sheet.
- `demo/game_after_action_normalize_idle.png` - browser idle verification.
- `demo/game_after_action_normalize_shoot.png` - browser moving-shoot verification.

## Remaining Issue

This pass fixes scale and anchor consistency, but it does not make the underlying animation fully smooth. The current animation still uses separate source generations:

- Run: 4 frames per direction.
- Shoot: 3 frames per direction.

For a stronger game feel, the next art pass should regenerate Silver Wolf actions from one locked action model:

- 6-frame run loops per direction.
- 5-frame moving-shoot loops per direction.
- Optional 3-frame stop / idle settle per direction.
- One consistent body size, foot anchor, shadow policy, and weapon placement across all actions.

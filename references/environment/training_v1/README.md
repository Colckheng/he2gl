# Training environment v1

Editable Blender source: `training_environment.blend`. Factory: `tools/build_training_environment.py`.
Modules: floor, north wall, west wall, waist-high cover, control console.

## Projection and scale

All models use the Silver Wolf camera rotation, three original softboxes and Standard view transform.
Ground axes are camera-screen horizontal and vertical, at a 30-degree camera elevation.
One Blender unit equals 119.882926829 display pixels horizontally and 59.9414634145 pixels along ground depth.
Native rendering is 2x display density, with `scale=0.5` for every module. PNG crops preserve this density.
The source overview camera is wider only to display all modules; rebuilding restores the fixed factory camera.

## Runtime interface

`public/assets/world/training-v1/manifest.js` defines `globalThis.SILVERWOLF_TRAINING_ASSETS`.
Each module provides texture key/path, native width/height, scale, origin, ground footprint, coverRect and occlusionY.
Footprint rectangles are display-world pixels relative to the ground-center anchor, not visual sprite bounds.
coverRect is an optional conservative screen silhouette for projectiles; physical collision uses footprint only.
occlusionY is the screen-ground front edge. Runtime should sort on this baseline and hide sprites only according to real object placement.
The floor is an exact seamless 320 x 160 display rectangle. Objects have transparent padding.
Objects contain intrinsic shading. The separate tile floor cannot receive their baked shadows, so the runtime adds restrained grounding shadows.

## Build

Run Blender in background with `--python tools/build_training_environment.py` from the repository root.
The generator reads the existing character source without modifying it and regenerates only this environment directory.
The saved source arranges module collections separately for editing; all rendered modules originate at ground (0,0,0).
Materials and geometry are authored in Blender, without image generation or downloaded assets.

"""Build editable, camera-matched environment modules and fixed-density sprites.

Blender --background --python tools/build_training_environment.py
No AI image generation or external textures. Dimensions are never normalized per object.
"""
import json
import math
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'references/silverwolf/model3d/proportion_comparison_v1/silverwolf_chibi.blend'
WORK = ROOT / 'references/environment/training_v1'
OUT = ROOT / 'public/assets/world/training-v1'
WORK.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)
DISPLAY_PPM = 768 * .32 / 2.05
NATIVE_PPM = DISPLAY_PPM * 2
CANVAS = 1536
SCALE = .5
U = Vector((1, -1, 0)).normalized()
V = Vector((-1, -1, 0)).normalized()

bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
scene = bpy.context.scene
camera = scene.camera
for obj in list(bpy.data.objects):
    if obj.type not in {'CAMERA', 'LIGHT'}:
        bpy.data.objects.remove(obj, do_unlink=True)
for col in list(bpy.data.collections):
    if not col.objects and not col.children:
        bpy.data.collections.remove(col)
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = scene.render.resolution_y = CANVAS
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
if hasattr(scene, 'eevee') and hasattr(scene.eevee, 'taa_render_samples'):
    scene.eevee.taa_render_samples = 64
camera.data.ortho_scale = CANVAS / NATIVE_PPM
camera.data.shift_x = camera.data.shift_y = 0
bpy.context.view_layer.update()
ground = world_to_camera_view(scene, camera, Vector((0, 0, 0)))
camera.data.shift_x += ground.x - .5
camera.data.shift_y += ground.y - .35
bpy.context.view_layer.update()
ground = world_to_camera_view(scene, camera, Vector((0, 0, 0)))
GROUND_PIXEL = (ground.x * CANVAS, (1 - ground.y) * CANVAS)
CAMERA_CONFIG = {'rotationEuler': list(camera.rotation_euler),
                 'elevationDegrees': 30, 'azimuthDegrees': -45,
                 'displayPixelsPerUnit': DISPLAY_PPM,
                 'nativePixelsPerUnit': NATIVE_PPM,
                 'sourceCharacterCamera': str(SOURCE.relative_to(ROOT)).replace('\\', '/'),
                 'colorTransform': scene.view_settings.view_transform}


def material(name, rgb, roughness=.6, metallic=.1, emission=0, noise=0):
    mat = bpy.data.materials.new('Training_' + name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if emission:
        bsdf.inputs['Emission Color'].default_value = (*rgb, 1)
        bsdf.inputs['Emission Strength'].default_value = emission
    if noise:
        tex = mat.node_tree.nodes.new('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value = 130
        ramp = mat.node_tree.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].color = tuple(c * (1 - noise) for c in rgb) + (1,)
        ramp.color_ramp.elements[1].color = tuple(c * (1 + noise) for c in rgb) + (1,)
        mat.node_tree.links.new(tex.outputs['Fac'], ramp.inputs[0])
        mat.node_tree.links.new(ramp.outputs[0], bsdf.inputs['Base Color'])
    return mat


M = {
    'floor': material('Satin floor', (.095, .135, .18), .8, .12, noise=.03),
    'grout': material('Floor seams', (.065, .085, .11), .8),
    'shell': material('Cool grey painted shell', (.27, .33, .4), .5, .22, noise=.015),
    'panel': material('Inset grey blue panels', (.155, .205, .27), .62, .15),
    'edge': material('Machined edge trim', (.40, .47, .53), .36, .5),
    'dark': material('Dark rubber recess', (.048, .069, .09), .8),
    'cyan': material('Cyan indicator', (.12, .6, .66), .4, .1, .7),
    'yellow': material('Safety ochre', (.79, .54, .10), .6),
    'screen': material('Console glass', (.018, .055, .077), .24, .18),
    'screenline': material('Screen cyan readouts', (.14, .58, .64), .3, .1, .9),
}
modules = {}
active = None


def point(u, v, z):
    return U * u + V * v + Vector((0, 0, z))


def box(name, at, dims, mat, bevel=.025):
    bpy.ops.mesh.primitive_cube_add(size=1, location=point(*at))
    obj = bpy.context.object
    obj.name = name
    # local X follows screen-right and local Y follows screen-down on the ground.
    obj.rotation_euler[2] = -math.pi / 4
    # A cube is mirror-symmetric, so local Y can point opposite V.
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(M[mat])
    if bevel:
        mod = obj.modifiers.new('Soft manufactured edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 3
        normal = obj.modifiers.new('Weighted face normals', 'WEIGHTED_NORMAL')
        normal.keep_sharp = True
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    active.objects.link(obj)
    return obj


def start(name, width, depth, height, collidable):
    global active
    active = bpy.data.collections.new('Module_' + name)
    scene.collection.children.link(active)
    modules[name] = {'collection': active, 'groundWidth': width, 'groundDepth': depth,
                     'height': height, 'collidable': collidable}
    return width / DISPLAY_PPM, depth / (DISPLAY_PPM * .5)


# Floor occupies an exact 320 x 160 display-pixel rectangle. No transparent border.
w, d = start('floor', 320, 160, 0, False)
box('Floor slab surface', (0, 0, -.014), (w, d, .028), 'floor', 0)
for u in [-w / 2 + .009, w / 2 - .009]:
    box('Subtle floor joint', (u, 0, .001), (.018, d, .002), 'grout', 0)
for v in [-d / 2 + .009, d / 2 - .009]:
    box('Subtle floor joint', (0, v, .001), (w, .018, .002), 'grout', 0)

w, d = start('wall_north', 320, 18, 2.30, True)
box('North wall structural shell', (0, 0, 1.15), (w, d, 2.30), 'shell', .035)
box('North wall base bumper', (0, d / 2 + .016, .13), (w, .08, .26), 'dark', .02)
box('North wall upper cap', (0, 0, 2.29), (w, d + .06, .10), 'edge', .025)
for idx in range(3):
    u = (idx - 1) * w / 3
    box('North inset panel %d' % idx, (u, d / 2 + .008, 1.23), (w / 3 - .075, .025, 1.73), 'panel', .015)
    box('Panel narrow upper trim %d' % idx, (u, d / 2 + .031, 1.95), (w / 3 - .22, .018, .022), 'edge', .004)
box('North cyan service light', (0, d / 2 + .03, .33), (w - .24, .023, .028), 'cyan', .006)
for side in [-1, 1]:
    box('North yellow safety tab', (side * (w / 2 - .07), d / 2 + .04, .62), (.08, .04, .32), 'yellow', .007)

w, d = start('wall_west', 18, 160, 2.30, True)
box('West wall structural shell', (0, 0, 1.15), (w, d, 2.30), 'shell', .03)
box('West wall upper cap', (0, 0, 2.29), (w + .06, d, .10), 'edge', .02)
box('West inner base bumper', (w / 2 + .015, 0, .13), (.07, d, .26), 'dark', .015)
box('West cap cyan light', (.006, 0, 2.347), (.025, d - .26, .006), 'cyan', .003)
for idx in range(4):
    v = (idx - 1.5) * d / 4
    box('West cap expansion joint %d' % idx, (0, v, 2.345), (w + .06, .024, .012), 'dark', .002)

w, d = start('cover', 144, 72, .98, True)
box('Cover rubber footing', (0, 0, .055), (w, d, .11), 'dark', .045)
box('Cover chamfered body', (0, 0, .49), (w - .05, d - .05, .84), 'shell', .07)
box('Cover inset top', (0, 0, .949), (w - .23, d - .22, .035), 'panel', .024)
for side in [-1, 1]:
    box('Cover raised end rail', (side * (w / 2 - .07), 0, .94), (.13, d - .10, .08), 'edge', .02)
    box('Cover yellow corner', (side * (w / 2 - .06), d / 2 - .012, .7), (.11, .025, .24), 'yellow', .01)
box('Cover recessed face', (0, d / 2 - .008, .48), (w - .38, .025, .46), 'dark', .018)
for idx in range(4):
    box('Cover face rib %d' % idx, ((idx - 1.5) * .17, d / 2 + .009, .48), (.07, .035, .34), 'panel', .008)
box('Cover service indicator', (-w / 2 + .24, d / 2 + .02, .78), (.14, .016, .025), 'cyan', .004)

w, d = start('console', 90, 56, 1.02, True)
box('Console foot', (0, 0, .045), (w, d, .09), 'dark', .035)
box('Console pedestal', (0, -.02, .44), (w - .18, d - .19, .8), 'shell', .05)
box('Console top rim', (0, 0, .9), (w + .02, d, .14), 'edge', .035)
box('Console glass top', (0, -.075, .977), (w - .1, d - .24, .018), 'screen', .012)
for idx, fraction in enumerate([.70, .43, .60, .28]):
    box('Console status row %d' % idx, (-.07, -.28 + idx * .105, .99), ((w - .22) * fraction, .022, .005), 'screenline', .002)
box('Console physical keyboard recess', (0, d / 2 - .11, .98), (w - .13, .13, .013), 'dark', .008)
for idx in range(5):
    box('Console tactile key %d' % idx, ((idx - 2) * .095, d / 2 - .11, .991), (.065, .061, .005), 'edge', .003)
box('Console front access recess', (0, d / 2 - .081, .45), (w - .35, .024, .37), 'panel', .015)
box('Console ready lamp', (.16, d / 2 - .059, .72), (.1, .015, .022), 'cyan', .003)


def crop_render(path, left, top, width, height):
    image = bpy.data.images.load(str(WORK / 'full_render.png'), check_existing=False)
    pixels = np.empty(CANVAS * CANVAS * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(CANVAS, CANVAS, 4)
    cropped = pixels[CANVAS - top - height:CANVAS - top, left:left + width, :].copy()
    result = bpy.data.images.new('Cropped module', width, height, alpha=True)
    result.pixels.foreach_set(cropped.ravel())
    result.filepath_raw = str(path)
    result.file_format = 'PNG'
    result.save()
    bpy.data.images.remove(result)
    bpy.data.images.remove(image)


manifest = {'version': 1, 'style': 'orthographic-prerendered-3d', 'camera': CAMERA_CONFIG,
            'scale': SCALE, 'modules': {}}
for name, definition in modules.items():
    for item in modules.values():
        item['collection'].hide_render = item is not definition
    if name == 'floor':
        width, height = 640, 320
        left = round(GROUND_PIXEL[0] - width / 2)
        top = round(GROUND_PIXEL[1] - height / 2)
    else:
        bpy.context.view_layer.update()
        corners = [world_to_camera_view(scene, camera, obj.matrix_world @ Vector(corner))
                   for obj in definition['collection'].objects for corner in obj.bound_box]
        left = math.floor(min(p.x * CANVAS for p in corners)) - 10
        right = math.ceil(max(p.x * CANVAS for p in corners)) + 10
        top = math.floor(min((1 - p.y) * CANVAS for p in corners)) - 10
        bottom = math.ceil(max((1 - p.y) * CANVAS for p in corners)) + 10
        width, height = right - left, bottom - top
    assert 0 <= left < left + width <= CANVAS and 0 <= top < top + height <= CANVAS, name
    scene.render.filepath = str(WORK / 'full_render.png')
    bpy.ops.render.render(write_still=True)
    path = OUT / (name + '.png')
    crop_render(path, left, top, width, height)
    ground_width, ground_depth = definition['groundWidth'], definition['groundDepth']
    footprint = {'x': -ground_width / 2, 'y': -ground_depth / 2, 'w': ground_width, 'h': ground_depth}
    origin = {'x': (GROUND_PIXEL[0] - left) / width, 'y': (GROUND_PIXEL[1] - top) / height}
    manifest['modules'][name] = {
        'key': 'training3d_' + name, 'path': 'assets/world/training-v1/' + name + '.png',
        'width': width, 'height': height, 'scale': SCALE, 'origin': origin,
        'anchor': 'groundCenter', 'footprint': footprint,
        'coverRect': {'x': -ground_width / 2, 'y': -ground_depth / 2 - definition['height'] * DISPLAY_PPM * math.cos(math.pi / 6),
                      'w': ground_width, 'h': ground_depth + definition['height'] * DISPLAY_PPM * math.cos(math.pi / 6)},
        'occlusionY': ground_depth / 2, 'collidable': definition['collidable'],
        'modelHeight': definition['height'], 'castsRuntimeShadow': name not in {'floor', 'wall_north', 'wall_west'},
        'notes': 'Ground rect uses camera-screen axes; fixed density with transparent crop, never fit-to-bounds scaling.'}
    print('MODULE ' + name + ' ' + json.dumps(manifest['modules'][name]), flush=True)

text = json.dumps(manifest, indent=2, ensure_ascii=False) + '\n'
(OUT / 'manifest.json').write_text(text, encoding='utf-8')
(OUT / 'manifest.js').write_text('globalThis.SILVERWOLF_TRAINING_ASSETS=' + json.dumps(manifest, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
(WORK / 'manifest.json').write_text(text, encoding='utf-8')

# Arrange editable source modules separately for comfortable inspection in Blender.
positions = {'floor': (-2.9, 1.8), 'wall_north': (0, -2.3), 'wall_west': (-3.4, -1),
             'cover': (.25, .6), 'console': (2.15, -.4)}
for name, definition in modules.items():
    definition['collection'].hide_render = False
    definition['collection']['module_key'] = name
    definition['collection']['ground_anchor_in_factory'] = [0, 0, 0]
    shift = point(*positions[name], 0)
    for obj in definition['collection'].objects:
        obj.location += shift
        obj['module'] = name
camera.data.ortho_scale = 10.5
camera.data.shift_x = 0
camera.data.shift_y = -.045
scene.render.resolution_x = scene.render.resolution_y = 1200
scene.render.filepath = str(WORK / 'module_overview.png')
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=str(WORK / 'training_environment.blend'))
(WORK / 'README.md').write_text('''# Training environment v1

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
''', encoding='utf-8')
print('TRAINING_ENVIRONMENT_COMPLETE', flush=True)

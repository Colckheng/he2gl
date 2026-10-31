"""Create a reproducible orthographic sprite preview from the imported model."""
import json
import math
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector, Quaternion

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / 'references' / 'silverwolf' / 'model3d'
OUT = WORK / 'preview_v1'
OUT.mkdir(exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(WORK / 'silverwolf_imported.blend'))
scene = bpy.context.scene
arm = next(obj for obj in scene.objects if obj.type == 'ARMATURE')
mesh = next(obj for obj in scene.objects if obj.type == 'MESH')

def rotate_world(name, axis, angle):
    pb = arm.pose.bones[name]
    basis = pb.bone.matrix_local.to_quaternion()
    pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = basis.inverted() @ Quaternion(Vector(axis), math.radians(angle)) @ basis

# Lower the source A-pose without changing body or bone scale.
rotate_world('左腕', (0, 1, 0), 30)
rotate_world('右腕', (0, 1, 0), -30)
rotate_world('左ひじ', (1, 0, 0), -8)
rotate_world('右ひじ', (1, 0, 0), -8)
arm.show_in_front = False
arm.hide_set(True)
bpy.context.view_layer.update()

# Keep the supplied UVs and textures; use restrained two-tone lighting.
for mat in mesh.data.materials:
    original_texture = mat.node_tree.nodes.get('mmd_base_tex')
    if original_texture is None or original_texture.image is None:
        continue
    texture_image = original_texture.image
    original_alpha = mat.diffuse_color[3]
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = texture_image
    tex.interpolation = 'Linear'
    tex.location = (-650, 100)
    diffuse = nodes.new('ShaderNodeBsdfDiffuse')
    diffuse.inputs['Color'].default_value = (1, 1, 1, 1)
    diffuse.location = (-650, -150)
    rgb = nodes.new('ShaderNodeShaderToRGB')
    rgb.location = (-450, -150)
    links.new(diffuse.outputs[0], rgb.inputs[0])
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.location = (-260, -150)
    ramp.color_ramp.interpolation = 'EASE'
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.64, 0.60, 0.76, 1)
    ramp.color_ramp.elements[1].position = 0.58
    ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    links.new(rgb.outputs['Color'], ramp.inputs[0])
    multiply = nodes.new('ShaderNodeMixRGB')
    multiply.blend_type = 'MULTIPLY'
    multiply.inputs[0].default_value = 1
    multiply.location = (0, 120)
    links.new(tex.outputs['Color'], multiply.inputs[1])
    links.new(ramp.outputs['Color'], multiply.inputs[2])
    emission = nodes.new('ShaderNodeEmission')
    emission.location = (200, 120)
    links.new(multiply.outputs[0], emission.inputs['Color'])
    transparent = nodes.new('ShaderNodeBsdfTransparent')
    transparent.location = (200, -50)
    alpha = nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY'
    alpha.inputs[1].default_value = original_alpha
    alpha.location = (0, -240)
    links.new(tex.outputs['Alpha'], alpha.inputs[0])
    mix = nodes.new('ShaderNodeMixShader')
    mix.location = (430, 100)
    links.new(alpha.outputs[0], mix.inputs[0])
    links.new(transparent.outputs[0], mix.inputs[1])
    links.new(emission.outputs[0], mix.inputs[2])
    output = nodes.new('ShaderNodeOutputMaterial')
    output.location = (620, 100)
    links.new(mix.outputs[0], output.inputs['Surface'])
    mat.surface_render_method = 'DITHERED'

def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()

def area(name, position, power, size, color):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.shape, data.size, data.color = power, 'DISK', size, color
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = position
    aim(obj, (0, 0, 0.9))

area('Key_softbox', (-3, -4, 6), 650, 4, (1, 0.93, 0.86))
area('Fill_softbox', (3, -2, 3), 180, 4, (0.77, 0.85, 1))
area('Hair_rim', (1, 3, 4), 260, 3, (0.8, 0.8, 1))
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.7, 0.7, 0.7, 1)
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.4

camera_data = bpy.data.cameras.new('SpriteCamera_orthographic')
camera = bpy.data.objects.new('SpriteCamera_orthographic', camera_data)
scene.collection.objects.link(camera)
target = Vector((0, 0, 0.85))
camera.location = target + Vector((-4.2426407, -4.2426407, 3.4641016))
aim(camera, target)
camera_data.type = 'ORTHO'
camera_data.ortho_scale = 2.05
camera_data.lens = 50
scene.camera = camera
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = scene.render.resolution_y = 768
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.film_transparent = True
scene.render.fps = 30
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'
scene.view_settings.exposure = 0
scene.view_settings.gamma = 1
bpy.context.view_layer.update()
foot_projection = world_to_camera_view(scene, camera, Vector((0, 0, 0)))
camera_data.shift_x += foot_projection.x - 0.5
camera_data.shift_y += foot_projection.y - (1 - 690 / 768)
bpy.context.view_layer.update()
scene.render.filepath = str(OUT / 'silverwolf_down_right.png')

# Save a clean camera view, so opening the project shows the same composition.
bpy.ops.object.select_all(action='DESELECT')
for screen in bpy.data.screens:
    for area_ui in screen.areas:
        if area_ui.type == 'VIEW_3D':
            area_ui.spaces.active.region_3d.view_perspective = 'CAMERA'
            area_ui.spaces.active.region_3d.view_camera_zoom = 0
            area_ui.spaces.active.overlay.show_overlays = False
            area_ui.spaces.active.shading.type = 'MATERIAL'
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'silverwolf_preview.blend'))
projection = world_to_camera_view(scene, camera, Vector((0, 0, 0)))
report = {'blender': bpy.app.version_string, 'resolution': [768, 768], 'projection': 'orthographic',
          'ortho_scale': camera_data.ortho_scale, 'camera_elevation_degrees': 30,
          'root_pixel': [projection.x * 768, (1-projection.y)*768],
          'model_object_scale': list(mesh.scale), 'armature_scale': list(arm.scale),
          'proportions': 'original; unchanged', 'animation': 'none; relaxed static pose',
          'source_license': 'source/星穹铁道——银狼/使用规则.txt'}
(OUT / 'preview_settings.json').write_text(json.dumps(report, ensure_ascii=False, indent=2),encoding='utf-8')
bpy.ops.render.render(write_still=True)
print('SPRITE_PREVIEW_OK', scene.render.filepath)

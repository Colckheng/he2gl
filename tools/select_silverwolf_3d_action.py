"""Run in Blender's Text Editor with silverwolf_all_actions.blend open.

Change ACTION_ID below, then Run Script. Body, face, root and weapon switch
together; the timeline uses the baked clip's actual range at 50 fps.
"""
import bpy
import json
import math

ACTION_ID = 'run_unarmed'


def select_action(action_id):
    scene = bpy.context.scene
    library = json.loads(scene.get('silverwolf_action_library', '{}'))
    if action_id not in library:
        raise ValueError('Unknown action: ' + action_id + '. Available: ' + ', '.join(library))
    arm = next(obj for obj in scene.objects if obj.type == 'ARMATURE')
    mesh = next(obj for obj in scene.objects if obj.type == 'MESH' and obj.data.shape_keys)
    targets = {'body': arm, 'face': mesh.data.shape_keys,
               'root': arm.parent, 'weapon': bpy.data.objects['SW_Props_Grip']}
    for channel, target in targets.items():
        action = bpy.data.actions[library[action_id][channel]]
        slots = [slot for slot in action.slots if slot.target_id_type == target.id_type]
        if len(slots) != 1:
            raise ValueError('Expected one compatible slot for ' + channel + ': ' + action.name)
        target.animation_data_create()
        target.animation_data.action = action
        target.animation_data.action_slot = slots[0]
    body = targets['body'].animation_data.action
    scene.render.fps = 50
    scene.render.fps_base = 1
    scene.frame_start = math.floor(body.frame_range[0])
    scene.frame_end = math.ceil(body.frame_range[1])
    scene.frame_set(scene.frame_start)
    bpy.context.view_layer.update()
    print('Silver Wolf action:', action_id, 'frames', tuple(body.frame_range))
    return targets


if __name__ == '__main__':
    select_action(ACTION_ID)

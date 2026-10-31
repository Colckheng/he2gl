"""Read-only saved-library audit; does not save or mutate the .blend on disk."""
import bpy, json, math
from pathlib import Path

WORK=Path(__file__).resolve().parent
ROOT=WORK.parents[3]
bpy.ops.wm.open_mainfile(filepath=str(WORK/'silverwolf_all_actions.blend'))
scene=bpy.context.scene
library=json.loads(scene['silverwolf_action_library'])
manifest=json.loads((ROOT/'public/assets/data/silverwolf_3d_actions.json').read_text(encoding='utf8'))
arm=next(o for o in scene.objects if o.type=='ARMATURE')
mesh=next(o for o in scene.objects if o.type=='MESH' and o.data.shape_keys)
root=arm.parent
weapon=bpy.data.objects['SW_Props_Grip']
targets={'body':arm,'face':mesh.data.shape_keys,'root':root,'weapon':weapon}
camera=scene.camera.matrix_world.copy()
ortho=scene.camera.data.ortho_scale
result={'action_count':len(library),'objects':{k:v.name for k,v in targets.items()},'samples':[], 'issues':[]}
ends={}

def snap():
    return {'bones':{b.name:[list(row) for row in arm.matrix_world@b.matrix] for b in arm.pose.bones},
            'face':{k.name:k.value for k in mesh.data.shape_keys.key_blocks},
            'root':[list(row) for row in root.matrix_world]}

for action,parts in library.items():
    for kind,obj in targets.items():
        obj.animation_data_create()
        obj.animation_data.action=bpy.data.actions[parts[kind]]
        if obj.animation_data.action.name!=parts[kind]:result['issues'].append([action,'assignment',kind])
    clip=manifest['clips'][action]['down_right']
    for p in (0,.5,1):
        frame=1+p*clip['cycleMs']/20
        scene.frame_set(math.floor(frame),subframe=frame%1)
        bpy.context.view_layer.update()
        distance=(weapon.matrix_world.translation-arm.matrix_world@arm.pose.bones['右手首'].matrix.translation).length
        scales={n:list(o.scale) for n,o in [('arm',arm),('mesh',mesh),('root',root),('weapon',weapon)]}
        error=max(abs(v-1) for scale in scales.values() for v in scale)
        camera_error=max(abs(scene.camera.matrix_world[i][j]-camera[i][j]) for i in range(4) for j in range(4))
        groups={kind:{'render':bpy.data.objects['SW_Prop_'+kind].hide_render,'viewport':bpy.data.objects['SW_Prop_'+kind].hide_viewport} for kind in ('primary','secondary','melee')}
        row={'action':action,'phase':p,'frame':frame,'weapon_error':distance,'scale_error':error,'camera_error':camera_error,'weapon_kind':weapon.get('weapon_kind'),'visible_groups':groups}
        result['samples'].append(row)
        if error>1e-5:result['issues'].append([action,p,'scale',scales])
        if camera_error>1e-6 or abs(scene.camera.data.ortho_scale-ortho)>1e-6:result['issues'].append([action,p,'camera'])
        if clip['weaponKind'] is not None and distance>.015:result['issues'].append([action,p,'weapon_distance',distance])
        for kind,visibility in groups.items():
            should_hide=kind!=clip['weaponKind']
            if any(value!=should_hide for value in visibility.values()):
                result['issues'].append([action,p,'weapon_visibility',kind,visibility])
        if (action in ('death','downed') and p==1) or (action=='revive' and p==0):ends[action]=snap()
    result.setdefault('ranges',{})[action]={kind:list(bpy.data.actions[name].frame_range) for kind,name in parts.items()}

def flatten(v):
    if isinstance(v,dict):
        for vv in v.values():yield from flatten(vv)
    elif isinstance(v,list):
        for vv in v:yield from flatten(vv)
    else:yield float(v)

result['fall_revive_max_error']={key:max(abs(a-b) for a,b in zip(flatten(ends[key]),flatten(ends['revive']))) for key in ('death','downed')}
result['max_weapon_error']=max(s['weapon_error'] for s in result['samples'])
result['max_visible_weapon_error']=max(s['weapon_error'] for s in result['samples'] if s['weapon_kind'])
result['camera']={'matrix':[list(r) for r in camera],'ortho':ortho}
(WORK/'audit_source.json').write_text(json.dumps(result,indent=2,ensure_ascii=False),encoding='utf8')
print('SOURCE_AUDIT',json.dumps({k:v for k,v in result.items() if k in ('action_count','issues','fall_revive_max_error','max_weapon_error')},ensure_ascii=False))

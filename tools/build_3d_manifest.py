"""Build the complete fixed-camera clip contract; packer adds measured sockets."""
import json
import math
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'public/assets/data'
WORK=ROOT/'references/silverwolf/model3d/animation_v2'
SIZE=384
ORTHO=3.5
ORIGIN={'x':.5,'y':.7}
DISPLAY_SCALE=.32*(ORTHO/2.05)*(768/SIZE)
DIRECTION_YAWS={'right':45,'up_right':90,'up':135,'up_left':180,'left':225,'down_left':270,'down':315,'down_right':0}
SCREEN_VECTORS={'right':(1,0),'up_right':(1,-1),'up':(0,-1),'up_left':(-1,-1),'left':(-1,0),'down_left':(-1,1),'down':(0,1),'down_right':(1,1)}
RUN_HALF_STEP=.28716
RUN_CONTACT=.36

def locomotion(direction,speed=315):
    """Inverse ground-plane camera projection, without changing character yaw/scale."""
    x,y=SCREEN_VECTORS[direction]
    length=math.hypot(x,y);x/=length;y/=length
    pixel_scale=SIZE*DISPLAY_SCALE/ORTHO
    elevation=math.sin(math.radians(30))
    vx=(x-y/elevation)/(math.sqrt(2)*pixel_scale)
    vy=(-x-y/elevation)/(math.sqrt(2)*pixel_scale)
    world_per_pixel=math.hypot(vx,vy)
    yaw=math.radians(DIRECTION_YAWS[direction])
    # A planted foot moves backwards relative to the travelling character.
    back_x=-(math.cos(yaw)*vx+math.sin(yaw)*vy)/world_per_pixel
    back_y=-(-math.sin(yaw)*vx+math.cos(yaw)*vy)/world_per_pixel
    cycle=2*RUN_HALF_STEP/(RUN_CONTACT*world_per_pixel*speed)
    return {'stridePixels':cycle*speed,'referenceSpeed':speed,'contactDuty':RUN_CONTACT,
            'backAxis':[back_x,back_y],'cycleMs':cycle*1000}

def build():
    runtime=json.loads((DATA/'silverwolf_runtime_v1.json').read_text(encoding='utf-8'))
    clips={}
    for action,definition in runtime['actions'].items():
        duration=2400 if action=='idle_unarmed' else definition['cycle']
        count=24 if action=='idle_unarmed' or 'run' in definition['mode'] else max(12,min(24,math.ceil(duration/1000*30)))
        loop=definition['loop'] and action!='death'
        kind=definition['stance'] if definition['stance'] in ['primary','secondary','melee'] else None
        clips[action]={}
        for direction in runtime['directions']:
            motion=locomotion(direction,runtime['playerSpeed']) if 'run' in definition['mode'] else None
            clips[action][direction]={'texture':f'sw3d_{action}_{direction}',
                'path':f'assets/sprites/silverwolf/3d_v2/{action}/{direction}.png',
                'count':count,'cycleMs':motion['cycleMs'] if motion else duration,'loop':loop,'frameSize':SIZE,'logicalSize':768,
                'displayScale':DISPLAY_SCALE,'origin':dict(ORIGIN),'bakedWeapon':True,
                'weaponKind':kind,'weaponFrames':[]}
            if motion:clips[action][direction]['locomotion']=motion
    stops={}
    for stance in ['unarmed','primary','secondary','melee']:
        stops[stance]={}
        for direction in runtime['directions']:
            stops[stance][direction]={'texture':f'sw3d_stop_{stance}_{direction}',
                'path':f'assets/sprites/silverwolf/3d_v2/locomotion_stop/{stance}/{direction}.png',
                'count':56,'columns':8,'framesPerVariant':7,'startingPhases':[i/8 for i in range(8)],
                'cycleMs':120,'loop':False,'frameSize':SIZE,'logicalSize':768,'displayScale':DISPLAY_SCALE,
                'origin':dict(ORIGIN),'bakedWeapon':True,'weaponKind':None if stance=='unarmed' else stance,'weaponFrames':[]}
    return {'version':1,'character':'silverwolf','style':'chibi-model-3d',
        'camera':{'orthoScale':ORTHO,'origin':ORIGIN,'frameSize':SIZE,'logicalSize':768},
        'directions':runtime['directions'],'clips':clips,'locomotionStops':stops}

def write(manifest):
    text=json.dumps(manifest,ensure_ascii=False,separators=(',',':'))
    (DATA/'silverwolf_3d_actions.json').write_text(text+'\n',encoding='utf-8')
    (DATA/'silverwolf_3d_actions.js').write_text('globalThis.SILVERWOLF_3D_ACTIONS='+text+';\n',encoding='utf-8')

if __name__=='__main__':
    WORK.mkdir(exist_ok=True)
    manifest=build()
    if (DATA/'silverwolf_3d_actions.json').exists():
        previous=json.loads((DATA/'silverwolf_3d_actions.json').read_text(encoding='utf8'))
        for group in ['clips','locomotionStops']:
            for action,directions in manifest[group].items():
                for direction,clip in directions.items():
                    old=previous.get(group,{}).get(action,{}).get(direction,{})
                    # Regenerating timing must retain an already published native-HD
                    # layout; packed rectangles are measured from its actual frames.
                    if old.get('frameSize')==768 and old.get('packedFrame') and old.get('count')==clip['count']:
                        for key in ['path','frameSize','displayScale','columns','packedFrame']:
                            clip[key]=old[key]
                    if old.get('count')==clip['count'] and old.get('path')==clip['path']:
                        clip['weaponFrames']=old.get('weaponFrames',[])
        if previous.get('camera',{}).get('frameSize')==768:
            manifest['camera']['frameSize']=768
            manifest['quality']='native-hd'
    write(manifest)
    print(json.dumps({'actions':len(manifest['clips']),'clips':sum(len(d) for d in manifest['clips'].values()),
        'frames':sum(c['count'] for d in manifest['clips'].values() for c in d.values())}))

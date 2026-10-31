"""One-time mechanical extraction; original files are preserved in the batch backup."""
from pathlib import Path
root = Path(__file__).resolve().parents[2]
p = root / 'public/relay-scene.js'
source = p.read_text(encoding='utf-8')
def section(start, end):
    return source[source.index(start):source.index(end)]
hit = section('    hitTarget(target', '    spark(').replace('hitTarget(target', 'hitDrone(target')
hit = hit.replace('!R.playing(this.mission)', '!this.dronePlaying()').replace("this.dispatch({type:'kill'})", 'this.droneKilled()')
hit = hit.replace('      target.hp--;', '      this.droneHit();\n      target.hp--;')
hit = hit.replace('M.obstacles', 'this.droneMap().obstacles').replace('M.bounds', 'this.droneMap().bounds')
move = section('    moveEnemy(e,dt)', '    updateTargets(time,delta)')
move = move.replace('R.route(start,goal)', 'R.route(start,goal,36,this.droneMap())').replace('M.obstacles', 'this.droneMap().obstacles')
update = section('    updateTargets(time,delta)', '    enemyFire(e,point)')
update = update.replace('updateTargets(time,delta)', 'updateDrones(time,delta)').replace('R.firstCover(', 'this.droneCover(')
update = update.replace("this.dispatch({type:'damage',amount:12,vector:{x:b.vx,y:b.vy}})", 'this.droneDamage(12,{x:b.vx,y:b.vy})')
update = update.replace('if(!this.warningOverlay||delta<=0)', 'if(!this.dronePlaying()||!this.warningOverlay||delta<=0)')
fire = section('    enemyFire(e,point)', '    drawArena()').replace('!R.playing(this.mission)', '!this.dronePlaying()')
spawn = section('        const ranged=i%2===0', '    moveEnemy(e,dt)')
spawn = spawn[:spawn.index('      }\n    }')]
spawn = '    spawnDrone(spawn,i=0){\n' + spawn + '      return e;\n    }\n'
shared = """/* Shared enemy visuals, navigation, warnings, projectiles and hit feedback. */
(function(root){
  const R=typeof module!=='undefined'&&module.exports?require('./relay-rules.js'):root.NeonRelayRules;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),depth=y=>100+y/10;
  const withDroneCombat=Base=>class extends Base {
""" + spawn + hit + move + update + fire + """  };
  root.withDroneCombat=withDroneCombat;
  if(typeof module!=='undefined'&&module.exports)module.exports=withDroneCombat;
})(globalThis);
"""
(root/'public/drone-combat.js').write_text(shared,encoding='utf-8')
result = source.replace('class NeonRelayScene extends Base', 'class NeonRelayScene extends root.withDroneCombat(Base)')
result = result.replace(section('    hitTarget(target', '    spark('), """    droneMap(){return M;}
    droneCover(a,b,padding=0){return R.firstCover(a,b,padding);}
    dronePlaying(){return R.playing(this.mission);}
    droneDamage(amount,vector){this.dispatch({type:'damage',amount,vector});}
    droneKilled(){this.dispatch({type:'kill'});}
    droneHit(){}
    hitTarget(target,x,y,vector=null){return this.hitDrone(target,x,y,vector);}
    updateTargets(time,delta){return this.updateDrones(time,delta);}
""")
original_spawn = section('        const ranged=i%2===0', '    moveEnemy(e,dt)')
result = result.replace(original_spawn, '        this.spawnDrone(spawn,i);\n      }\n    }\n')
result = result.replace(section('    moveEnemy(e,dt)', '    drawArena()'), '')
p.write_text(result,encoding='utf-8')

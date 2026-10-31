const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../../public/training-session.js'),A=require('../../public/action-rules.js');
const actions=require('../../public/assets/data/silverwolf_runtime_v1.json').actions;
test('challenge requires briefing and countdown; countdown overshoot never consumes play time',()=>{
  let s=R.initial('challenge');assert.equal(s.phase,'briefing');assert.equal(s.duration,60000);
  for(const type of ['tick','shot','hit','resume'])assert.deepEqual(R.reduce(s,{type,delta:9999}),s);
  s=R.reduce(s,{type:'start'});s=R.reduce(s,{type:'tick',delta:1200});
  assert.equal(s.countdown,1800);assert.equal(s.elapsed,0);
  s=R.reduce(s,{type:'pause'});assert.equal(s.resumePhase,'countdown');
  assert.deepEqual(R.reduce(s,{type:'tick',delta:9999}),s);
  s=R.reduce(s,{type:'resume'});assert.equal(s.phase,'countdown');
  s=R.reduce(s,{type:'tick',delta:9999});assert.equal(s.phase,'running');assert.equal(s.elapsed,0);
});
test('deadline clamps elapsed and permanently closes scoring even for late in-flight hits',()=>{
  let s=R.reduce(R.reduce(R.initial('challenge'),{type:'start'}),{type:'tick',delta:3000});
  s=R.reduce(s,{type:'shot'});s=R.reduce(s,{type:'tick',delta:59999});
  assert.equal(s.phase,'running');s=R.reduce(s,{type:'tick',delta:50});
  assert.equal(s.elapsed,60000);assert.equal(s.phase,'ended');assert.equal(s.reason,'timeout');
  for(const type of ['tick','hit','shot','resume','start','end'])assert.deepEqual(R.reduce(s,{type,delta:100,kill:true}),s);
  assert.equal(s.hits,0);assert.equal(s.shots,1);
});
test('manual and laboratory exits do not become completed challenges; retry resets conditions',()=>{
  for(const reason of ['manual','lab']){
    const s=R.reduce(R.initial('challenge'),{type:'end',reason});
    assert.equal(s.reason,reason);assert.equal(s.phase,'ended');assert.equal(s.elapsed,0);
    assert.deepEqual(R.initial(s.mode),R.initial('challenge'));
  }
  assert.equal(R.initial('invalid').mode,'free');
  let s=R.initial();assert.deepEqual(R.reduce(s,{type:'tick',delta:NaN}),s);
  assert.deepEqual(R.reduce(s,{type:'tick',delta:-20}),s);
});
test('respawn deadline cannot score against a defeated target before its health is restored',()=>{
  require('../../public/training-environment.js');
  const Scene=globalThis.createTrainingEnvironmentScene(class {}),scene=new Scene();
  Object.assign(scene,{training:R.initial(),simulationTime:1000,hits:0,combatFeedback(){},environmentLayout:{objects:[]}});
  const target={active:true,x:5,y:0,hp:0,respawnAt:1000,radius:1,hitPulse:0,setAlpha(){},setScale(){}};
  const bullet={x:0,y:0,vx:1000,vy:0,life:100,bornAt:900,shot:{vector:{x:1,y:0}},setPosition(x,y){this.x=x;this.y=y;},destroy(){}};
  scene.targets=[target];scene.bullets=[bullet];
  scene.updateBullets(10);assert.equal(target.hp,0);assert.equal(scene.training.kills,0);assert.equal(scene.training.hits,0);
  scene.hitTarget(target,5,0,{x:1,y:0});assert.equal(target.hp,0);assert.equal(scene.training.hits,0);
  scene.updateTargets(1000,0);assert.equal(target.hp,3);assert.equal(target.respawnAt,0);
  for(let i=0;i<3;i++)scene.hitTarget(target,5,0,{x:1,y:0});
  assert.equal(scene.training.hits,3);assert.equal(scene.training.kills,1);assert.equal(target.hp,0);
  scene.hitTarget(target,5,0,{x:1,y:0});assert.equal(scene.training.kills,1);assert.equal(target.hp,0);
});
test('paused and ended rounds reject late scoring and time; resume preserves counters',()=>{
  let s=R.initial();
  for(const e of [{type:'shot'},{type:'hit',kill:true},{type:'tick',delta:90},{type:'pause'}])s=R.reduce(s,e);
  for(const e of [{type:'shot'},{type:'hit',kill:true},{type:'tick',delta:100}])assert.deepEqual(R.reduce(s,e),s);
  s=R.reduce(s,{type:'resume'});assert.equal(s.elapsed,90);assert.equal(R.accuracy(s),100);
  s=R.reduce(s,{type:'end'});
  for(const type of ['resume','pause','shot','hit','tick'])assert.deepEqual(R.reduce(s,{type,delta:100}),s);
  assert.equal(R.accuracy(R.initial()),0);assert.equal(R.initial().kills,0);
});
test('documented action interruption matrix and equal priority rejection',()=>{
  for(const [current,next,accepted] of [
    ['dash','switch_to_primary',true],['dash','hit_light',true],
    ['reload_primary','dash',false],['reload_primary','melee_slash_1',true],
    ['melee_slash_1','switch_to_primary',false],['melee_slash_1','hit_light',true],
    ['hit_light','hit_heavy',false],['hit_light','death',true],
  ])assert.equal(A.canStart(actions,{id:current,startedAt:0,duration:actions[current].cycle},next,10,false),accepted,`${current} -> ${next}`);
});

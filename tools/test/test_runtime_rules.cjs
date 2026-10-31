const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const rules=require('../../public/action-rules.js');
const {generate}=require('../build/build_runtime_config.cjs');
const config=JSON.parse(fs.readFileSync(path.join(__dirname, '../../public/assets/data/silverwolf_runtime_v1.json'),'utf8'));
const actions=config.actions;
const lock=(id)=>({id,startedAt:100,duration:actions[id].cycle});

test('death rejects gameplay transitions; revival stays protected until complete',()=>{
  for(const id of Object.keys(actions)) {
    assert.equal(rules.canStart(actions,lock('death'),id,120,true),id==='revive',id);
  }
  assert.equal(rules.canStart(actions,lock('revive'),'switch_to_primary',130,true),false);
  assert.equal(rules.canStart(actions,lock('revive'),'revive',130,true),false);
  assert.equal(rules.canStart(actions,null,'revive',900,false),false);
  assert.equal(rules.canStart(actions,null,'toString',900,false),false);
});
test('priority interrupts lower actions without restarting the same lock',()=>{
  assert.equal(rules.canStart(actions,lock('hit_light'),'reload_primary',130,false),false);
  assert.equal(rules.canStart(actions,lock('reload_primary'),'hit_light',130,false),true);
  assert.equal(rules.canStart(actions,lock('reload_primary'),'death',130,false),true);
  assert.equal(rules.canStart(actions,lock('reload_primary'),'reload_primary',130,false),false);
  assert.equal(rules.canStart(actions,lock('hit_light'),'reload_primary',100+actions.hit_light.cycle,false),true);
  assert.equal(rules.canStart(actions,null,'missing_action',130,false),false);
});
test('image socket transform includes origin, rotation, independent scales and displacement',()=>{
  const point=rules.imagePoint({x:30,y:25},{x:10,y:5},2,3,Math.PI/2,100,200);
  assert.ok(Math.abs(point.x-40)<1e-9);
  assert.ok(Math.abs(point.y-240)<1e-9);
  assert.deepEqual(rules.imagePoint({x:10,y:5},{x:10,y:5},2,3,0,100,200),{x:100,y:200});
});
test('loop phases wrap; one-shots clamp at completion',()=>{
  assert.equal(rules.progress(720,480,true),0.5);
  assert.equal(rules.progress(720,480,false),1);
  assert.equal(rules.progress(-120,480,true),0.75);
  assert.equal(rules.progress(-120,480,false),0);
});
test('configuration rejects invalid timing and incomplete frame weights',()=>{
  const bad=structuredClone(config);bad.actions.run_unarmed.cycle=0;
  assert.throws(()=>generate(bad),/invalid cycle/);
  const missing=structuredClone(config);missing.frameWeights['6'].pop();
  assert.throws(()=>generate(missing),/frame weights/);
});
test('projectile sweep finds the entry even when a frame crosses the whole target',()=>{
  assert.equal(rules.segmentCircle({x:0,y:0},{x:100,y:0},{x:50,y:0},10),.4);
  assert.equal(rules.segmentCircle({x:0,y:10},{x:100,y:10},{x:50,y:0},10),.5);
  assert.equal(rules.segmentCircle({x:0,y:11},{x:100,y:11},{x:50,y:0},10),null);
  assert.equal(rules.segmentCircle({x:0,y:0},{x:30,y:0},{x:50,y:0},10),null);
});
test('stationary projectiles only intersect a target they already occupy',()=>{
  assert.equal(rules.segmentCircle({x:0,y:0},{x:0,y:0},{x:50,y:0},10),null);
  assert.equal(rules.segmentCircle({x:50,y:0},{x:50,y:0},{x:50,y:0},10),0);
});

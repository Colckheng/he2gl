const test=require('node:test');
const assert=require('node:assert/strict');
const timeline=require('../../public/action-timeline.js');
const config=require('../../public/assets/data/silverwolf_runtime_v1.json');
const {generate}=require('../build/build_runtime_config.cjs');
const actions=config.actions;
const create=(id='charged_shot_primary',at=100)=>timeline.create(actions,id,at,1);
const advance=(instance,at)=>timeline.advance(actions,instance,at);
const types=events=>events.map(e=>e.type);

test('charged fire is due exactly once, before completion, even after a large step',()=>{
  for(const finish of [900,901,1500]) {
    const instance=create();assert.deepEqual(advance(instance,899),[]);
    const events=advance(instance,finish);assert.deepEqual(types(events),['fire','complete']);
    assert.equal(events[0].at,900);assert.equal(instance.status,'completed');
    assert.deepEqual(advance(instance,2000),[]);assert.equal(timeline.cancel(instance,2000,'late'),null);
  }
});
test('cancellation suppresses all future effects and cannot complete twice',()=>{
  const instance=create();advance(instance,899);
  assert.equal(timeline.cancel(instance,899,'hit').reason,'hit');
  assert.deepEqual(advance(instance,1000),[]);assert.equal(instance.status,'cancelled');
  assert.equal(timeline.cancel(instance,1001,'second'),null);
});
test('death releases its finite action instance; revival is a once-only event',()=>{
  const death=create('death');assert.deepEqual(types(advance(death,1000)),['complete']);
  const revive=create('revive');assert.deepEqual(types(advance(revive,820)),['revive','complete']);
  assert.deepEqual(advance(revive,1000),[]);
});
test('melee windows are half-open; a frozen or backwards clock cannot hit',()=>{
  const instance=create('melee_slash_1',0);
  assert.deepEqual(advance(instance,89),[]);
  assert.deepEqual(types(advance(instance,90)),['melee_open','melee_sample']);
  assert.deepEqual(advance(instance,90),[]);assert.deepEqual(advance(instance,40),[]);
  assert.deepEqual(types(advance(instance,189)),['melee_sample']);
  assert.deepEqual(types(advance(instance,190)),['melee_close']);
  assert.deepEqual(types(advance(instance,310)),['complete']);
});
test('a coarse frame crossing the whole melee window samples once in the window',()=>{
  for(const id of ['melee_slash_1','melee_slash_2','melee_dash_slash']) {
    const instance=create(id,0), events=advance(instance,actions[id].cycle+400);
    assert.deepEqual(types(events),['melee_open','melee_sample','melee_close','complete']);
    const hit=events[1],window=actions[id].meleeWindow;
    assert.ok(hit.phaseMs>=window.startMs&&hit.phaseMs<window.endMs);
  }
});
test('targets are deduplicated per action instance, not globally',()=>{
  const first=create('melee_slash_1'),second=create('melee_slash_1');
  assert.equal(timeline.claimHit(first,0),true);assert.equal(timeline.claimHit(first,0),false);
  assert.equal(timeline.claimHit(first,1),true);assert.equal(timeline.claimHit(second,0),true);
});
test('looping previews retain their instance until explicitly cancelled',()=>{
  const instance=timeline.create(actions,'run_unarmed',0,1,{loop:true});
  assert.deepEqual(advance(instance,10000),[]);assert.equal(instance.status,'active');
  assert.equal(timeline.cancel(instance,10000,'preview_stopped').type,'cancel');
});
test('invalid event windows, duplicates and loop effects are rejected by generator',()=>{
  for(const change of [c=>c.actions.charged_shot_primary.events[0].atMs=801,
    c=>c.actions.charged_shot_primary.events[0].type='unknown',
    c=>c.actions.charged_shot_primary.events.push({type:'fire',atMs:800}),
    c=>c.actions.charged_shot_primary.loop=true,
    c=>c.actions.melee_slash_1.meleeWindow.endMs=90,
    c=>c.actions.melee_slash_1.meleeWindow.startMs=-1,
    c=>c.actions.melee_slash_1.meleeWindow.endMs=999]) {
    const bad=structuredClone(config);change(bad);assert.throws(()=>generate(bad));
  }
});

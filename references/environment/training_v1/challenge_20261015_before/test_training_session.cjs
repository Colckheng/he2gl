const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../public/training-session.js'),A=require('../public/action-rules.js');
const actions=require('../public/assets/data/silverwolf_runtime_v1.json').actions;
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

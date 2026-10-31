const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../../public/replay-rules.js');
const config = require('../../public/assets/data/silverwolf_runtime_v1.json');
const valid = () => ({version:1, seed:0, steps:[{actionId:'run_unarmed', direction:'down_right', frames:60}]});
const validate = script => rules.validate(script, config.actions, config.directions);
test('replay validates and returns independent normalized values', () => {
  const source=valid(), result=validate(source); assert.deepEqual(result,source);
  source.steps[0].frames=12; assert.equal(result.steps[0].frames,60);
});
test('replay rejects malformed versions, seeds, directions, actions and timing', () => {
  for (const change of [s=>s.version=2, s=>delete s.seed, s=>s.seed=-1, s=>s.seed=2**32,
    s=>s.seed=.5, s=>s.steps=[], s=>s.steps[0].actionId='toString', s=>s.steps[0].direction='south',
    s=>s.steps[0].frames=0, s=>s.steps[0].frames=.5, s=>s.steps[0].frames=3601,
    s=>s.steps=Array(101).fill(s.steps[0]), s=>s.steps.push({...s.steps[0],frames:3541})]) {
    const source=valid();change(source);assert.throws(()=>validate(source));
  }
  const max=valid();max.steps[0].frames=3600;assert.equal(validate(max).steps[0].frames,3600);
});
test('seed zero is valid; PRNG repeats exactly without using Math.random', () => {
  const a=rules.createRandom(0), b=rules.createRandom(0), c=rules.createRandom(1);
  const first=a();assert.equal(first,b());assert.notEqual(first,c());
  for(let i=0;i<1000;i++) { const value=a();assert.equal(value,b());assert.ok(value>=0&&value<1); }
});
test('optional motion mode is explicit and legacy scripts retain their shape',()=>{
  assert.equal(Object.hasOwn(validate(valid()),'motionMode'),false);
  for(const motionMode of ['in_place','travel'])assert.equal(validate({...valid(),motionMode}).motionMode,motionMode);
  for(const motionMode of [null,undefined,'run',true,'toString'])assert.throws(()=>validate({...valid(),motionMode}));
});
test('sample ignores wall clocks and rounds finite numeric evidence', () => {
  const scene={activeActionId:'run_unarmed',state:{direction:'down'},previewElapsed:1000/60,runPhase:1000/60,
    player:{texture:{key:'run_down_0'},x:0,y:0,scaleX:1,scaleY:1,rotation:0},bullets:[],targets:[],fx:[],hits:0,hp:100};
  const first=rules.sample(scene);scene.time={now:Infinity};scene.measuredFps=23;
  assert.deepEqual(rules.sample(scene),first);assert.equal(first.elapsedMs,16.666667);
  assert.equal(first.weapon.muzzle,null);assert.doesNotThrow(()=>JSON.stringify(first));
});

const test=require('node:test'),assert=require('node:assert/strict');
const rules=require('../data/input_sequence_rules.cjs'),fixtures=require('../data/input_sequences.cjs');
const one=()=>[{id:'sample_case',steps:[{label:'step',dt:1,down:['space'],expect:{shots:1}}]}];
test('all saved sequences are valid and returned as independent copies',()=>{
  const result=rules.validate(fixtures);assert.equal(result.length,11);assert.deepEqual(result,fixtures);
  result[0].steps[0].expect.shots=999;assert.equal(fixtures[0].steps[0].expect.shots,1);
});
test('empty, duplicate and oversized scenario collections fail',()=>{
  for(const value of [null,[],Array(51).fill(one()[0]),[...one(),...one()]])assert.throws(()=>rules.validate(value));
});
test('invalid and excessive time cannot silently advance',()=>{
  for(const dt of [-1,NaN,Infinity,30001]){const value=one();value[0].steps[0].dt=dt;assert.throws(()=>rules.validate(value));}
  const value=one();value[0].steps=Array.from({length:2},()=>({label:'long',dt:16000,expect:{shots:0}}));assert.throws(()=>rules.validate(value));
});
test('unknown, duplicate and conflicting key edges are rejected',()=>{
  for(const down of [['toString'],['space','space'],'space']){const value=one();value[0].steps[0].down=down;assert.throws(()=>rules.validate(value));}
  const value=one();value[0].steps[0].up=['space'];assert.throws(()=>rules.validate(value));
});
test('typos in fixture fields or expectations are not ignored',()=>{
  for(const edit of [s=>s.dowm=['space'],s=>s.expect={shot:1},s=>s.expect={shots:NaN},s=>s.expect={},s=>s.aim='back',s=>s.mouse=1,s=>s.expect={events:{'charge/missing':1}}]){const value=one();edit(value[0].steps[0]);assert.throws(()=>rules.validate(value));}
});
test('comparison supports numeric tolerance but not missing values',()=>{
  assert.deepEqual(rules.compare({shots:1,speed:315+1e-8,lock:null},{shots:1,speed:315,lock:null},[]),[]);
  assert.equal(rules.compare({},{shots:1},[]).length,1);assert.equal(rules.compare({lock:'dash'},{lock:null},[]).length,1);
});
test('event checks distinguish cancellation, completion and different actions',()=>{
  const events=[{actionId:'charged_shot_primary',type:'cancel'},{actionId:'hit_light',type:'complete'}];
  assert.deepEqual(rules.compare({},{events:{'charged_shot_primary/cancel':1,'charged_shot_primary/fire':0}},events),[]);
  assert.equal(rules.compare({},{events:{'charged_shot_primary/complete':1}},events).length,1);
});

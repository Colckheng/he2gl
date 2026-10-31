const {test} = require('node:test');
const assert = require('node:assert/strict');
const R = require('../../public/relay-rules.js');
const play = () => R.reduce(R.initial(),{type:'start'});
const upload = () => R.reduce(play(),{type:'activate',distance:20});
test('briefing and paused worlds cannot tick, hurt or interact',()=>{
  for(const s of [R.initial(),{...upload(),paused:true}])
    for(const event of [{type:'tick',delta:1000},{type:'damage',amount:100},{type:'activate',distance:0},{type:'kill'}])
      assert.deepEqual(R.reduce(s,event),s);
});
test('terminal proximity gates a once-only activation',()=>{
  const s=play(); assert.deepEqual(R.reduce(s,{type:'activate',distance:151}),s);
  const active=upload();assert.equal(active.remaining,4);
  assert.deepEqual(R.reduce(active,{type:'activate',distance:0}),active);
});
test('two finite waves and upload are both required before extraction',()=>{
  let s=upload();
  for(let i=0;i<4;i++) s=R.reduce(s,{type:'kill'});
  s=R.reduce(s,{type:'tick',delta:5499});assert.equal(s.wave,1);
  s=R.reduce(s,{type:'tick',delta:1});assert.equal(s.wave,2);assert.equal(s.remaining,6);
  s=R.reduce(s,{type:'tick',delta:60000});assert.equal(s.phase,'upload');
  for(let i=0;i<6;i++) s=R.reduce(s,{type:'kill'});
  assert.equal(s.phase,'extract');assert.equal(s.kills,10);
  assert.equal(R.reduce(s,{type:'extract',distance:101}).phase,'extract');
  s=R.reduce(s,{type:'extract',distance:100});assert.equal(s.phase,'won');
  assert.deepEqual(R.reduce(s,{type:'damage',amount:100}),s);
});
test('clearing waves early does not skip upload time',()=>{
  let s=upload();for(let i=0;i<4;i++)s=R.reduce(s,{type:'kill'});
  s=R.reduce(s,{type:'tick',delta:5500});
  for(let i=0;i<6;i++)s=R.reduce(s,{type:'kill'});
  assert.equal(s.phase,'upload');s=R.reduce(s,{type:'tick',delta:54500});assert.equal(s.phase,'extract');
});
test('damage cooldown, death and terminal outcome are deterministic',()=>{
  let s=R.reduce(play(),{type:'damage',amount:12});assert.equal(s.hp,88);
  s=R.reduce(s,{type:'damage',amount:12});assert.equal(s.hp,88);
  s=R.reduce(s,{type:'tick',delta:750});s=R.reduce(s,{type:'damage',amount:100});assert.equal(s.phase,'lost');
  assert.deepEqual(R.reduce(s,{type:'extract',distance:0}),s);
  assert.equal(R.initial().hp,100);
});
test('swept projectiles collide when both endpoints are outside',()=>{
  const a={x:0,y:5},b={x:1000,y:5};
  assert.equal(R.segmentRect(a,b,{x:100,y:0,w:10,h:10}),.1);
  assert.equal(R.segmentRect({x:0,y:11},{x:1000,y:11},{x:100,y:0,w:10,h:10}),null);
  assert.equal(R.segmentCircle(a,b,{x:100,y:5},10),.09);
  assert.equal(R.segmentCircle(a,a,{x:100,y:5},10),null);
  assert.equal(R.segmentRect({x:101,y:5},{x:101,y:5},{x:100,y:0,w:10,h:10}),0);
});
test('spawn, terminal approach, extraction and gates do not overlap obstacle footprints',()=>{
  for(const p of [R.map.spawn,R.map.exit,...R.map.gates,{x:R.map.terminal.x,y:R.map.terminal.y+80}])
    for(const r of R.map.obstacles)assert.equal(R.segmentRect(p,p,r,22),null,JSON.stringify(p));
});
test('corner route escapes the coolant rack regression without crossing cover',()=>{
  const start={x:1928,y:1034},goal={x:1538,y:1316};
  const route=R.route(start,goal);assert.ok(route.length>=2);
  let a=start;
  for(const b of route){for(const r of R.map.obstacles)assert.equal(R.segmentRect(a,b,r,34),null);a=b;}
  assert.deepEqual(route.at(-1),goal);
});
test('every gate has a collision-free route to all player regions',()=>{
  for(const start of R.map.gates)for(const goal of [R.map.spawn,R.map.exit,{x:1300,y:930},{x:1500,y:1260}]){
    const route=R.route(start,goal);assert.ok(route.length>0);
    let a=start;for(const b of route){for(const r of R.map.obstacles)assert.equal(R.segmentRect(a,b,r,34),null);a=b;}
    assert.deepEqual(a,goal);
  }
});

const test = require('node:test'), assert = require('node:assert/strict');
const aim = require('../../public/aim-input.js');
const point = (degrees, radius=200) => ({x:Math.cos(degrees*Math.PI/180)*radius,y:Math.sin(degrees*Math.PI/180)*radius});
const sample = (state, pointer, overrides={}) => aim.resolve(state,{origin:{x:0,y:0},pointer,pointerValid:true,hasPointerAim:true,move:{x:0,y:0},armed:true,...overrides});
test('all eight body boundaries reject jitter but pass deliberate sector changes',()=>{
  for(let center=-135;center<=180;center+=45){
    let s=sample(aim.initial(),point(center));
    const original=s.direction;
    for(const offset of [21.8,23.2,21.8,23.2]){s=sample(s,point(center+offset));assert.equal(s.direction,original);}
    s=sample(s,point(center+28));assert.notEqual(s.direction,original);
    const changed=s.direction;s=sample(s,point(center+22));assert.equal(s.direction,changed);
    s=sample(s,point(center+17));assert.equal(s.direction,original);
  }
});
test('body hysteresis never quantizes the continuous aiming vector',()=>{
  const s=sample(aim.initial('right'),point(24));assert.equal(s.direction,'right');
  assert.ok(Math.abs(Math.atan2(s.vector.y,s.vector.x)*180/Math.PI-24)<1e-9);
});
test('near zone holds vector through center crossing until 24 world pixels',()=>{
  let s=sample(aim.initial('right'),point(12));const v=s.vector;
  for(const p of [point(180,15),point(0,2),point(180,2),point(180,23.9)]){
    s=sample(s,p);assert.equal(s.near,true);assert.deepEqual(s.vector,v);assert.equal(s.target,null);
  }
  s=sample(s,point(180,24));assert.equal(s.near,false);assert.equal(s.direction,'left');assert.ok(s.vector.x<-.999);
});
test('near protection and target validity use world coordinates independent of origin',()=>{
  const s=aim.initial('right');const origin={x:900,y:1200};
  const a=sample(s,{x:915,y:1200},{origin});assert.equal(a.near,true);
  const b=sample(a,{x:925,y:1200},{origin});assert.equal(b.near,false);assert.equal(b.target.x,925);
});
test('first keyboard movement and shot resolve from the same new direction',()=>{
  const s=sample(aim.initial('down'),null,{pointerValid:false,hasPointerAim:false,move:{x:1,y:0}});
  assert.equal(s.direction,'right');assert.deepEqual(s.vector,{x:1,y:0});
});
test('invalid pointer retains last valid aim without retaining a stale target',()=>{
  const start=sample(aim.initial(),point(-35));
  const end=sample(start,point(140),{pointerValid:false});
  assert.equal(end.direction,start.direction);assert.deepEqual(end.vector,start.vector);assert.equal(end.target,null);
});
test('stationary mouse remains valid while the character moves',()=>{
  let s=sample(aim.initial('right'),{x:200,y:0});
  s=sample(s,{x:200,y:0},{origin:{x:200,y:100},move:{x:0,y:1}});
  assert.equal(s.direction,'up');assert.deepEqual(s.vector,{x:0,y:-1});
});
test('unarmed movement follows movement and preserves its direction on release',()=>{
  let s=sample(aim.initial(),point(0),{armed:false,move:{x:-1,y:0}});assert.equal(s.direction,'left');
  s=sample(s,point(0),{armed:false});assert.equal(s.direction,'left');assert.equal(s.target,null);
});
test('shot from an offset muzzle points exactly toward a target in front',()=>{
  const muzzle={x:20,y:10}, target={x:100,y:0};
  const shot=aim.resolveShot({muzzle,vector:{x:5,y:0},target,near:false});
  const distance=Math.hypot(target.x-muzzle.x,target.y-muzzle.y);
  assert.equal(shot.reason,'target');assert.deepEqual(shot.target,target);
  assert.ok(Math.abs(muzzle.x+shot.vector.x*distance-target.x)<1e-9);
  assert.ok(Math.abs(muzzle.y+shot.vector.y*distance-target.y)<1e-9);
  assert.ok(Math.abs(Math.hypot(shot.vector.x,shot.vector.y)-1)<1e-12);
});
test('near shot retains the last continuous aim instead of correcting to the target',()=>{
  const forward=point(24,7);
  const shot=aim.resolveShot({muzzle:{x:20,y:10},vector:forward,target:{x:100,y:0},near:true});
  assert.equal(shot.reason,'near');assert.equal(shot.target,null);
  assert.ok(Math.abs(Math.atan2(shot.vector.y,shot.vector.x)*180/Math.PI-24)<1e-9);
  assert.ok(Math.abs(Math.hypot(shot.vector.x,shot.vector.y)-1)<1e-12);
});
test('targets behind or perpendicular to the muzzle cannot reverse a shot',()=>{
  for(const target of [{x:19,y:10},{x:20,y:100},{x:20,y:-100}]){
    const shot=aim.resolveShot({muzzle:{x:20,y:10},vector:{x:9,y:0},target});
    assert.deepEqual(shot,{vector:{x:1,y:0},target:null,reason:'behind-muzzle'});
  }
  const diagonal=aim.resolveShot({muzzle:{x:0,y:0},vector:{x:-3,y:4},target:{x:3,y:-4}});
  assert.deepEqual(diagonal,{vector:{x:-.6,y:.8},target:null,reason:'behind-muzzle'});
});
test('targets at or within the muzzle tolerance retain forward aim',()=>{
  for(const target of [{x:0,y:0},{x:1e-6,y:0},{x:-1e-7,y:0}]){
    const shot=aim.resolveShot({muzzle:{x:0,y:0},vector:{x:3,y:4},target});
    assert.deepEqual(shot,{vector:{x:.6,y:.8},target:null,reason:'at-muzzle'});
  }
});
test('missing and invalid targets use a normalized forward vector',()=>{
  for(const target of [null,undefined,{x:NaN,y:0},{x:1,y:Infinity},{x:'1',y:0}]){
    const shot=aim.resolveShot({muzzle:{x:0,y:0},vector:{x:0,y:-9},target});
    assert.deepEqual(shot,{vector:{x:0,y:-1},target:null,reason:'no-target'});
  }
});
test('invalid forward vectors default right and never produce NaN',()=>{
  for(const vector of [null,undefined,{x:0,y:0},{x:NaN,y:1},{x:1,y:Infinity},{x:'1',y:0}]){
    assert.deepEqual(aim.resolveShot({muzzle:{x:0,y:0},vector}),
      {vector:{x:1,y:0},target:null,reason:'no-target'});
    const behind=aim.resolveShot({muzzle:{x:0,y:0},vector,target:{x:-1,y:0}});
    assert.deepEqual(behind,{vector:{x:1,y:0},target:null,reason:'behind-muzzle'});
  }
  assert.deepEqual(aim.resolveShot(),{vector:{x:1,y:0},target:null,reason:'no-target'});
});
test('invalid muzzle and overflowing target distances safely retain forward aim',()=>{
  for(const muzzle of [null,{x:NaN,y:0},{x:0,y:Infinity},{x:-Number.MAX_VALUE,y:0}]){
    const shot=aim.resolveShot({muzzle,vector:{x:0,y:1},target:{x:Number.MAX_VALUE,y:0}});
    assert.deepEqual(shot,{vector:{x:0,y:1},target:null,reason:'no-target'});
  }
});
test('very large and very small finite forward vectors remain unit length',()=>{
  for(const magnitude of [Number.MAX_VALUE,Number.MIN_VALUE]){
    const shot=aim.resolveShot({vector:{x:magnitude,y:magnitude}});
    assert.ok(Math.abs(shot.vector.x-Math.SQRT1_2)<1e-12);
    assert.ok(Math.abs(shot.vector.y-Math.SQRT1_2)<1e-12);
    assert.ok(Math.abs(Math.hypot(shot.vector.x,shot.vector.y)-1)<1e-12);
  }
});
test('shot resolution does not mutate or alias input vectors and targets',()=>{
  const vector=Object.freeze({x:1,y:0}), target=Object.freeze({x:100,y:2});
  const input=Object.freeze({muzzle:Object.freeze({x:20,y:10}),vector,target,near:false});
  const shot=aim.resolveShot(input);
  assert.notEqual(shot.vector,vector);assert.notEqual(shot.target,target);
  assert.deepEqual(vector,{x:1,y:0});assert.deepEqual(target,{x:100,y:2});
});

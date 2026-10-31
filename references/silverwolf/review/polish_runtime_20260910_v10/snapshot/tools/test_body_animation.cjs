const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../public/assets/data/silverwolf_runtime_v1.json');
const body = require('../public/body-animation.js');
const {generate} = require('./build_runtime_config.cjs');

test('crisp sample removes overlay only for down-right unarmed run', () => {
  for (const direction of config.directions) for (const actionId of Object.keys(config.actions)) {
    const variant=config.frameVariants.run[direction]||config.frameVariants.run.default;
    const weights=config.frameWeights[variant.count];
    const phase=480*weights[0]/weights.reduce((a,b)=>a+b,0)*0.9;
    const current=body.sample(config,'run',direction,phase,480,actionId);
    const legacy=body.sample(config,'run',direction,phase,480);
    assert.ok(legacy.overlayAlpha>0);
    if(actionId==='run_unarmed'&&direction==='down_right') assert.equal(current.overlayAlpha,0);
    else assert.deepEqual(current,legacy,`${actionId}/${direction}`);
  }
});
test('all samples retain original frame timing, including loop and negative phases', () => {
  for (let phase=-480;phase<=960;phase+=0.5) {
    const a=body.sample(config,'run','down_right',phase,480,'run_unarmed');
    const b=body.sample(config,'run','down_right',phase,480);
    assert.deepEqual([a.frame,a.nextFrame,a.blend],[b.frame,b.nextFrame,b.blend]);
    assert.equal(a.overlayAlpha,0);
    assert.deepEqual(a,body.sample(config,'run','down_right',phase+480,480,'run_unarmed'));
  }
});
test('legacy sampler matches independent previous formula for every direction', () => {
  for(const direction of config.directions) for(let phase=0;phase<480;phase+=0.5){
    const variant=config.frameVariants.run[direction]||config.frameVariants.run.default;
    const weights=config.frameWeights[variant.count],total=weights.reduce((a,b)=>a+b,0);
    const position=phase/480*total;let cursor=0,frame=0;
    while(frame<weights.length-1&&position>cursor+weights[frame]) cursor+=weights[frame++];
    const t=Math.min(1,Math.max(0,((position-cursor)/weights[frame]-config.blendStart)/(1-config.blendStart)));
    const blend=t*t*(3-2*t),sample=body.sample(config,'run',direction,phase,480);
    assert.equal(sample.frame,frame);assert.equal(sample.blend,blend);
    assert.equal(sample.overlayAlpha,blend>0.02?blend*config.blendStrength:0);
  }
});
test('profile configuration rejects unknown actions/directions and invalid strengths',()=>{
  for(const change of [c=>c.bodyAnimationProfiles.unknown={},c=>c.bodyAnimationProfiles.run_unarmed.bad={},
    c=>c.bodyAnimationProfiles.run_unarmed.down_right.blendStrength=-1,
    c=>c.bodyAnimationProfiles.run_unarmed.down_right.blendStrength=NaN,
    c=>c.blendStart=1,c=>c.frameWeights[6][0]=0]){
    const bad=structuredClone(config);change(bad);assert.throws(()=>generate(bad));
  }
});

test('independent neutral pose is scoped to down-right unarmed idle',()=>{
  for(const actionId of Object.keys(config.actions))for(const direction of config.directions)
    assert.equal(Boolean(body.staticPose(config,actionId,direction)),actionId==='idle_unarmed'&&direction==='down_right');
});
test('static registration compensates collider offset without changing world geometry',()=>{
  const legacy=body.registration(config),neutral=body.registration(config,body.staticPose(config,'idle_unarmed','down_right'));
  assert.equal(neutral.offset.x-legacy.offset.x,81);
  for(const scale of [0.28,0.32,0.45])for(const axis of ['x','y'])
    assert.ok(Math.abs((neutral.offset[axis]-neutral.origin[axis]*768)*scale-(legacy.offset[axis]-legacy.origin[axis]*768)*scale)<1e-10);
});
test('static assets validate path, direction, origin and single-pose acceptance',()=>{
  for(const change of [p=>p.path='../bad.png',p=>p.origin.x=NaN,p=>p.origin.x=2,p=>p.visualAccepted=true,p=>p.sha256='bad']){
    const bad=structuredClone(config);change(bad.staticBodyPoses.idle_unarmed.down_right);assert.throws(()=>generate(bad));
  }
});

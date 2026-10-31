const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../../public/assets/data/silverwolf_runtime_v1.json');
const body = require('../../public/body-animation.js');
const {generate} = require('../build/build_runtime_config.cjs');

test('Q版序列只覆盖右下徒手待机和跑步，所有56帧共用脚底原点',()=>{
  assert.equal(body.sequenceAssets(config).length,56);
  for(const actionId of Object.keys(config.actions)) for(const direction of config.directions) {
    const clip=body.sequence(config,actionId,direction);
    assert.equal(Boolean(clip),direction==='down_right'&&['idle_unarmed','run_unarmed'].includes(actionId));
    if(!clip) continue;
    const baseline=body.registration(config);
    for(let frame=0;frame<clip.count;frame++) {
      const phase=(frame+0.5)*clip.cycleMs/clip.count;
      assert.equal(body.sequenceFrame(clip,phase),frame);
      assert.equal(body.sequenceFrame(clip,phase+clip.cycleMs),frame);
      assert.equal(body.sequenceFrame(clip,phase-clip.cycleMs),frame);
      const pose=body.texturePose(config,`${clip.texturePrefix}_${frame}`);
      assert.deepEqual(pose.origin,{x:.5,y:690/768});
      const r=body.registration(config,pose);
      for(const axis of ['x','y']) assert.ok(Math.abs(r.offset[axis]-r.origin[axis]*768
        -(baseline.offset[axis]-baseline.origin[axis]*768))<1e-10);
    }
    assert.equal(body.texturePose(config,`${clip.texturePrefix}_${clip.count}`),null);
    assert.equal(body.texturePose(config,`${clip.texturePrefix}_-1`),null);
  }
});

test('render sequence metadata rejects timing, paths, duplicate keys and changing origin',()=>{
  for(const mutate of [p=>p.count=0,p=>p.count=1.5,p=>p.cycleMs=0,p=>p.pathPrefix='../bad_',
    p=>p.origin.y=.7,p=>p.visualAccepted=true,p=>p.texturePrefix='chibi3d_run_down_right']) {
    const bad=structuredClone(config);mutate(bad.bodySequences.idle_unarmed.down_right);
    assert.throws(()=>generate(bad));
  }
});

test('all runtime body directions use crisp frames without ghost overlays', () => {
  for (const direction of config.directions) for (const actionId of Object.keys(config.actions)) {
    const variant=config.frameVariants.run[direction]||config.frameVariants.run.default;
    const weights=config.frameWeights[variant.count];
    const phase=480*weights[0]/weights.reduce((a,b)=>a+b,0)*0.9;
    const current=body.sample(config,'run',direction,phase,480,actionId);
    const legacy=body.sample({...config,blendStrength:0.55,bodyAnimationProfiles:{}},'run',direction,phase,480);
    assert.ok(legacy.overlayAlpha>0);
    assert.equal(current.overlayAlpha,0,`${actionId}/${direction}`);
    assert.deepEqual([current.frame,current.nextFrame,current.blend],[legacy.frame,legacy.nextFrame,legacy.blend]);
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

test('all directions have planted idle/shoot/aim bases; authored neutral keeps precedence',()=>{
  for(const actionId of Object.keys(config.actions))for(const direction of config.directions)
    assert.equal(Boolean(body.staticPose(config,actionId,direction)),['idle','shoot','aim'].includes(config.actions[actionId].mode));
  assert.equal(body.staticPose(config,'idle_unarmed','down_right').texture,'idle_unarmed_down_right_0');
  assert.equal(body.staticAssets(config).length,9);
});
test('static registration compensates collider offset without changing world geometry',()=>{
  const legacy=body.registration(config),neutral=body.registration(config,body.staticPose(config,'idle_unarmed','down_right'));
  assert.equal(neutral.offset.x-legacy.offset.x,81);
  for(const scale of [0.28,0.32,0.45])for(const axis of ['x','y'])
    assert.ok(Math.abs((neutral.offset[axis]-neutral.origin[axis]*768)*scale-(legacy.offset[axis]-legacy.origin[axis]*768)*scale)<1e-10);
  for(const pose of body.staticAssets(config))for(const axis of ['x','y']){
    const registered=body.registration(config,pose);
    assert.ok(Math.abs(registered.offset[axis]-registered.origin[axis]*768-(legacy.offset[axis]-legacy.origin[axis]*768))<1e-10);
  }
});
test('static assets validate path, direction, origin and single-pose acceptance',()=>{
  for(const change of [p=>p.path='../bad.png',p=>p.origin.x=NaN,p=>p.origin.x=2,p=>p.visualAccepted=true,p=>p.sha256='bad']){
    const bad=structuredClone(config);change(bad.staticBodyPoses.idle_unarmed.down_right);assert.throws(()=>generate(bad));
  }
});

test('28 manually registered frames preserve world collider geometry at all player scales',()=>{
  let count=0;
  const baseline=body.registration(config);
  for(const [direction,entry] of Object.entries(config.runBodyRegistrations))for(let i=0;i<entry.anchorXs.length;i++){
    const pose=body.runPose(config,direction,i),registered=body.registration(config,pose);count++;
    assert.equal(pose.origin.y,config.origin.y);
    assert.deepEqual(pose,body.texturePose(config,`run_${direction}_${i}`));
    assert.ok(Math.abs(entry.anchorXs[i]-pose.origin.x*768-entry.targetOffsetX)<1e-10);
    for(const scale of [0.28,0.32,0.45])for(const axis of ['x','y'])
      assert.ok(Math.abs((registered.offset[axis]-registered.origin[axis]*768)*scale
        -(baseline.offset[axis]-baseline.origin[axis]*768)*scale)<1e-10);
  }
  assert.equal(count,28);
  for(let i=0;i<6;i++)assert.equal(body.runPose(config,'down_right',i),null);
});

test('registration never wraps invalid frames or guesses unknown textures and stale versions',()=>{
  for(const frame of [-1,4,0.5,NaN])assert.equal(body.runPose(config,'right',frame),null);
  for(const texture of ['run_right_4','run_unknown_0','idle_standing_right_0','run_right_0_extra'])
    assert.equal(body.texturePose(config,texture),null);
  const stale=structuredClone(config);stale.frameVariants.run.default.version='new_art';
  assert.equal(body.runPose(stale,'right',0),null);
});

test('registration metadata rejects incorrect sources, counts, coordinates and acceptance',()=>{
  for(const change of [e=>e.sourceVersion='v2',e=>e.anchorXs.pop(),e=>e.anchorXs[0]=NaN,
    e=>e.anchorXs[0]=769,e=>e.targetOffsetX=100,e=>e.targetOffsetX=NaN,e=>e.sourceHashes[0]='bad',
    e=>e.sourceHashes.pop(),e=>e.landmarksSha256='bad',e=>e.visualAccepted=true,e=>e.method='bounds']){
    const bad=structuredClone(config);change(bad.runBodyRegistrations.right);assert.throws(()=>generate(bad));
  }
  const bad=structuredClone(config);bad.runBodyRegistrations.unknown=bad.runBodyRegistrations.right;
  assert.throws(()=>generate(bad));
});

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '..');
const directory = path.join(root, 'public/assets/data');

function generate(config) {
  assert.equal(config.version, 1);
  assert.equal(new Set(config.directions).size, 8, 'Eight unique directions required');
  for (const [id, action] of Object.entries(config.actions)) {
    assert.ok(action.cycle > 0 && Number.isFinite(action.cycle), `${id}: invalid cycle`);
    assert.ok(Number.isFinite(action.priority), `${id}: missing priority`);
    assert.ok(typeof action.loop === 'boolean' && action.stance, `${id}: invalid state`);
    let previous = -1;
    const eventTypes = new Set();
    for (const event of action.events || []) {
      assert.ok(['fire','revive'].includes(event.type), `${id}: unknown event`);
      assert.ok(Number.isFinite(event.atMs) && event.atMs > 0 && event.atMs <= action.cycle && event.atMs >= previous,
        `${id}: invalid event timing`);
      assert.ok(!eventTypes.has(event.type), `${id}: duplicate event`);
      assert.ok(!action.loop, `${id}: looping event not supported`);
      eventTypes.add(event.type); previous = event.atMs;
    }
    if (action.meleeWindow) {
      const {startMs,endMs} = action.meleeWindow;
      assert.ok(!action.loop && action.stance === 'melee' && Number.isFinite(startMs) && Number.isFinite(endMs)
        && startMs >= 0 && startMs < endMs && endMs <= action.cycle, `${id}: invalid melee window`);
    }
  }
  for (const direction of config.directions) {
    const variant = config.frameVariants.run[direction] || config.frameVariants.run.default;
    assert.equal(config.frameWeights[variant.count]?.length, variant.count, `${direction}: frame weights`);
    assert.ok(config.aimPoses[direction], `${direction}: aim pose missing`);
  }
  assert.ok(Number.isFinite(config.blendStart) && config.blendStart >= 0 && config.blendStart < 1, 'Invalid blend start');
  assert.ok(Number.isFinite(config.blendStrength) && config.blendStrength >= 0 && config.blendStrength <= 1, 'Invalid blend strength');
  for (const weights of Object.values(config.frameWeights))
    assert.ok(weights.every(value => Number.isFinite(value) && value > 0), 'Invalid frame weight');
  for (const [direction, entry] of Object.entries(config.runBodyRegistrations || {})) {
    assert.ok(config.directions.includes(direction), 'Invalid run registration direction');
    const variant = config.frameVariants.run[direction] || config.frameVariants.run.default;
    assert.equal(entry.sourceVersion, variant.version, 'Run registration source version mismatch');
    assert.equal(entry.method, 'manual-mid-waist-horizontal-registration');
    assert.equal(entry.visualAccepted, false, 'Registration is not art acceptance');
    assert.ok(Number.isFinite(entry.targetOffsetX) && Math.abs(entry.targetOffsetX) <= 64, 'Invalid run target offset');
    assert.ok(Array.isArray(entry.anchorXs) && entry.anchorXs.length === variant.count, 'Run landmark count mismatch');
    assert.ok(entry.anchorXs.every(x => Number.isInteger(x) && x >= 0 && x <= config.canvasSize
      && x - entry.targetOffsetX >= 0 && x - entry.targetOffsetX <= config.canvasSize), 'Invalid run landmark');
    assert.ok(Array.isArray(entry.sourceHashes) && entry.sourceHashes.length === variant.count
      && entry.sourceHashes.every(hash => /^[a-f0-9]{64}$/.test(hash)), 'Invalid run source hashes');
    assert.ok(/^[a-f0-9]{64}$/.test(entry.landmarksSha256), 'Invalid landmark file hash');
  }
  for (const [actionId, profiles] of Object.entries(config.bodyAnimationProfiles || {})) {
    assert.ok(Object.hasOwn(config.actions, actionId), `Unknown body profile action: ${actionId}`);
    for (const [direction, profile] of Object.entries(profiles)) {
      assert.ok(config.directions.includes(direction), `Unknown body profile direction: ${direction}`);
      assert.ok(typeof profile.id === 'string' && profile.id.length && profile.visualAccepted === false, 'Body sample must remain unaccepted');
      assert.ok(Number.isFinite(profile.blendStrength) && profile.blendStrength >= 0 && profile.blendStrength <= 1, 'Invalid body blend strength');
    }
  }
  for (const weapon of Object.values(config.weapons)) {
    assert.ok(weapon.scale > 0 && weapon.grip && weapon.muzzle, 'Invalid weapon rig');
  }
  assert.ok(config.bodyCollider.width > 0 && config.bodyCollider.height > 0 &&
    Number.isFinite(config.bodyCollider.offset.x) && Number.isFinite(config.bodyCollider.offset.y), 'Invalid body collider');
  const staticTextures = new Set();
  for (const [direction,pose] of Object.entries(config.standingBodyPoses || {})) {
    assert.ok(config.directions.includes(direction), 'Invalid standing direction');
    assert.ok(/^idle_[a-z0-9_]+$/.test(pose.texture) && !staticTextures.has(pose.texture), 'Invalid standing texture');
    staticTextures.add(pose.texture);
    assert.ok(/^assets\/sprites\/silverwolf\/idle\/[a-z0-9_]+\.png$/.test(pose.path) && /^[a-f0-9]{64}$/.test(pose.sha256), 'Invalid standing path/hash');
    assert.ok(pose.origin && ['x','y'].every(axis => Number.isFinite(pose.origin[axis]) && pose.origin[axis]>=0 && pose.origin[axis]<=1), 'Invalid standing origin');
    assert.ok(pose.stage==='restored-standing-base' && pose.visualAccepted===false, 'Standing bases are not accepted animations');
  }
  for (const [actionId, directions] of Object.entries(config.staticBodyPoses || {})) {
    assert.ok(Object.hasOwn(config.actions, actionId) && config.actions[actionId].mode === 'idle', 'Static body requires an idle action');
    for (const [direction, pose] of Object.entries(directions)) {
      assert.ok(config.directions.includes(direction), 'Invalid static pose direction');
      assert.ok(/^idle_[a-z0-9_]+$/.test(pose.texture) && !staticTextures.has(pose.texture), 'Invalid or duplicate static texture');
      staticTextures.add(pose.texture);
      assert.ok(/^assets\/sprites\/silverwolf\/idle\/[a-z0-9_]+\.png$/.test(pose.path) && /^[a-f0-9]{64}$/.test(pose.sha256), 'Invalid static asset path/hash');
      assert.ok(pose.origin && ['x','y'].every(axis => Number.isFinite(pose.origin[axis]) && pose.origin[axis] >= 0 && pose.origin[axis] <= 1), 'Invalid static pose origin');
      assert.ok(pose.stage === 'single-neutral-base' && pose.visualAccepted === false, 'Single base must not imply accepted animation');
    }
  }
  const actionManifest = {
    version:config.version, character:config.character,
    generatedFrom:'silverwolf_runtime_v1.json',
    delivery:{...config.delivery, directions:config.directions, renderTargetFps:config.renderTargetFps, timelineFrames:config.timelineSteps},
    statePriority:config.statePriority,
    bodyAnimationProfiles:config.bodyAnimationProfiles || {},
    staticBodyPoses:config.staticBodyPoses || {},
    standingBodyPoses:config.standingBodyPoses || {},
    runBodyRegistrations:config.runBodyRegistrations || {},
    actions:Object.entries(config.actions).map(([id,a])=>({id,tier:a.tier,stance:a.stance,loop:a.loop,
      frames:a.reviewFrames,cycleMs:a.cycle,priority:a.priority,events:a.events||[],meleeWindow:a.meleeWindow||null,
      bodySource:config.standingBodyPoses && ['idle','shoot','aim'].includes(a.mode) ? 'restored planted standing bases; weapon arms not separately authored' : config.staticBodyPoses?.[id] ? 'single neutral base in configured directions; shared run / procedural elsewhere' : 'shared run keyframes / procedural pose',visualAccepted:false})),
  };
  const weaponManifest = {
    ...config.weaponManifest, generatedFrom:'silverwolf_runtime_v1.json',
    coordinateSpace:'Character anchors are world offsets. Weapon grip/support/muzzle are source-image pixel coordinates transformed with the rendered sprite.',
    characterAnchors:{...config.weaponManifest.characterAnchors,aimPoses:config.aimPoses},
    runtimeProfiles:Object.fromEntries(Object.entries(config.weapons).map(([id,w])=>[id,{
      type:w.type,texture:w.path,scale:w.scale,grip:w.grip,muzzle:w.muzzle,support:w.support,
      directions:w.type==='melee'?config.meleeDirectionPoints[id]:config.gunDirectionPoints[id],
      directionNotes:'Legacy direction offsets retained for future art calibration; gun muzzle and support now use the rendered image transform.',
    }])),
  };
  return {
    'silverwolf_runtime_v1.js':'// Generated by tools/build_runtime_config.cjs. Edit silverwolf_runtime_v1.json.\n'+
      'globalThis.SILVERWOLF_CONFIG = '+JSON.stringify(config,null,2)+';\n',
    'silverwolf_action_manifest_v1.json':JSON.stringify(actionManifest,null,2)+'\n',
    'weapon_rig_manifest_v1.json':JSON.stringify(weaponManifest,null,2)+'\n',
  };
}
function main() {
  const checking=process.argv.includes('--check');
  const config=JSON.parse(fs.readFileSync(path.join(directory,'silverwolf_runtime_v1.json'),'utf8'));
  for(const weapon of Object.values(config.weapons)) assert.ok(fs.existsSync(path.join(root,'public',weapon.path)),`Missing ${weapon.path}`);
  for (const [direction, entry] of Object.entries(config.runBodyRegistrations || {})) {
    for (const [frame, expected] of entry.sourceHashes.entries()) {
      const file = `assets/sprites/silverwolf/run/silverwolf_run_${direction}_${String(frame).padStart(2,'0')}_${entry.sourceVersion}.png`;
      assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,'public',file))).digest('hex'), expected, `${file}: registration source hash mismatch`);
    }
  }
  for(const pose of require('../public/body-animation.js').staticAssets(config)) {
    const bytes=fs.readFileSync(path.join(root,'public',pose.path));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),pose.sha256,`${pose.path}: source hash mismatch`);
    assert.equal(bytes.readUInt32BE(16),config.canvasSize,'Static canvas width mismatch');
    assert.equal(bytes.readUInt32BE(20),config.canvasSize,'Static canvas height mismatch');
    assert.equal(bytes[25],6,'Static PNG must be RGBA');
  }
  for(const [name,content] of Object.entries(generate(config))) {
    const file=path.join(directory,name);
    if(checking) assert.equal(fs.readFileSync(file,'utf8'),content,`${name} is stale; run node tools/build_runtime_config.cjs`);
    else fs.writeFileSync(file,content);
  }
  console.log(checking?'Runtime config and compatibility manifests are in sync.':'Generated runtime config and compatibility manifests.');
}
if(require.main===module) main();
module.exports={generate};

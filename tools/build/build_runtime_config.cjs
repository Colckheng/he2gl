const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const directory = path.join(root, 'public/assets/data');

function validate3DManifest(config, manifest, checkFiles = false) {
  assert.equal(manifest.version, 1, 'Unknown 3D manifest version');
  assert.deepEqual(Object.keys(manifest.clips).sort(), Object.keys(config.actions).sort(), '3D action coverage mismatch');
  const textures = new Set(), first = manifest.clips.idle_unarmed[config.directions[0]];
  const assetRoot = first.frameSize === 768 ? '3d_hd_v1' : '3d_v2';
  const validateStorage = (clip, stop = false) => {
    assert.ok([384,768].includes(clip.frameSize), 'Unsupported native 3D frame size');
    assert.equal(clip.frameSize, first.frameSize, 'All clips must share a virtual source size');
    const columns = clip.columns || 4;
    assert.equal(columns, stop ? (clip.packedFrame ? 7 : 8) : 4);
    if (clip.frameSize === 768) {
      const p = clip.packedFrame;
      assert.ok(p && ['x','y','width','height'].every(k=>Number.isInteger(p[k])), 'HD requires a fixed integer crop');
      assert.ok(p.x >= 0 && p.y >= 0 && p.width > 0 && p.height > 0
        && p.x + p.width <= clip.frameSize && p.y + p.height <= clip.frameSize, 'HD crop exceeds original canvas');
    } else assert.equal(clip.packedFrame, undefined, 'Legacy sheets use full frames');
    const width = (clip.packedFrame?.width || clip.frameSize) * columns;
    const height = (clip.packedFrame?.height || clip.frameSize) * Math.ceil(clip.count / columns);
    assert.ok(width <= 4096 && height <= 4096, 'Atlas exceeds supported texture dimensions');
    if (checkFiles) {
      const bytes = fs.readFileSync(path.join(root, 'public', clip.path));
      assert.equal(bytes.readUInt32BE(16), width, `${clip.path}: wrong sheet width`);
      assert.equal(bytes.readUInt32BE(20), height, `${clip.path}: wrong sheet height`);
      assert.equal(bytes[25], 6, `${clip.path}: expected RGBA`);
    }
  };
  for (const [action, clips] of Object.entries(manifest.clips)) {
    assert.deepEqual(Object.keys(clips).sort(), [...config.directions].sort(), `${action}: 3D directions missing`);
    for (const [direction, clip] of Object.entries(clips)) {
      assert.equal(clip.texture, `sw3d_${action}_${direction}`);
      assert.equal(clip.path, `assets/sprites/silverwolf/${assetRoot}/${action}/${direction}.png`);
      assert.ok(!textures.has(clip.texture), 'Duplicate 3D texture'); textures.add(clip.texture);
      assert.ok(Number.isInteger(clip.count) && clip.count >= 2 && clip.count <= 48, 'Invalid 3D frame count');
      assert.ok(Number.isFinite(clip.cycleMs) && clip.cycleMs > 0, 'Invalid 3D duration');
      assert.equal(typeof clip.loop, 'boolean');
      if (action === 'death') assert.equal(clip.loop, false, 'Death must hold its last pose');
      validateStorage(clip); assert.equal(clip.logicalSize, config.canvasSize);
      assert.ok(Number.isFinite(clip.displayScale) && clip.displayScale > 0);
      assert.equal(clip.displayScale, first.displayScale, 'All 3D clips must share scale');
      assert.deepEqual(clip.origin, first.origin, 'All 3D clips must share origin');
      assert.ok(['x','y'].every(axis => Number.isFinite(clip.origin[axis]) && clip.origin[axis] >= 0 && clip.origin[axis] <= 1));
      assert.equal(clip.bakedWeapon, true);
      assert.ok([null, 'primary', 'secondary', 'melee'].includes(clip.weaponKind));
      assert.ok(Array.isArray(clip.weaponFrames));
      if (config.actions[action].mode.includes('run') && manifest.locomotionStops) {
        const motion = clip.locomotion;
        assert.ok(motion && Number.isFinite(motion.stridePixels) && motion.stridePixels > 0, 'Missing locomotion stride');
        assert.equal(motion.referenceSpeed, config.playerSpeed, 'Stride reference speed mismatch');
        assert.ok(Math.abs(motion.stridePixels / motion.referenceSpeed * 1000 - clip.cycleMs) < 1e-6, 'Stride/cycle mismatch');
        assert.ok(Number.isFinite(motion.contactDuty) && motion.contactDuty > 0 && motion.contactDuty < .5);
      }
      if (checkFiles) {
        assert.equal(clip.weaponFrames.length, clip.count, `${action}/${direction}: socket count mismatch`);
        for (const sockets of clip.weaponFrames) {
          if (!sockets) continue;
          for (const name of ['grip','muzzle']) assert.ok(sockets[name] && ['x','y'].every(axis => Number.isFinite(sockets[name][axis])), 'Invalid 3D socket');
          if (sockets.support) assert.ok(['x','y'].every(axis => Number.isFinite(sockets.support[axis])), 'Invalid 3D support socket');
        }
      }
    }
  }
  const actionCount = textures.size;
  if (manifest.locomotionStops) {
    assert.deepEqual(Object.keys(manifest.locomotionStops).sort(), ['melee','primary','secondary','unarmed']);
    for (const [stance, clips] of Object.entries(manifest.locomotionStops)) {
      assert.deepEqual(Object.keys(clips).sort(), [...config.directions].sort(), `${stance}: stop directions missing`);
      for (const [direction, clip] of Object.entries(clips)) {
        assert.equal(clip.texture, `sw3d_stop_${stance}_${direction}`);
        assert.equal(clip.path, `assets/sprites/silverwolf/${assetRoot}/locomotion_stop/${stance}/${direction}.png`);
        assert.ok(!textures.has(clip.texture)); textures.add(clip.texture);
        validateStorage(clip, true); assert.equal(clip.count, 56); assert.equal(clip.framesPerVariant, 7);
        assert.deepEqual(clip.startingPhases, Array.from({length:8}, (_,i) => i/8));
        assert.equal(clip.cycleMs, 120); assert.equal(clip.loop, false);
        assert.equal(clip.frameSize, first.frameSize); assert.equal(clip.logicalSize, first.logicalSize);
        assert.equal(clip.displayScale, first.displayScale); assert.deepEqual(clip.origin, first.origin);
        assert.equal(clip.bakedWeapon, true); assert.equal(clip.weaponKind, stance === 'unarmed' ? null : stance);
        assert.ok(Array.isArray(clip.weaponFrames));
        if (checkFiles) {
          assert.equal(clip.weaponFrames.length, clip.count, `${stance}/${direction}: stop socket count mismatch`);
          for (const sockets of clip.weaponFrames) if (sockets) {
            for (const name of ['grip','muzzle']) assert.ok(sockets[name] && ['x','y'].every(axis => Number.isFinite(sockets[name][axis])), 'Invalid stop socket');
            if (sockets.support) assert.ok(['x','y'].every(axis => Number.isFinite(sockets.support[axis])), 'Invalid stop support');
          }
        }
      }
    }
  }
  return actionCount;
}

function generate(config, manifest3D = null) {
  if (manifest3D) validate3DManifest(config, manifest3D);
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
  const sequencePrefixes = new Set();
  for (const [actionId, directions] of Object.entries(config.bodySequences || {})) {
    assert.ok(Object.hasOwn(config.actions, actionId) && config.actions[actionId].loop, 'Sequence requires a looping action');
    for (const [direction, clip] of Object.entries(directions)) {
      assert.ok(config.directions.includes(direction), 'Invalid sequence direction');
      assert.ok(Number.isInteger(clip.count) && clip.count > 1 && clip.count <= 240, 'Invalid sequence count');
      assert.ok(Number.isFinite(clip.cycleMs) && clip.cycleMs > 0, 'Invalid sequence cycle');
      assert.ok(/^chibi3d_[a-z_]+$/.test(clip.texturePrefix) && !sequencePrefixes.has(clip.texturePrefix), 'Invalid sequence texture prefix');
      sequencePrefixes.add(clip.texturePrefix);
      assert.ok(/^assets\/sprites\/silverwolf\/chibi3d_v1\/(idle|run)\/[a-z_]+_$/.test(clip.pathPrefix), 'Invalid sequence path');
      assert.deepEqual(clip.origin, {x: 0.5, y: 690 / 768}, 'Sequence must retain the shared render origin');
      assert.equal(clip.visualAccepted, false, 'Sequence remains a review sample');
    }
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
    bodySequences:config.bodySequences || {},
    staticBodyPoses:config.staticBodyPoses || {},
    standingBodyPoses:config.standingBodyPoses || {},
    runBodyRegistrations:config.runBodyRegistrations || {},
    actions:Object.entries(config.actions).map(([id,a])=>({id,tier:a.tier,stance:a.stance,loop:a.loop,
      frames:a.reviewFrames,cycleMs:a.cycle,priority:a.priority,events:a.events||[],meleeWindow:a.meleeWindow||null,
      bodySource:manifest3D ? 'fixed-camera 3D render sprite sheets in all eight directions; silverwolf_3d_actions.json' : config.bodySequences?.[id] ? 'fixed-camera 3D render sequence in configured directions; existing art elsewhere' : config.standingBodyPoses && ['idle','shoot','aim'].includes(a.mode) ? 'restored planted standing bases; weapon arms not separately authored' : config.staticBodyPoses?.[id] ? 'single neutral base in configured directions; shared run / procedural elsewhere' : 'shared run keyframes / procedural pose',visualAccepted:false})),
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
  const manifest3DPath = path.join(directory, 'silverwolf_3d_actions.json');
  const manifest3D = fs.existsSync(manifest3DPath) ? JSON.parse(fs.readFileSync(manifest3DPath, 'utf8')) : null;
  if (manifest3D) {
    validate3DManifest(config, manifest3D, true);
    const vm = require('node:vm'), sandbox = {};
    vm.runInNewContext(fs.readFileSync(path.join(directory, 'silverwolf_3d_actions.js'), 'utf8'), sandbox);
    assert.equal(JSON.stringify(sandbox.SILVERWOLF_3D_ACTIONS), JSON.stringify(manifest3D), '3D JS/JSON manifest mismatch');
  }
  for(const weapon of Object.values(config.weapons)) assert.ok(fs.existsSync(path.join(root,'public',weapon.path)),`Missing ${weapon.path}`);
  for (const [direction, entry] of Object.entries(config.runBodyRegistrations || {})) {
    for (const [frame, expected] of entry.sourceHashes.entries()) {
      const file = `assets/sprites/silverwolf/run/silverwolf_run_${direction}_${String(frame).padStart(2,'0')}_${entry.sourceVersion}.png`;
      assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,'public',file))).digest('hex'), expected, `${file}: registration source hash mismatch`);
    }
  }
  for(const pose of require('../../public/body-animation.js').staticAssets(config)) {
    const bytes=fs.readFileSync(path.join(root,'public',pose.path));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),pose.sha256,`${pose.path}: source hash mismatch`);
    assert.equal(bytes.readUInt32BE(16),config.canvasSize,'Static canvas width mismatch');
    assert.equal(bytes.readUInt32BE(20),config.canvasSize,'Static canvas height mismatch');
    assert.equal(bytes[25],6,'Static PNG must be RGBA');
  }
  for(const frame of require('../../public/body-animation.js').sequenceAssets(config)) {
    const bytes=fs.readFileSync(path.join(root,'public',frame.path));
    assert.equal(bytes.readUInt32BE(16),config.canvasSize,`${frame.path}: sequence width mismatch`);
    assert.equal(bytes.readUInt32BE(20),config.canvasSize,`${frame.path}: sequence height mismatch`);
    assert.equal(bytes[25],6,`${frame.path}: sequence PNG must be RGBA`);
  }
  for(const [name,content] of Object.entries(generate(config, manifest3D))) {
    const file=path.join(directory,name);
    if(checking) assert.equal(fs.readFileSync(file,'utf8'),content,`${name} is stale; run node tools/build_runtime_config.cjs`);
    else fs.writeFileSync(file,content);
  }
  console.log(checking?'Runtime config and compatibility manifests are in sync.':'Generated runtime config and compatibility manifests.');
}
if(require.main===module) main();
module.exports={generate, validate3DManifest};

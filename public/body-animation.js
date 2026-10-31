/* Shared body sampling for gameplay and the fixed-canvas visual review. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SilverWolfBodyAnimation = api;
})(globalThis, function () {
  function sample(config, sourceAction, direction, phaseMs, cycleMs, actionId) {
    const variants = config.frameVariants[sourceAction];
    const count = (variants[direction] || variants.default).count;
    const weights = sourceAction === 'run' && config.frameWeights[count]
      ? config.frameWeights[count] : Array(count).fill(1);
    const profile = config.bodyAnimationProfiles?.[actionId]?.[direction];
    const strength = profile?.blendStrength ?? config.blendStrength;
    const position = (((phaseMs % cycleMs) + cycleMs) % cycleMs) / cycleMs
      * weights.reduce((sum, value) => sum + value, 0);
    let cursor = 0;
    for (let frame = 0; frame < count; frame++) {
      const end = cursor + weights[frame];
      if (position <= end || frame === count - 1) {
        const local = (position - cursor) / weights[frame];
        const t = Math.min(1, Math.max(0, (local - config.blendStart) / (1 - config.blendStart)));
        const blend = t * t * (3 - 2 * t);
        return {frame, nextFrame: (frame + 1) % count, blend,
          // Preserve the old overlay cutoff for all unchanged actions/directions.
          overlayAlpha: blend > 0.02 ? blend * strength : 0,
          profileId: profile?.id || 'legacy-overlay'};
      }
      cursor = end;
    }
  }
  function staticPose(config, actionId, direction) {
    const exact = config.staticBodyPoses?.[actionId]?.[direction];
    if (exact) return exact;
    return ['idle','shoot','aim'].includes(config.actions?.[actionId]?.mode)
      ? config.standingBodyPoses?.[direction] || null : null;
  }
  function staticAssets(config) {
    return [...Object.values(config.staticBodyPoses || {}).flatMap(Object.values),
      ...Object.values(config.standingBodyPoses || {})];
  }
  function sequence(config, actionId, direction) {
    return config.bodySequences?.[actionId]?.[direction] || null;
  }
  function sequenceFrame(clip, phaseMs) {
    const phase = ((phaseMs % clip.cycleMs) + clip.cycleMs) % clip.cycleMs;
    return Math.min(clip.count - 1, Math.floor(phase / clip.cycleMs * clip.count));
  }
  function sequenceAssets(config) {
    return Object.values(config.bodySequences || {}).flatMap(Object.values).flatMap(clip =>
      Array.from({length: clip.count}, (_, frame) => ({texture: `${clip.texturePrefix}_${frame}`,
        path: `${clip.pathPrefix}${String(frame).padStart(3, '0')}.png`, origin: clip.origin})));
  }
  function runPose(config, direction, frame) {
    const entry = config.runBodyRegistrations?.[direction];
    const variant = config.frameVariants.run[direction] || config.frameVariants.run.default;
    // A different source version must be reviewed again, never reuse stale landmarks.
    if (!entry || entry.sourceVersion !== variant.version || entry.anchorXs.length !== variant.count
      || !Number.isInteger(frame) || frame < 0 || frame >= variant.count) return null;
    return {origin: {x: (entry.anchorXs[frame] - entry.targetOffsetX) / config.canvasSize,
      y: config.origin.y}};
  }
  function texturePose(config, textureKey) {
    for (const clips of Object.values(config.bodySequences || {})) for (const clip of Object.values(clips)) {
      const prefix = `${clip.texturePrefix}_`;
      if (!textureKey.startsWith(prefix)) continue;
      const frame = textureKey.slice(prefix.length);
      if (/^(0|[1-9]\d*)$/.test(frame) && Number(frame) < clip.count) return {origin: clip.origin};
    }
    const match = /^run_([a-z_]+)_(\d+)$/.exec(textureKey);
    return match && config.directions.includes(match[1]) ? runPose(config, match[1], Number(match[2])) : null;
  }
  function registration(config, pose) {
    const origin = pose?.origin || config.origin;
    return {origin: {...origin}, offset: {
      x: config.bodyCollider.offset.x + (origin.x - config.origin.x) * config.canvasSize,
      y: config.bodyCollider.offset.y + (origin.y - config.origin.y) * config.canvasSize,
    }};
  }
  return {sample, staticPose, staticAssets, sequence, sequenceFrame, sequenceAssets, runPose, texturePose, registration};
});

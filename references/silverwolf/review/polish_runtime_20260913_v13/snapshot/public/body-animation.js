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
  function registration(config, pose) {
    const origin = pose?.origin || config.origin;
    return {origin: {...origin}, offset: {
      x: config.bodyCollider.offset.x + (origin.x - config.origin.x) * config.canvasSize,
      y: config.bodyCollider.offset.y + (origin.y - config.origin.y) * config.canvasSize,
    }};
  }
  return {sample, staticPose, staticAssets, registration};
});

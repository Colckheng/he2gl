(function (root) {
  const rules = {
    validate(input, actions, directions) {
      if (!input || input.version !== 1) throw new Error("Replay version must be 1");
      if (Object.hasOwn(input, "motionMode") && !["in_place", "travel"].includes(input.motionMode)) throw new Error("Unknown replay motion mode");
      if (!Number.isInteger(input.seed) || input.seed < 0 || input.seed > 0xffffffff) throw new Error("Replay seed must be uint32");
      if (!Array.isArray(input.steps) || !input.steps.length || input.steps.length > 100) throw new Error("Replay needs 1–100 steps");
      let total = 0;
      const steps = input.steps.map(step => {
        if (!step || !Object.hasOwn(actions, step.actionId)) throw new Error("Unknown replay action");
        if (!directions.includes(step.direction)) throw new Error("Unknown replay direction");
        if (!Number.isInteger(step.frames) || step.frames <= 0) throw new Error("Replay frames must be a positive integer");
        total += step.frames;
        if (total > 3600) throw new Error("Replay exceeds 3600 frames");
        return { actionId: step.actionId, direction: step.direction, frames: step.frames };
      });
      return { version: 1, seed: input.seed, ...(Object.hasOwn(input,"motionMode") ? {motionMode:input.motionMode} : {}), steps };
    },
    createRandom(seed) {
      let value = seed >>> 0;
      return () => ((value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296);
    },
    sample(scene) {
      const number = value => Number.isFinite(value) ? Math.round(value * 1e6) / 1e6 : null;
      const fields = (item, names) => Object.fromEntries(names.map(name => [name, number(item?.[name])]));
      const transform = ["x", "y", "scaleX", "scaleY", "rotation"];
      return {
        actionId: scene.activeActionId, direction: scene.state.direction,
        elapsedMs: number(scene.previewElapsed), runPhase: number(scene.runPhase),
        texture: scene.player?.texture.key || null, player: fields(scene.player, transform),
        ...(scene.getPreviewMotion && scene.isLab ? {motion: (() => {
          const motion=scene.getPreviewMotion();
          return {mode:motion.mode,model:motion.model,distance:number(motion.distance),
            displacement:fields(motion.displacement,["x","y"]),origin:fields(motion.origin,["x","y"]),blocked:motion.blocked};
        })()} : {}),
        weapon: { id: scene.currentWeaponId, rotation: number(scene.weaponSprite?.rotation),
          muzzle: scene.weaponPose?.muzzle ? fields(scene.weaponPose.muzzle, ["x", "y"]) : null },
        bullets: scene.bullets.map(item => fields(item, ["x", "y", "life", "vx", "vy"])),
        targets: scene.targets.map(item => fields(item, [...transform, "hp"])),
        hits: scene.hits, hp: scene.hp,
        eventSequence: scene.actionEventId || 0,
        fx: scene.fx.map(item => fields(item, [...transform, "life", "alpha"])),
      };
    },
  };
  root.SilverWolfReplay = rules;
  if (typeof module !== "undefined" && module.exports) module.exports = rules;
})(globalThis);

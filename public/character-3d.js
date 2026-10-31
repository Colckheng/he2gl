/* Fixed-camera character clips; no fetch dependency, so local file previews work. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SilverWolf3DClips = api;
})(globalThis, function () {
  function clip(manifest, action, direction) { return manifest?.clips?.[action]?.[direction] || null; }
  const directions = ['right','down_right','down','down_left','left','up_left','up','up_right'];
  function movementDirection(displacement, input, previous = 'down') {
    const vector = Math.hypot(displacement.x, displacement.y) > 1e-5 ? displacement : input;
    if (Math.hypot(vector.x, vector.y) <= 1e-5) return previous;
    const sector = Math.round(Math.atan2(vector.y, vector.x) / (Math.PI / 4));
    return directions[(sector + 8) % 8];
  }
  function relativeClip(manifest, action, body, movement) {
    return manifest?.clips?.[action]?.[body]?.[movement] || null;
  }
  function relativeWarmClips(manifest, body, movement) {
    const actions = ['run_armed_primary','shoot_run_primary'];
    const current = actions.map(action => relativeClip(manifest, action, body, movement));
    current.push(manifest?.stops?.[body]?.[movement]);
    const index = directions.indexOf(body);
    for (const offset of [-1, 1]) for (const action of actions)
      current.push(relativeClip(manifest, action, directions[(index + offset + 8) % 8], movement));
    return current.filter(Boolean);
  }
  function relativeFallback(manifest, action, body, movement, has) {
    const family = manifest?.clips?.[action]?.[body] || {};
    const other = manifest?.clips?.[action === 'run_armed_primary' ? 'shoot_run_primary' : 'run_armed_primary']?.[body] || {};
    const index = directions.indexOf(movement);
    const gap = candidate => {
      const difference = Math.abs(directions.indexOf(candidate.movementDirection) - index);
      return Math.min(difference, 8 - difference);
    };
    return [...Object.values(family), ...Object.values(other)].filter(has).sort((a,b) => gap(a) - gap(b))[0] || null;
  }
  function locomotionActions(stance) {
    const suffix = {unarmed:'unarmed',primary:'armed_primary',secondary:'armed_secondary',melee:'armed_melee'}[stance];
    return suffix ? [`idle_${suffix}`, `run_${suffix}`] : [];
  }
  function stride(clip, speed) { return clip?.locomotion?.stridePixels || speed * clip.cycleMs / 1000; }
  function advancePhase(phase, distance, clip, speed) {
    return ((phase + Math.max(0, distance) / stride(clip, speed)) % 1 + 1) % 1;
  }
  function stopVariant(clip, phase) {
    const phases = clip.startingPhases;
    return phases.reduce((best, value, i) => {
      const delta = p => Math.min(Math.abs(p - phase), 1 - Math.abs(p - phase));
      return delta(value) < delta(phases[best]) ? i : best;
    }, 0);
  }
  function stopFrame(clip, variant, elapsed) {
    return variant * clip.framesPerVariant + Math.min(clip.framesPerVariant - 1,
      Math.floor(Math.max(0,elapsed) / clip.cycleMs * (clip.framesPerVariant - 1) + 1e-8));
  }
  function frame(clip, elapsed) {
    const phase = clip.loop ? ((elapsed % clip.cycleMs) + clip.cycleMs) % clip.cycleMs
      : Math.max(0, Math.min(elapsed, clip.cycleMs));
    const segments = clip.loop ? clip.count : clip.count - 1;
    const index = Math.floor(phase / clip.cycleMs * segments + 1e-8);
    return clip.loop ? index % clip.count : Math.max(0, Math.min(clip.count - 1, index));
  }
  function point(clip, position, point) {
    if (!point) return null;
    const scale = clip.displayScale * clip.frameSize / clip.logicalSize;
    return { x: position.x + (point.x - clip.origin.x * clip.logicalSize) * scale,
      y: position.y + (point.y - clip.origin.y * clip.logicalSize) * scale };
  }
  function registration(config, clip, footOffset = null) {
    const scale = clip.displayScale, legacyScale = config.playerScale;
    const world = {
      width: config.bodyCollider.width * legacyScale,
      height: config.bodyCollider.height * legacyScale,
      x: (config.bodyCollider.offset.x - config.origin.x * config.canvasSize) * legacyScale,
      y: (config.bodyCollider.offset.y - config.origin.y * config.canvasSize) * legacyScale,
    };
    if (footOffset !== null) world.y = footOffset - world.height / 2;
    return { width: world.width / scale, height: world.height / scale,
      x: clip.origin.x * clip.frameSize + world.x / scale,
      y: clip.origin.y * clip.frameSize + world.y / scale };
  }
  class Cache {
    constructor(textures, manifest, options = {}) {
      this.textures = textures; this.manifest = manifest;
      this.limit = options.limit || 32; this.concurrent = options.concurrent || 2;
      this.protectedKeys = options.protectedKeys || (() => []);
      this.relativeManifest = options.relativeManifest || null;
      this.relativePinned = [];
      this.imageFactory = options.imageFactory || (() => new Image());
      this.basePinned = Object.values(manifest.clips.idle_unarmed).map(c => c.texture);
      this.pinned = new Set(this.basePinned);
      this.loaded = new Map(); this.pending = new Map(); this.failed = new Map();
      this.queue = []; this.running = 0; this.tick = 0;
    }
    has(clip) { return Boolean(clip && this.textures.exists(clip.texture)); }
    touch(clip) { if (this.has(clip)) this.loaded.set(clip.texture, ++this.tick); }
    request(clip, priority = false) {
      if (!clip) return Promise.reject(new Error('Missing 3D clip metadata'));
      if (this.has(clip)) { this.touch(clip); return Promise.resolve(clip); }
      if (this.pending.has(clip.texture)) {
        if (priority) {
          const index = this.queue.findIndex(task => task.clip.texture === clip.texture);
          if (index > 0) this.queue.unshift(this.queue.splice(index, 1)[0]);
        }
        return this.pending.get(clip.texture);
      }
      const failure = this.failed.get(clip.texture);
      if (failure && Date.now() - failure.at < 10000) return Promise.reject(failure.error);
      const promise = new Promise((resolve, reject) => this.queue[priority ? 'unshift' : 'push']({clip, resolve, reject}));
      this.pending.set(clip.texture, promise); this.pump(); return promise;
    }
    pump() {
      while (this.running < this.concurrent && this.queue.length) {
        const task = this.queue.shift(), image = this.imageFactory(); this.running++;
        const done = (error) => {
          this.running--; this.pending.delete(task.clip.texture);
          image.onload = image.onerror = null;
          if (error) { this.failed.set(task.clip.texture, {at: Date.now(), error}); task.reject(error); }
          else { this.failed.delete(task.clip.texture); this.touch(task.clip); task.resolve(task.clip); }
          this.trim(); this.pump();
        };
        image.onload = () => {
          try {
            const c = task.clip;
            const columns = c.columns || 4;
            const packed = c.packedFrame;
            const width = packed?.width || c.frameSize, height = packed?.height || c.frameSize;
            if (image.width !== width * columns || image.height !== height * Math.ceil(c.count / columns))
              throw new Error(`Wrong 3D sheet dimensions: ${c.path}`);
            if (!this.textures.exists(c.texture)) {
              if (packed) this.textures.addAtlasJSONArray(c.texture, image, {frames:
                Array.from({length:c.count}, (_,index) => ({filename:String(index), rotated:false, trimmed:true,
                  frame:{x:index % columns * width, y:Math.floor(index / columns) * height, w:width, h:height},
                  spriteSourceSize:{x:packed.x,y:packed.y,w:width,h:height},
                  sourceSize:{w:c.frameSize,h:c.frameSize}}))});
              else this.textures.addSpriteSheet(c.texture, image,
                {frameWidth:c.frameSize,frameHeight:c.frameSize,endFrame:c.count-1});
            }
            done();
          } catch (error) { done(error); }
        };
        image.onerror = () => done(new Error(`Could not load 3D action: ${task.clip.path}`));
        image.src = task.clip.path;
      }
    }
    trim() {
      const protectedKeys = new Set([...this.pinned, ...this.relativePinned, ...this.protectedKeys()]);
      for (const [key] of [...this.loaded].sort((a, b) => a[1] - b[1])) {
        if (this.loaded.size <= this.limit) break;
        if (protectedKeys.has(key)) continue;
        this.textures.remove(key); this.loaded.delete(key);
      }
    }
    warmLocomotion(stance, relative = stance === 'primary' && Boolean(this.relativeManifest)) {
      const clips = locomotionActions(stance).flatMap(a => Object.values(this.manifest.clips[a] || {}));
      const warm = relative ? Object.values(this.manifest.clips.idle_armed_primary || {}) : clips;
      this.locomotionKey = `${stance}/${relative ? 'relative' : 'legacy'}`;
      this.relativeWarmKey = null;
      this.pinned = new Set([...this.basePinned, ...warm.map(c => c.texture)]);
      if (!relative) this.relativePinned = [];
      // Releasing diagonal keys can leave an adjacent cardinal direction for one frame.
      // Warm every settle direction during the stance change; keep them evictable.
      const stops = relative ? [] : Object.values(this.manifest.locomotionStops?.[stance] || {});
      return Promise.all([...warm, ...stops].map(c => this.request(c)));
    }
    warmRelative(body, movement) {
      this.relativeWarmKey = `${body}/${movement}`;
      const clips = relativeWarmClips(this.relativeManifest, body, movement);
      this.relativePinned = clips.slice(0, 3).map(c => c.texture);
      // Fast pointer turns can supersede queued speculative directions before decoding begins.
      // Finish in-flight images, but do not let obsolete preload work delay the requested pose.
      const wanted = new Set([...clips.map(c => c.texture), ...this.protectedKeys()]);
      this.queue = this.queue.filter(task => {
        if (!task.clip.movementDirection || wanted.has(task.clip.texture)) return true;
        this.pending.delete(task.clip.texture); task.resolve(null); return false;
      });
      return Promise.all(clips.map(c => this.request(c)));
    }
    initial() { return Promise.all([
      ...Object.values(this.manifest.clips.idle_unarmed).map(c => this.request(c)),
      this.warmLocomotion('primary'),
      ...(this.relativeManifest ? [this.warmRelative('down', 'down')] : []),
    ]); }
    status() { return {loaded: this.loaded.size, pending: this.pending.size, limit: this.limit,
      failed: [...this.failed.keys()]}; }
  }
  return {clip, frame, point, registration, locomotionActions, stride, advancePhase, stopVariant, stopFrame,
    movementDirection, relativeClip, relativeWarmClips, relativeFallback, Cache};
});

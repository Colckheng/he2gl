/* Pure, monotonic action instances. Effects are applied by the scene, never here. */
(function (root) {
  const EPSILON = 1e-7;
  const timeline = {
    create(actions, id, startedAt, instanceId, { loop = false } = {}) {
      if (!Object.hasOwn(actions, id) || !Number.isFinite(startedAt)) throw new Error('Invalid action instance');
      return { id, instanceId, startedAt, duration: actions[id].cycle, elapsed: 0,
        status: 'active', loop, fired: [], hitTargets: [] };
    },
    advance(actions, instance, time) {
      if (!instance || instance.status !== 'active' || !Number.isFinite(time)) return [];
      const elapsed = Math.min(instance.loop ? Infinity : instance.duration, Math.max(0, time - instance.startedAt));
      if (elapsed <= instance.elapsed) return [];
      const def = actions[instance.id];
      const schedule = (def.events || []).map((event, index) => ({ ...event, key: `event:${index}` }));
      const window = def.meleeWindow;
      const crossedWholeWindow = window && (instance.elapsed < window.startMs ||
        (window.startMs === 0 && !instance.fired.includes('open'))) && elapsed >= window.endMs;
      if (window) schedule.push({ type: 'melee_open', atMs: window.startMs, key: 'open' },
        { type: 'melee_close', atMs: window.endMs, key: 'close' });
      const events = [];
      for (const event of schedule) {
        if (event.atMs <= elapsed + EPSILON && !instance.fired.includes(event.key)) {
          instance.fired.push(event.key);
          events.push({ type: event.type, phaseMs: event.atMs });
        }
      }
      // An interval that crosses the whole window still samples it once. A stationary clock does not.
      if (window && ((elapsed >= window.startMs && elapsed < window.endMs) || crossedWholeWindow)) {
        const phaseMs = elapsed < window.endMs ? elapsed : (Math.max(instance.elapsed, window.startMs) + window.endMs) / 2;
        events.push({ type: 'melee_sample', phaseMs });
      }
      instance.elapsed = elapsed;
      if (!instance.loop && elapsed + EPSILON >= instance.duration) {
        instance.status = 'completed';
        events.push({ type: 'complete', phaseMs: instance.duration });
      }
      const rank = { melee_open: 0, melee_sample: 1, melee_close: 2, complete: 3 };
      return events.sort((a, b) => a.phaseMs - b.phaseMs || (rank[a.type] ?? 0) - (rank[b.type] ?? 0))
        .map(event => ({ ...event, at: instance.startedAt + event.phaseMs }));
    },
    cancel(instance, time, reason) {
      if (!instance || instance.status !== 'active') return null;
      instance.status = 'cancelled';
      return { type: 'cancel', at: time, phaseMs: Math.max(0, time - instance.startedAt), reason };
    },
    claimHit(instance, targetId) {
      if (instance.hitTargets.includes(targetId)) return false;
      instance.hitTargets.push(targetId);
      return true;
    },
  };
  root.SilverWolfTimeline = timeline;
  if (typeof module !== 'undefined' && module.exports) module.exports = timeline;
})(globalThis);

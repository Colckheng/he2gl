/* Pure transition rules shared by the scene and regression tests. */
(function (root) {
  const rules = {
    canStart(actions, current, nextId, time, dead) {
      const next = actions[nextId];
      if (!Object.hasOwn(actions, nextId) || (dead && nextId !== 'revive') || (!dead && nextId === 'revive')) return false;
      if (!current || time >= current.startedAt + current.duration) return true;
      if (current.id === nextId) return false;
      return next.priority > actions[current.id].priority;
    },
    imagePoint(point, origin, scaleX, scaleY, rotation, x, y) {
      const dx = (point.x - origin.x) * scaleX;
      const dy = (point.y - origin.y) * scaleY;
      return { x:x+dx*Math.cos(rotation)-dy*Math.sin(rotation), y:y+dx*Math.sin(rotation)+dy*Math.cos(rotation) };
    },
    progress(elapsed, cycle, loop) {
      return loop ? ((elapsed % cycle) + cycle) % cycle / cycle : Math.max(0, Math.min(1, elapsed / cycle));
    },
  };
  root.SilverWolfRules = rules;
  if (typeof module !== 'undefined' && module.exports) module.exports = rules;
})(globalThis);

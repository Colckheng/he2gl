/* Shared, world-space aiming rules. Rendering and projectile creation stay in the scene. */
(function (root) {
  const names = ['right', 'down_right', 'down', 'down_left', 'left', 'up_left', 'up', 'up_right'];
  const radians = Math.PI / 180;
  const settings = Object.freeze({ bodyHysteresisDegrees: 5, nearEnter: 16, nearExit: 24 });
  function vector(direction) {
    const angle = Math.max(0, names.indexOf(direction)) * Math.PI / 4;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  }
  function nearest(x, y) {
    return names[(Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8];
  }
  function stableDirection(x, y, previous) {
    if (!x && !y) return previous;
    const center = vector(previous), difference = Math.atan2(center.x * y - center.y * x, center.x * x + center.y * y);
    return Math.abs(difference) <= (22.5 + settings.bodyHysteresisDegrees) * radians
      ? previous : nearest(x, y);
  }
  function initial(direction = 'down') {
    return { direction, vector: vector(direction), target: null, near: false };
  }
  function resolve(previous, { origin, pointer, pointerValid, hasPointerAim, move, armed }) {
    const next = { ...previous, vector: { ...previous.vector }, target: null };
    // Resolve movement first so a first keyboard shot can use this frame's direction.
    if ((!hasPointerAim || !armed) && (move.x || move.y)) {
      next.direction = nearest(move.x, move.y);
      next.vector = { ...move };
    }
    if (!armed || !pointerValid || !pointer) return next;
    const dx = pointer.x - origin.x, dy = pointer.y - origin.y, length = Math.hypot(dx, dy);
    if (!Number.isFinite(length)) return next;
    next.near = length < (previous.near ? settings.nearExit : settings.nearEnter);
    if (next.near) return next;
    next.vector = { x: dx / length, y: dy / length };
    next.direction = stableDirection(dx, dy, next.direction);
    next.target = { x: pointer.x, y: pointer.y };
    return next;
  }
  function resolveShot({ muzzle, vector: forward, target, near } = {}) {
    const validPoint = value => value && Number.isFinite(value.x) && Number.isFinite(value.y);
    // Scale first so even very large or tiny finite forward vectors normalize safely.
    const scale = validPoint(forward) ? Math.max(Math.abs(forward.x), Math.abs(forward.y)) : 0;
    const scaled = scale ? { x: forward.x / scale, y: forward.y / scale } : { x: 1, y: 0 };
    const forwardLength = Math.hypot(scaled.x, scaled.y);
    const shot = {
      vector: { x: scaled.x / forwardLength, y: scaled.y / forwardLength },
      target: null,
      reason: near ? 'near' : 'no-target'
    };
    if (near || !validPoint(muzzle) || !validPoint(target)) return shot;
    const dx = target.x - muzzle.x, dy = target.y - muzzle.y, length = Math.hypot(dx, dy);
    if (!Number.isFinite(length)) return shot;
    if (length <= 1e-6) return { ...shot, reason: 'at-muzzle' };
    const towardTarget = { x: dx / length, y: dy / length };
    if (towardTarget.x * shot.vector.x + towardTarget.y * shot.vector.y <= 0) {
      return { ...shot, reason: 'behind-muzzle' };
    }
    return { vector: towardTarget, target: { x: target.x, y: target.y }, reason: 'target' };
  }
  root.SilverWolfAimInput = { settings, initial, resolve, resolveShot, stableDirection };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.SilverWolfAimInput;
})(globalThis);

/* Pure transition rules shared by the scene and regression tests. */
(function (root) {
  const rules = {
    combat: Object.freeze({dashCooldownMs:1400, projectileLifeMs:950}),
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
    segmentRect(a, b, r, padding = 0) {
      let lo = 0, hi = 1;
      for (const [key, size] of [['x','w'], ['y','h']]) {
        const delta = b[key] - a[key], min = r[key] - padding, max = r[key] + r[size] + padding;
        if (Math.abs(delta) < 1e-9) { if (a[key] < min || a[key] > max) return null; }
        else {
          const t1 = (min-a[key])/delta, t2 = (max-a[key])/delta;
          lo = Math.max(lo, Math.min(t1,t2)); hi = Math.min(hi, Math.max(t1,t2));
          if (lo > hi) return null;
        }
      }
      return lo;
    },
    segmentCircle(a, b, center, radius) {
      const dx=b.x-a.x, dy=b.y-a.y, ox=a.x-center.x, oy=a.y-center.y;
      const c=ox*ox+oy*oy-radius*radius;
      if(c<=0) return 0;
      const aa=dx*dx+dy*dy;
      if(aa<1e-9) return null;
      const bb=2*(ox*dx+oy*dy), d=bb*bb-4*aa*c;
      if(d<0) return null;
      const t=(-bb-Math.sqrt(d))/(2*aa);
      return t>=0 && t<=1 ? t : null;
    },
  };
  root.SilverWolfRules = rules;
  if (typeof module !== 'undefined' && module.exports) module.exports = rules;
})(globalThis);

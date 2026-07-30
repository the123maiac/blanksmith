// Small maths helpers. No allocations in hot paths where it can be helped.

export const TAU = Math.PI * 2;

export const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (v - a) / (b - a || 1);
export const sign = Math.sign;

/** Frame-rate independent exponential approach. */
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));

export const dist2 = (ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; };
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

/** Shortest signed angular difference b-a, in (-PI, PI]. */
export function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export const angLerp = (a, b, t) => a + angDiff(a, b) * t;

export const smoothstep = t => (t = clamp(t, 0, 1)) * t * (3 - 2 * t);
export const easeOut = t => 1 - (1 - t) * (1 - t);
export const easeIn = t => t * t;
export const easeOutBack = t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

/** Rectangle overlap (x,y is top-left). */
export const rectsOverlap = (ax, ay, aw, ah, bx, by, bw, bh) =>
  ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

/** Distance from point to a line segment. */
export function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1) : 0;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** Is `target` inside a cone at `origin` facing `ang` with half-angle `half`? */
export function inCone(ox, oy, ang, half, range, tx, ty) {
  const d = dist(ox, oy, tx, ty);
  if (d > range) return false;
  if (d < 6) return true;
  return Math.abs(angDiff(ang, Math.atan2(ty - oy, tx - ox))) <= half;
}

export function normalize(x, y) {
  const m = Math.hypot(x, y);
  return m < 1e-6 ? { x: 0, y: 0 } : { x: x / m, y: y / m };
}

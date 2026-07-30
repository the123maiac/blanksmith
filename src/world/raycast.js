// RAYCASTING
//
// In first person the crosshair is the whole interface: what you are looking at
// decides what you can Draw, what you can Set into, and where a Slam lands.
// This module answers one question — "what is under the crosshair?" — against
// the three kinds of thing in the world:
//
//   creatures   vertical cylinders
//   props       short vertical cylinders
//   terrain     wall columns and the ground plane
//
// The simulation is still 2D. This is a Doom-lineage design on purpose: the
// world is a floor plan, the presentation has height, and nothing needs a
// physics engine to stay honest.

import { G } from '../game/state.js';
import { TS, T, RW, RH, tileIdx, inBounds } from './gen.js';

export const WALL_TOP = 2.2;          // world units — must match scene3d
export const ENTITY_TOP = 1.5;

/**
 * Cast from a world-unit origin along a normalised direction.
 * Returns the nearest hit, or null.
 *   { kind: 'enemy'|'prop'|'tile', target, dist, point:[x,y,z], tx, ty, face }
 */
export function cast(room, ox, oy, oz, dx, dy, dz, maxDist, opts = {}) {
  let best = null;

  if (!opts.skipEntities) {
    for (const e of G.enemies) {
      if (e.dead) continue;
      if (opts.enemyFilter && !opts.enemyFilter(e)) continue;
      const d = rayCylinder(ox, oy, oz, dx, dy, dz,
        e.x / TS, e.y / TS, (e.r / TS) * 1.25, 0, (e.isBoss ? 4.5 : ENTITY_TOP) * (e.elite ? 1.25 : 1));
      if (d != null && d <= maxDist && (!best || d < best.dist)) {
        best = { kind: 'enemy', target: e, dist: d };
      }
    }
    for (const p of room.props) {
      if (p.eaten) continue;
      if (opts.propFilter && !opts.propFilter(p)) continue;
      const d = rayCylinder(ox, oy, oz, dx, dy, dz, p.x / TS, p.y / TS, 0.5, 0, 1.0);
      if (d != null && d <= maxDist && (!best || d < best.dist)) {
        best = { kind: 'prop', target: p, dist: d };
      }
    }
  }

  const terrain = castTerrain(room, ox, oy, oz, dx, dy, dz, best ? Math.min(best.dist, maxDist) : maxDist);
  if (terrain && (!best || terrain.dist < best.dist)) best = terrain;

  if (best) best.point = [ox + dx * best.dist, oy + dy * best.dist, oz + dz * best.dist];
  return best;
}

/**
 * March against wall columns and the ground plane. Stepping beats an exact DDA
 * here because the geometry is only ever "a column, or the floor", and a 0.12
 * unit step is under three pixels of error at the scale the game is drawn.
 */
export function castTerrain(room, ox, oy, oz, dx, dy, dz, maxDist) {
  const STEP = 0.12;
  let prevX = ox, prevY = oy, prevZ = oz;
  for (let d = STEP; d <= maxDist; d += STEP) {
    const x = ox + dx * d, y = oy + dy * d, z = oz + dz * d;
    const tx = Math.floor(x), ty = Math.floor(z);

    if (!inBounds(tx, ty)) return null;
    const t = room.tiles[tileIdx(tx, ty)];

    // a wall column blocks anything below its top
    if (t === T.WALL && y < WALL_TOP) {
      // which side did we come through? used to place the beam's contact point
      const face = Math.abs(Math.floor(prevX) - tx) > 0 ? 'x' : 'z';
      return { kind: 'tile', target: { tx, ty }, dist: d, tx, ty, face, tile: t };
    }
    // the ground plane, including looking down at your own feet
    if (y <= 0.02) {
      return { kind: 'tile', target: { tx, ty }, dist: d, tx, ty, face: 'y', tile: t };
    }
    prevX = x; prevY = y; prevZ = z;
  }
  return null;
}

/** Ray vs a vertical cylinder. Returns the entry distance, or null. */
function rayCylinder(ox, oy, oz, dx, dy, dz, cx, cz, r, y0, y1) {
  const mx = ox - cx, mz = oz - cz;
  const a = dx * dx + dz * dz;
  if (a < 1e-8) {
    // looking straight up or down: only a hit if we are inside the footprint
    if (mx * mx + mz * mz > r * r) return null;
    const t = dy > 0 ? (y1 - oy) / dy : (y0 - oy) / dy;
    return t > 0 ? t : null;
  }
  const b = 2 * (mx * dx + mz * dz);
  const c = mx * mx + mz * mz - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  let t = (-b - sq) / (2 * a);
  if (t < 0) t = (-b + sq) / (2 * a);
  if (t < 0) return null;
  const y = oy + dy * t;
  if (y < y0 || y > y1) {
    // we passed beside the cap — try the cap planes
    const cap = y > y1 ? y1 : y0;
    if (Math.abs(dy) < 1e-6) return null;
    const tc = (cap - oy) / dy;
    if (tc < 0) return null;
    const px = ox + dx * tc - cx, pz = oz + dz * tc - cz;
    if (px * px + pz * pz > r * r) return null;
    return tc;
  }
  return t;
}

/** Is there clear terrain between two floor-plan points? (2D, eye height.) */
export function clearLine(room, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) / TS;
  if (len < 0.001) return true;
  const hit = castTerrain(room, x0 / TS, 0.9, y0 / TS, dx / TS / len, 0, dy / TS / len, len);
  return !hit;
}

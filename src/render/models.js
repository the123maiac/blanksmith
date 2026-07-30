// PROCEDURAL MODELS
//
// Every mesh in the game is built here, out of code, at boot. Nothing is
// imported, downloaded or authored in a DCC tool — which is why the whole game
// is still one 300 KB file with a 3D renderer in it.
//
// Art direction in three dimensions: *inked diorama*. Flat-shaded low-poly
// volumes, top faces catching a warm key light, side faces dropping into the
// region's own shadow colour, and a black inverted-hull outline around anything
// that moves. Creatures are built from a handful of primitives and given real
// moving parts — a lid that lifts, wings that beat, legs that stride — because
// silhouette animation is what sells a shape at this size.

import { m4 } from '../gl/glmath.js';
import { TAU } from '../core/math.js';

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------
export class Builder {
  constructor() {
    this.v = [];
    this.stack = [];
    this.xf = m4.create();
  }
  push() { this.stack.push(new Float32Array(this.xf)); return this; }
  pop() { this.xf = this.stack.pop() || m4.create(); return this; }
  apply(m) { m4.multiply(this.xf, this.xf, m); return this; }
  translate(x, y, z) { return this.apply(m4.translate(TMP, x, y, z)); }
  scale(x, y = x, z = x) { return this.apply(m4.scaling(TMP, x, y, z)); }
  rotY(a) { return this.apply(m4.rotationY(TMP, a)); }
  rotX(a) { return this.apply(m4.rotationX(TMP, a)); }
  rotZ(a) { return this.apply(m4.rotationZ(TMP, a)); }

  _pt(o, x, y, z) {
    const m = this.xf;
    o[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
    o[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    o[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    return o;
  }

  /** One flat-shaded triangle. Winding decides the normal, so order matters. */
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, col) {
    const a = this._pt(P0, ax, ay, az).slice();
    const b = this._pt(P1, bx, by, bz).slice();
    const c = this._pt(P2, cx, cy, cz).slice();
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const [r, g, bl] = col;
    this.v.push(
      a[0], a[1], a[2], nx, ny, nz, r, g, bl,
      b[0], b[1], b[2], nx, ny, nz, r, g, bl,
      c[0], c[1], c[2], nx, ny, nz, r, g, bl,
    );
    return this;
  }
  quad(a, b, c, d, col) {
    this.tri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], col);
    this.tri(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2], col);
    return this;
  }

  /** Axis-aligned box centred on (x,y,z). `top`/`side` let faces differ. */
  box(x, y, z, sx, sy, sz, col, top = null, bottom = null) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const X0 = x - hx, X1 = x + hx, Y0 = y - hy, Y1 = y + hy, Z0 = z - hz, Z1 = z + hz;
    const t = top || shade(col, 1.14);
    const s1 = shade(col, 0.92), s2 = shade(col, 0.78);
    const b = bottom || shade(col, 0.55);
    this.quad([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], t);       // +Y
    this.quad([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1], b);       // -Y
    this.quad([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], s1);      // +Z
    this.quad([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], s2);      // -Z
    this.quad([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], s1);      // +X
    this.quad([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], s2);      // -X
    return this;
  }

  /** Cone / cylinder / frustum along +Y. r1 = base, r2 = top. */
  tube(x, y, z, r1, r2, h, seg, col, capTop = true, capBottom = true) {
    const t = shade(col, 1.12), s = shade(col, 0.85);
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const shd = shade(col, 0.8 + 0.34 * (0.5 + 0.5 * Math.cos(a0 - 0.9)));
      if (r2 > 0.0001) {
        this.quad(
          [x + c0 * r1, y, z + s0 * r1], [x + c1 * r1, y, z + s1 * r1],
          [x + c1 * r2, y + h, z + s1 * r2], [x + c0 * r2, y + h, z + s0 * r2], shd);
      } else {
        this.tri(x + c0 * r1, y, z + s0 * r1, x + c1 * r1, y, z + s1 * r1, x, y + h, z, shd);
      }
      if (capTop && r2 > 0.0001) this.tri(x, y + h, z, x + c0 * r2, y + h, z + s0 * r2, x + c1 * r2, y + h, z + s1 * r2, t);
      if (capBottom) this.tri(x, y, z, x + c1 * r1, y, z + s1 * r1, x + c0 * r1, y, z + s0 * r1, s);
    }
    return this;
  }

  /** Low-poly ellipsoid. `rings`×`seg` quads, flat shaded. */
  ball(x, y, z, rx, ry, rz, seg, rings, col) {
    for (let j = 0; j < rings; j++) {
      const p0 = j / rings * Math.PI, p1 = (j + 1) / rings * Math.PI;
      const y0 = Math.cos(p0), y1 = Math.cos(p1);
      const r0 = Math.sin(p0), r1 = Math.sin(p1);
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
        const shd = shade(col, 0.72 + 0.5 * Math.max(0, y0 * 0.6 + 0.5));
        const A = [x + Math.cos(a0) * r0 * rx, y + y0 * ry, z + Math.sin(a0) * r0 * rz];
        const B = [x + Math.cos(a1) * r0 * rx, y + y0 * ry, z + Math.sin(a1) * r0 * rz];
        const C = [x + Math.cos(a1) * r1 * rx, y + y1 * ry, z + Math.sin(a1) * r1 * rz];
        const D = [x + Math.cos(a0) * r1 * rx, y + y1 * ry, z + Math.sin(a0) * r1 * rz];
        if (j === 0) this.tri(A[0], A[1], A[2], C[0], C[1], C[2], D[0], D[1], D[2], shd);
        else if (j === rings - 1) this.tri(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], shd);
        else this.quad(A, B, C, D, shd);
      }
    }
    return this;
  }

  /** A flat horizontal disc at height y — floor decals, lily pads, shadows. */
  disc(x, y, z, r, seg, col) {
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
      this.tri(x, y, z,
        x + Math.cos(a1) * r, y, z + Math.sin(a1) * r,
        x + Math.cos(a0) * r, y, z + Math.sin(a0) * r, col);
    }
    return this;
  }

  /** A vertical plate facing ±Z, given as a 2D polygon in XY. Both sides. */
  plate(pts, thick, col) {
    const h = thick / 2;
    const front = shade(col, 1.06), back = shade(col, 0.7), side = shade(col, 0.85);
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[0], b = pts[i], c = pts[i + 1];
      this.tri(a[0], a[1], h, b[0], b[1], h, c[0], c[1], h, front);
      this.tri(c[0], c[1], -h, b[0], b[1], -h, a[0], a[1], -h, back);
    }
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      this.quad([a[0], a[1], -h], [b[0], b[1], -h], [b[0], b[1], h], [a[0], a[1], h], side);
    }
    return this;
  }

  build() { return new Float32Array(this.v); }
  get verts() { return this.v.length / 9; }
}

const TMP = m4.create();
const P0 = new Float32Array(3), P1 = new Float32Array(3), P2 = new Float32Array(3);

export const shade = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Shared palette in linear-ish 0..1, used for anything not tinted per-entity.
const INK = [0.06, 0.06, 0.08];
const CHALK = [0.93, 0.9, 0.84];
const BONE = [0.82, 0.78, 0.66];

// ---------------------------------------------------------------------------
// Model registry
// ---------------------------------------------------------------------------
const CACHE = new Map();

/** Build (once) and return the raw vertex array for a named mesh. */
export function meshData(key, fn) {
  let d = CACHE.get(key);
  if (!d) { const b = new Builder(); fn(b); d = b.build(); CACHE.set(key, d); }
  return d;
}
export const clearCache = () => CACHE.clear();

/**
 * A model is a list of parts. Each part names a mesh builder and an optional
 * `anim(e, t)` returning a local transform. Parts are what make these creatures
 * read as alive rather than as spinning ornaments.
 */
export const MODELS = {};
export const MESH_DEFS = {};

function meshDef(key, fn) { MESH_DEFS[key] = fn; }

function model(id, parts, opts = {}) {
  MODELS[id] = { id, parts, outline: opts.outline ?? 0.035, tint: opts.tint !== false, ...opts };
}

const bob = (amp, speed, phase = 0) => (e, t) =>
  ({ y: Math.abs(Math.sin(t * speed + (e.seed || 0) + phase)) * amp });
const still = () => EMPTY;
const EMPTY = {};

// ---------------------------------------------------------------------------
// Creatures
// ---------------------------------------------------------------------------

// Stilt — a wader on two long legs, body slung between them, spear of a beak.
model('stilt', [
  { mesh: 'stilt.leg', anim: (e, t) => ({ x: -0.22, ry: 0, rz: Math.sin(t * 6 + (e.seed || 0)) * 0.3 }) },
  { mesh: 'stilt.leg', anim: (e, t) => ({ x: 0.22, ry: 0, rz: Math.sin(t * 6 + (e.seed || 0) + Math.PI) * 0.3 }) },
  { mesh: 'stilt.body', anim: (e, t) => ({ y: 0.72 + Math.sin(t * 6 + (e.seed || 0)) * 0.04, rx: e.wind > 0 ? -0.5 : -0.15 }) },
]);
meshDef('stilt.leg', b => { b.box(0, 0.34, 0, 0.07, 0.68, 0.07, BONE); b.box(0, 0.02, 0.05, 0.16, 0.05, 0.2, shade(BONE, 0.8)); });
meshDef('stilt.body', b => {
  b.ball(0, 0, 0, 0.34, 0.44, 0.3, 8, 5, BONE);
  b.push(); b.translate(0, 0.3, 0.1); b.rotX(0.5);
  b.tube(0, 0, 0, 0.14, 0.02, 0.62, 6, shade(BONE, 1.1));
  b.pop();
  b.ball(-0.13, 0.26, 0.24, 0.05, 0.05, 0.05, 5, 3, INK);
  b.ball(0.13, 0.26, 0.24, 0.05, 0.05, 0.05, 5, 3, INK);
});

// Kettleback — a boiling pot with a lid that lifts when it is about to spit.
model('kettleback', [
  { mesh: 'kettle.body', anim: () => EMPTY },
  { mesh: 'kettle.lid', anim: (e, t) => ({ y: 0.5 + Math.max(0, Math.sin(t * 3 + (e.seed || 0))) * 0.14 }) },
  { mesh: 'kettle.spout', anim: () => ({ y: 0.28 }) },
], { outline: 0.04 });
meshDef('kettle.body', b => {
  b.tube(0, 0, 0, 0.52, 0.46, 0.5, 10, [0.28, 0.16, 0.12], false, true);
  b.disc(0, 0.5, 0, 0.46, 10, [0.9, 0.3, 0.08]);
});
meshDef('kettle.lid', b => { b.tube(0, 0, 0, 0.5, 0.3, 0.16, 10, [0.34, 0.2, 0.14]); b.ball(0, 0.2, 0, 0.09, 0.09, 0.09, 5, 3, [0.4, 0.24, 0.16]); });
meshDef('kettle.spout', b => { b.push(); b.translate(0.4, 0, 0); b.rotZ(-0.9); b.tube(0, 0, 0, 0.11, 0.07, 0.4, 6, [0.3, 0.18, 0.13]); b.pop(); });

// Chalk Choir — a floating head that opens when it sings.
model('choir', [
  { mesh: 'choir.head', anim: (e, t) => ({ y: 0.52 + Math.sin(t * 2 + (e.seed || 0)) * 0.07, ry: t * 0.6 }) },
  { mesh: 'choir.jaw', anim: (e, t) => ({ y: 0.34 + Math.sin(t * 2 + (e.seed || 0)) * 0.07, rx: -0.25 - Math.abs(Math.sin(t * 4 + (e.seed || 0))) * 0.45 }) },
]);
meshDef('choir.head', b => {
  b.ball(0, 0, 0, 0.36, 0.4, 0.36, 7, 4, [0.72, 0.79, 0.79]);
  b.ball(0, 0.12, 0.3, 0.07, 0.07, 0.05, 5, 3, INK);
});
meshDef('choir.jaw', b => b.plate([[-0.2, 0], [0.2, 0], [0.14, -0.3], [-0.14, -0.3]], 0.3, [0.5, 0.58, 0.58]));

// Warpling — a shuttle. Nose down, tail up, always leaning into its run.
model('warpling', [
  { mesh: 'warpling.body', anim: (e, t) => ({ y: 0.4, ry: Math.atan2(e.vx || 0, (e.vy || 0)), rx: -0.25 }) },
], { outline: 0.03 });
meshDef('warpling.body', b => {
  b.push(); b.rotX(Math.PI / 2);
  b.tube(0, -0.42, 0, 0.02, 0.22, 0.42, 6, [0.94, 0.63, 0.24]);
  b.tube(0, 0, 0, 0.22, 0.02, 0.46, 6, [0.86, 0.5, 0.18]);
  b.pop();
  b.box(0, 0, 0, 0.5, 0.06, 0.1, [1, 0.8, 0.4]);
});

// Cinderclerk — a stooped figure holding a ledger open in front of it.
model('cinderclerk', [
  { mesh: 'clerk.body', anim: (e, t) => ({ y: 0.44, ry: Math.atan2(e.vx || 0, (e.vy || 0)) * 0.4 }) },
  { mesh: 'clerk.head', anim: (e, t) => ({ y: 0.92 + Math.sin(t * 2 + (e.seed || 0)) * 0.02 }) },
  { mesh: 'clerk.book', anim: (e, t) => ({ y: 0.62, z: 0.34, rx: -0.5 + Math.sin(t * 3) * 0.12 }) },
]);
meshDef('clerk.body', b => {
  b.tube(0, 0, 0, 0.34, 0.2, 0.5, 7, [0.2, 0.17, 0.12]);
  b.box(0, 0.34, 0.16, 0.44, 0.16, 0.16, [0.24, 0.2, 0.14]);
});
meshDef('clerk.head', b => { b.ball(0, 0, 0, 0.17, 0.19, 0.17, 6, 4, [0.35, 0.3, 0.2]); b.ball(0, 0.02, 0.15, 0.09, 0.05, 0.04, 5, 2, [0.91, 0.7, 0.16]); });
meshDef('clerk.book', b => {
  b.box(-0.16, 0, 0, 0.3, 0.03, 0.34, [0.9, 0.86, 0.76]);
  b.box(0.16, 0, 0, 0.3, 0.03, 0.34, [0.86, 0.82, 0.72]);
  b.box(0, 0.01, 0, 0.04, 0.05, 0.34, [0.6, 0.42, 0.12]);
});

// Gnawl — all mouth. Upper and lower jaws chew independently.
model('gnawl', [
  { mesh: 'gnawl.body', anim: (e, t) => ({ y: 0.42, ry: Math.atan2(e.vx || 0, (e.vy || 0)) }) },
  { mesh: 'gnawl.jawT', anim: (e, t) => ({ y: 0.52, z: 0.2, ry: Math.atan2(e.vx || 0, (e.vy || 0)), rx: -0.35 - Math.abs(Math.sin(t * 7 + (e.seed || 0))) * 0.5 }) },
  { mesh: 'gnawl.jawB', anim: (e, t) => ({ y: 0.3, z: 0.2, ry: Math.atan2(e.vx || 0, (e.vy || 0)), rx: 0.3 + Math.abs(Math.sin(t * 7 + (e.seed || 0))) * 0.5 }) },
], { outline: 0.042 });
meshDef('gnawl.body', b => {
  b.ball(0, 0, 0, 0.5, 0.4, 0.44, 8, 5, [0.22, 0.2, 0.12]);
  for (const s of [-1, 1]) { b.push(); b.translate(s * 0.3, -0.3, -0.1); b.rotZ(s * 0.4); b.tube(0, 0, 0, 0.07, 0.05, 0.34, 5, [0.3, 0.32, 0.14]); b.pop(); }
});
meshDef('gnawl.jawT', b => {
  b.plate([[-0.42, 0], [0.42, 0], [0.34, 0.2], [-0.34, 0.2]], 0.5, [0.35, 0.4, 0.16]);
  for (let i = -2; i <= 2; i++) b.tri(i * 0.15 - 0.06, 0, 0.22, i * 0.15 + 0.06, 0, 0.22, i * 0.15, -0.16, 0.22, CHALK);
});
meshDef('gnawl.jawB', b => {
  b.plate([[-0.38, 0], [0.38, 0], [0.3, -0.18], [-0.3, -0.18]], 0.46, [0.3, 0.34, 0.14]);
  for (let i = -2; i <= 2; i++) b.tri(i * 0.15 + 0.06, 0, 0.2, i * 0.15 - 0.06, 0, 0.2, i * 0.15, 0.16, 0.2, CHALK);
});

// Sporewright — a stalk with a crown of caps that turns as it plants.
model('sporewright', [
  { mesh: 'spore.stalk', anim: () => EMPTY },
  { mesh: 'spore.crown', anim: (e, t) => ({ y: 0.62, ry: t * 0.8 + (e.seed || 0), rx: Math.sin(t * 1.4) * 0.1 }) },
]);
meshDef('spore.stalk', b => b.tube(0, 0, 0, 0.13, 0.09, 0.64, 7, [0.62, 0.5, 0.28]));
meshDef('spore.crown', b => {
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU;
    b.push(); b.translate(Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24); b.rotZ(Math.cos(a) * 0.5); b.rotX(-Math.sin(a) * 0.5);
    b.ball(0, 0, 0, 0.19, 0.11, 0.19, 6, 3, [0.56, 0.64, 0.23]);
    b.pop();
  }
  b.ball(0, 0.06, 0, 0.1, 0.1, 0.1, 5, 3, [0.7, 0.6, 0.3]);
});

// Hushbeetle — a carapace split down the middle, with antennae.
model('hushbeetle', [
  { mesh: 'beetle.body', anim: (e, t) => ({ y: 0.26, ry: Math.atan2(e.vx || 0, (e.vy || 0)) }) },
  { mesh: 'beetle.shellL', anim: (e, t) => ({ y: 0.34, ry: Math.atan2(e.vx || 0, (e.vy || 0)), rz: e.woke ? -0.5 - Math.sin(t * 20) * 0.2 : -0.05 }) },
  { mesh: 'beetle.shellR', anim: (e, t) => ({ y: 0.34, ry: Math.atan2(e.vx || 0, (e.vy || 0)), rz: e.woke ? 0.5 + Math.sin(t * 20) * 0.2 : 0.05 }) },
], { outline: 0.03 });
meshDef('beetle.body', b => {
  b.ball(0, 0, 0, 0.4, 0.2, 0.5, 8, 4, [0.14, 0.11, 0.2]);
  for (const s of [-1, 1]) { b.push(); b.translate(s * 0.14, 0.12, 0.4); b.rotZ(s * 0.6); b.tube(0, 0, 0, 0.03, 0.01, 0.34, 4, [0.42, 0.32, 0.6]); b.pop(); }
});
meshDef('beetle.shellL', b => b.ball(-0.18, 0, 0, 0.2, 0.16, 0.44, 7, 4, [0.36, 0.27, 0.5]));
meshDef('beetle.shellR', b => b.ball(0.18, 0, 0, 0.2, 0.16, 0.44, 7, 4, [0.36, 0.27, 0.5]));

// Marginalia — a loose knot of pages that never settles.
model('marginalia', [
  { mesh: 'marg.core', anim: (e, t) => ({ y: 0.5, ry: t * 1.2 + (e.seed || 0) }) },
  { mesh: 'marg.pages', anim: (e, t) => ({ y: 0.5, ry: -t * 2.1 + (e.seed || 0), rx: Math.sin(t) * 0.4 }) },
], { outline: 0.028 });
meshDef('marg.core', b => b.ball(0, 0, 0, 0.22, 0.26, 0.22, 6, 4, [0.78, 0.74, 0.66]));
meshDef('marg.pages', b => {
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU;
    b.push(); b.translate(Math.cos(a) * 0.4, Math.sin(i) * 0.12, Math.sin(a) * 0.4); b.rotY(-a);
    b.plate([[-0.13, -0.18], [0.13, -0.18], [0.13, 0.18], [-0.13, 0.18]], 0.02, CHALK);
    b.pop();
  }
});

// Driftmoth — big beating wings, a heavy glowing abdomen.
model('driftmoth', [
  { mesh: 'moth.body', anim: (e, t) => ({ y: 0.66 + Math.sin(t * 2 + (e.seed || 0)) * 0.09, ry: Math.atan2(e.vx || 0, (e.vy || 0)) }) },
  { mesh: 'moth.wing', anim: (e, t) => ({ y: 0.7 + Math.sin(t * 2 + (e.seed || 0)) * 0.09, ry: Math.atan2(e.vx || 0, (e.vy || 0)), rz: 0.5 + Math.sin(t * 14 + (e.seed || 0)) * 0.6 }) },
  { mesh: 'moth.wing2', anim: (e, t) => ({ y: 0.7 + Math.sin(t * 2 + (e.seed || 0)) * 0.09, ry: Math.atan2(e.vx || 0, (e.vy || 0)), rz: -0.5 - Math.sin(t * 14 + (e.seed || 0)) * 0.6 }) },
], { outline: 0.026 });
meshDef('moth.body', b => {
  b.ball(0, 0, 0, 0.13, 0.13, 0.34, 6, 4, [0.5, 0.72, 0.8]);
  b.ball(0, -0.12, -0.22, 0.14, 0.17, 0.16, 6, 4, [0.29, 0.44, 0.83]);
});
meshDef('moth.wing', b => { b.push(); b.translate(-0.08, 0, 0); b.plate([[0, 0], [-0.62, 0.3], [-0.7, -0.12], [-0.2, -0.3]], 0.02, [0.62, 0.83, 0.91]); b.pop(); });
meshDef('moth.wing2', b => { b.push(); b.translate(0.08, 0, 0); b.plate([[0, 0], [0.62, 0.3], [0.7, -0.12], [0.2, -0.3]], 0.02, [0.62, 0.83, 0.91]); b.pop(); });

// Pane Hound — angular glass, faceted, low and long.
model('panehound', [
  { mesh: 'hound.body', anim: (e, t) => ({ y: 0.32 + Math.abs(Math.sin(t * 8 + (e.seed || 0))) * 0.06, ry: Math.atan2(e.vx || 0, (e.vy || 0)) }) },
  { mesh: 'hound.head', anim: (e, t) => ({ y: 0.42, z: 0.42, ry: Math.atan2(e.vx || 0, (e.vy || 0)), rx: e.pounce > 0 ? -0.4 : 0 }) },
], { outline: 0.03 });
meshDef('hound.body', b => {
  b.push(); b.rotY(0.3);
  b.ball(0, 0, 0, 0.32, 0.26, 0.5, 6, 3, [0.6, 0.78, 0.86]);
  b.pop();
  for (const s of [-1, 1]) for (const z of [-0.28, 0.26]) b.box(s * 0.22, -0.18, z, 0.09, 0.28, 0.09, [0.45, 0.6, 0.7]);
});
meshDef('hound.head', b => {
  b.push(); b.rotY(Math.PI / 4);
  b.ball(0, 0, 0, 0.2, 0.19, 0.2, 4, 3, [0.72, 0.88, 0.95]);
  b.pop();
  b.tri(-0.1, 0.05, 0.16, 0.1, 0.05, 0.16, 0, -0.12, 0.34, [0.85, 0.95, 1]);
});

// Vainling — a hole. Rendered as a black void ball with a torn rim.
model('vainling', [
  { mesh: 'vain.core', anim: (e, t) => ({ y: 0.48 + Math.sin(t * 1.4 + (e.seed || 0)) * 0.08, ry: t * 0.5 }) },
  { mesh: 'vain.rim', anim: (e, t) => ({ y: 0.48 + Math.sin(t * 1.4 + (e.seed || 0)) * 0.08, ry: -t * 0.9, rx: t * 0.3 }) },
], { outline: 0, unlit: true });
meshDef('vain.core', b => b.ball(0, 0, 0, 0.44, 0.46, 0.44, 9, 5, [0.02, 0.02, 0.03]));
meshDef('vain.rim', b => {
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU;
    b.push(); b.translate(Math.cos(a) * 0.5, Math.sin(i * 2.1) * 0.16, Math.sin(a) * 0.5); b.rotY(-a);
    b.plate([[-0.06, -0.1], [0.06, -0.14], [0.05, 0.12], [-0.05, 0.1]], 0.02, [0.75, 0.29, 0.69]);
    b.pop();
  }
});

// Hollowman — your silhouette, walking.
model('hollowman', [
  { mesh: 'hollow.body', anim: (e, t) => ({ y: 0.5 + Math.abs(Math.sin(t * 7 + (e.seed || 0))) * 0.05, ry: Math.atan2(e.vx || 0, (e.vy || 0)) }) },
], { outline: 0.04 });
meshDef('hollow.body', b => {
  b.ball(0, 0.1, 0, 0.26, 0.42, 0.2, 8, 5, [0.03, 0.03, 0.04]);
  b.ball(0, 0.44, 0, 0.16, 0.16, 0.14, 6, 4, [0.05, 0.05, 0.06]);
});

// Wader Leg — a planted limb, wide foot, tapering shin.
model('waderleg', [
  { mesh: 'wader.foot', anim: () => EMPTY },
  { mesh: 'wader.shin', anim: (e, t) => ({ y: 0.1, rz: Math.sin(t * 1.2 + (e.seed || 0)) * 0.05 }) },
], { outline: 0.04 });
meshDef('wader.foot', b => { b.tube(0, 0, 0, 0.66, 0.5, 0.12, 9, BONE); for (let i = 0; i < 3; i++) { const a = -0.6 + i * 0.6; b.push(); b.rotY(a); b.box(0, 0.04, 0.62, 0.14, 0.08, 0.5, shade(BONE, 0.9)); b.pop(); } });
meshDef('wader.shin', b => b.tube(0, 0, 0, 0.2, 0.13, 2.6, 7, shade(BONE, 1.05), false, false));

// ---------------------------------------------------------------------------
// Bosses
// ---------------------------------------------------------------------------
model('wader', [
  { mesh: 'boss.wader.body', anim: (e, t) => ({ y: (e.down > 0 ? 1.1 : 3.4) + Math.sin(t * 0.8) * 0.12, ry: t * 0.15 }) },
  { mesh: 'boss.wader.neck', anim: (e, t) => ({ y: (e.down > 0 ? 1.5 : 3.8), rx: -0.4 + Math.sin(t * 0.7) * 0.15, ry: Math.sin(t * 0.4) * 0.5 }) },
], { outline: 0.06 });
meshDef('boss.wader.body', b => { b.ball(0, 0, 0, 1.5, 1.0, 2.0, 10, 6, BONE); b.ball(0, 0.5, -1.2, 0.7, 0.5, 0.9, 8, 4, shade(BONE, 0.9)); });
meshDef('boss.wader.neck', b => {
  b.push(); b.rotX(0.6); b.tube(0, 0, 0, 0.28, 0.16, 2.2, 8, shade(BONE, 1.05), false, false); b.pop();
  b.push(); b.translate(0, 1.75, 1.2); b.rotX(1.1);
  b.ball(0, 0, 0, 0.26, 0.24, 0.4, 7, 4, shade(BONE, 1.1));
  b.tube(0, 0, 0, 0.16, 0.01, 1.5, 6, CHALK, false, false);
  b.pop();
});

model('warpweft', [
  { mesh: 'boss.shuttle', anim: (e, t) => ({ y: 0.9, ry: Math.atan2(e.vx || 0.001, (e.vy || 0)) + t * 3 }) },
], { outline: 0.05 });
meshDef('boss.shuttle', b => {
  b.push(); b.rotX(Math.PI / 2);
  b.tube(0, -0.9, 0, 0.03, 0.5, 0.9, 8, [0.92, 0.42, 0.16]);
  b.tube(0, 0, 0, 0.5, 0.03, 0.9, 8, [0.75, 0.3, 0.12]);
  b.pop();
  b.box(0, 0, 0, 1.4, 0.1, 0.16, [1, 0.7, 0.3]);
});

model('gnawmother', [
  { mesh: 'boss.gm.body', anim: (e, t) => ({ y: 1.0 + Math.sin(t * 1.1) * 0.1, ry: Math.atan2(e.vx || 0, (e.vy || 0)) }) },
  { mesh: 'boss.gm.jawT', anim: (e, t) => ({ y: 1.25, z: 0.6, ry: Math.atan2(e.vx || 0, (e.vy || 0)), rx: -0.3 - Math.abs(Math.sin(t * 2.4)) * 0.55 }) },
  { mesh: 'boss.gm.jawB', anim: (e, t) => ({ y: 0.72, z: 0.6, ry: Math.atan2(e.vx || 0, (e.vy || 0)), rx: 0.25 + Math.abs(Math.sin(t * 2.4)) * 0.55 }) },
], { outline: 0.07 });
meshDef('boss.gm.body', b => {
  b.ball(0, 0, 0, 1.5, 1.15, 1.35, 11, 6, [0.2, 0.19, 0.11]);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; b.push(); b.translate(Math.cos(a) * 1.2, 0.7, Math.sin(a) * 1.1); b.rotZ(Math.cos(a) * 0.6); b.tube(0, 0, 0, 0.1, 0.02, 0.5, 5, [0.56, 0.64, 0.23]); b.pop(); }
});
meshDef('boss.gm.jawT', b => {
  b.plate([[-1.25, 0], [1.25, 0], [1.0, 0.55], [-1.0, 0.55]], 1.4, [0.32, 0.36, 0.14]);
  for (let i = -4; i <= 4; i++) b.tri(i * 0.26 - 0.1, 0, 0.7, i * 0.26 + 0.1, 0, 0.7, i * 0.26, -0.42, 0.7, CHALK);
});
meshDef('boss.gm.jawB', b => {
  b.plate([[-1.15, 0], [1.15, 0], [0.9, -0.5], [-0.9, -0.5]], 1.3, [0.27, 0.3, 0.12]);
  for (let i = -4; i <= 4; i++) b.tri(i * 0.26 + 0.1, 0, 0.66, i * 0.26 - 0.1, 0, 0.66, i * 0.26, 0.4, 0.66, CHALK);
});

model('index', [
  { mesh: 'boss.index.spine', anim: (e, t) => ({ y: 1.1, ry: t * 0.4 }) },
  { mesh: 'boss.index.leafL', anim: (e, t) => ({ y: 1.1, ry: t * 0.4, rz: 0.7 + Math.sin(t * 1.6) * 0.3 }) },
  { mesh: 'boss.index.leafR', anim: (e, t) => ({ y: 1.1, ry: t * 0.4, rz: -0.7 - Math.sin(t * 1.6) * 0.3 }) },
], { outline: 0.05 });
meshDef('boss.index.spine', b => b.box(0, 0, 0, 0.24, 1.5, 0.9, [0.29, 0.2, 0.42]));
meshDef('boss.index.leafL', b => { b.push(); b.translate(-0.1, 0, 0); b.box(-0.7, 0, 0, 1.4, 1.4, 0.9, [0.86, 0.83, 0.75]); b.pop(); });
meshDef('boss.index.leafR', b => { b.push(); b.translate(0.1, 0, 0); b.box(0.7, 0, 0, 1.4, 1.4, 0.9, [0.86, 0.83, 0.75]); b.pop(); });

model('sirocco', [
  { mesh: 'boss.sir.core', anim: (e, t) => ({ y: 1.6, ry: t * 1.1 }) },
  { mesh: 'boss.sir.ring', anim: (e, t) => ({ y: 1.6, ry: -t * 1.7, rx: Math.sin(t * 0.8) * 0.6 }) },
  { mesh: 'boss.sir.ring2', anim: (e, t) => ({ y: 1.6, ry: t * 2.3, rz: Math.cos(t * 0.7) * 0.7 }) },
], { outline: 0.03, unlit: false });
meshDef('boss.sir.core', b => b.ball(0, 0, 0, 0.75, 0.75, 0.75, 9, 5, [0.35, 0.66, 0.78]));
meshDef('boss.sir.ring', b => ringMesh(b, 1.5, 0.11, 16, [0.56, 0.83, 0.91]));
meshDef('boss.sir.ring2', b => ringMesh(b, 2.1, 0.08, 20, [0.44, 0.74, 0.86]));

model('assay', [
  { mesh: 'boss.assay.post', anim: () => EMPTY },
  { mesh: 'boss.assay.beam', anim: (e, t) => ({ y: 3.0, rz: Math.sin(t * 0.7) * 0.18, ry: t * 0.25 }) },
  { mesh: 'boss.assay.eye', anim: (e, t) => ({ y: 1.5, ry: -t * 0.9 }) },
], { outline: 0.06 });
meshDef('boss.assay.post', b => { b.tube(0, 0, 0, 0.55, 0.3, 3.1, 8, [0.24, 0.2, 0.28]); b.tube(0, 0, 0, 1.1, 0.9, 0.2, 10, [0.2, 0.17, 0.24]); });
meshDef('boss.assay.beam', b => {
  b.box(0, 0, 0, 5.2, 0.18, 0.18, [0.36, 0.28, 0.42]);
  for (const s of [-1, 1]) {
    b.box(s * 2.5, -0.45, 0, 0.05, 0.9, 0.05, [0.4, 0.3, 0.46]);
    b.push(); b.translate(s * 2.5, -1.0, 0); b.tube(0, 0, 0, 0.6, 0.75, 0.3, 10, [0.55, 0.25, 0.5]); b.pop();
  }
});
meshDef('boss.assay.eye', b => { b.ball(0, 0, 0, 0.7, 0.7, 0.7, 9, 5, [0.05, 0.04, 0.07]); b.disc(0, 0.71, 0, 0.4, 10, [0.75, 0.29, 0.69]); });

model('firstblank', [
  { mesh: 'blank.body', anim: (e, t) => ({ y: 0.56 + Math.abs(Math.sin(t * 6 + (e.seed || 0))) * 0.06, ry: Math.atan2(e.vx || 0, (e.vy || 0)) }) },
], { outline: 0.05 });
meshDef('blank.body', b => {
  b.ball(0, 0.06, 0, 0.3, 0.46, 0.24, 9, 6, [0.02, 0.02, 0.03]);
  b.ball(0, 0.5, 0, 0.18, 0.18, 0.16, 7, 4, [0.04, 0.04, 0.05]);
});

// The player.
model('player', [
  { mesh: 'player.body', anim: (e, t) => ({ y: 0.52 + Math.abs(Math.sin(t * 8)) * 0.035 * (Math.hypot(e.vx, e.vy) > 20 ? 1 : 0), ry: Math.PI / 2 - e.aim }) },
], { outline: 0.055 });
meshDef('player.body', b => {
  b.ball(0, 0.02, 0, 0.28, 0.44, 0.22, 10, 6, [0.02, 0.02, 0.03]);
  b.ball(0, 0.44, 0, 0.17, 0.17, 0.15, 8, 5, [0.03, 0.03, 0.04]);
  // the chalk line of a shoulder, so the outline reads as drawn rather than cut
  b.push(); b.translate(0, 0.26, 0); b.rotX(Math.PI / 2);
  ringMesh(b, 0.3, 0.022, 12, [0.93, 0.9, 0.84]);
  b.pop();
});

function ringMesh(b, radius, thick, seg, col) {
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
    b.push();
    b.translate(Math.cos((a0 + a1) / 2) * radius, 0, Math.sin((a0 + a1) / 2) * radius);
    b.rotY(-(a0 + a1) / 2);
    b.box(0, 0, 0, thick * 2, thick * 2, radius * TAU / seg * 1.15, col);
    b.pop();
  }
}

// ---------------------------------------------------------------------------
// Props — one mesh per kind, tinted at draw time by the virtue it holds
// ---------------------------------------------------------------------------
const PROP_STONE = [0.55, 0.52, 0.45];
const PROP_WOOD = [0.42, 0.32, 0.2];
const PROP_METAL = [0.4, 0.42, 0.46];

export const PROPS = {
  cairn: b => { b.tube(0, 0, 0, 0.34, 0.26, 0.2, 7, PROP_STONE); b.tube(0, 0.2, 0, 0.26, 0.19, 0.18, 6, shade(PROP_STONE, 1.1)); b.ball(0, 0.46, 0, 0.17, 0.13, 0.17, 6, 3, shade(PROP_STONE, 1.2)); },
  kettle: b => { b.tube(0, 0, 0, 0.3, 0.26, 0.34, 8, PROP_METAL); b.tube(0, 0.34, 0, 0.28, 0.16, 0.1, 8, shade(PROP_METAL, 1.1)); b.push(); b.translate(0.26, 0.16, 0); b.rotZ(-0.8); b.tube(0, 0, 0, 0.07, 0.04, 0.26, 5, PROP_METAL); b.pop(); },
  stake: b => { b.tube(0, 0, 0, 0.07, 0.04, 0.8, 5, PROP_WOOD); b.push(); b.translate(0, 0.6, 0); b.rotZ(0.4); b.box(0, 0, 0, 0.42, 0.05, 0.05, shade(PROP_WOOD, 1.15)); b.pop(); },
  shell: b => { b.push(); b.rotX(-0.5); b.ball(0, 0, 0, 0.36, 0.16, 0.36, 9, 3, [0.78, 0.72, 0.6]); b.pop(); },
  loom: b => { b.box(-0.3, 0.4, 0, 0.09, 0.8, 0.09, PROP_WOOD); b.box(0.3, 0.4, 0, 0.09, 0.8, 0.09, PROP_WOOD); b.box(0, 0.78, 0, 0.7, 0.08, 0.12, shade(PROP_WOOD, 1.1)); for (let i = -1; i <= 1; i++) b.box(i * 0.18, 0.4, 0, 0.02, 0.7, 0.02, [0.8, 0.6, 0.3]); },
  brazier: b => { b.tube(0, 0, 0, 0.14, 0.3, 0.42, 8, PROP_METAL); b.disc(0, 0.43, 0, 0.27, 8, [0.9, 0.35, 0.1]); },
  spindle: b => { b.tube(0, 0, 0, 0.06, 0.2, 0.3, 7, PROP_WOOD); b.tube(0, 0.3, 0, 0.2, 0.06, 0.3, 7, PROP_WOOD); },
  bobbin: b => { b.tube(0, 0, 0, 0.28, 0.28, 0.06, 8, PROP_WOOD); b.tube(0, 0.06, 0, 0.17, 0.17, 0.4, 8, [0.72, 0.55, 0.3]); b.tube(0, 0.46, 0, 0.28, 0.28, 0.06, 8, PROP_WOOD); },
  fruitbody: b => { b.tube(0, 0, 0, 0.09, 0.13, 0.36, 6, [0.7, 0.66, 0.5]); b.ball(0, 0.4, 0, 0.34, 0.22, 0.34, 9, 3, [0.55, 0.62, 0.24]); },
  gullet: b => { b.tube(0, 0, 0, 0.36, 0.28, 0.3, 9, [0.28, 0.24, 0.16]); b.disc(0, 0.3, 0, 0.2, 9, [0.05, 0.05, 0.04]); },
  stump: b => { b.tube(0, 0, 0, 0.36, 0.32, 0.3, 9, PROP_WOOD); b.disc(0, 0.3, 0, 0.3, 9, shade(PROP_WOOD, 1.3)); },
  midden: b => { for (let i = 0; i < 5; i++) { const a = i * 1.3; b.ball(Math.cos(a) * 0.18, 0.1 + (i % 2) * 0.12, Math.sin(a) * 0.18, 0.16, 0.13, 0.16, 5, 3, [0.3, 0.28, 0.18]); } },
  stack: b => { for (let i = 0; i < 5; i++) b.box(Math.sin(i * 1.7) * 0.05, 0.07 + i * 0.13, 0, 0.5, 0.12, 0.36, i % 2 ? [0.8, 0.76, 0.68] : [0.7, 0.66, 0.58]); },
  lectern: b => { b.tube(0, 0, 0, 0.2, 0.09, 0.55, 7, PROP_WOOD); b.push(); b.translate(0, 0.6, 0); b.rotX(-0.5); b.box(0, 0, 0, 0.56, 0.06, 0.42, [0.8, 0.76, 0.68]); b.pop(); },
  bell: b => { b.tube(0, 0.05, 0, 0.34, 0.1, 0.46, 9, [0.55, 0.5, 0.3]); b.ball(0, 0.05, 0, 0.09, 0.11, 0.09, 5, 3, [0.3, 0.28, 0.2]); },
  candle: b => { b.tube(0, 0, 0, 0.11, 0.09, 0.52, 7, [0.85, 0.82, 0.72]); b.ball(0, 0.6, 0, 0.07, 0.12, 0.07, 5, 3, [1, 0.85, 0.4]); },
  pane: b => { b.push(); b.rotY(0.3); b.plate([[-0.34, 0], [0.34, 0], [0.34, 0.86], [-0.34, 0.86]], 0.05, [0.6, 0.8, 0.88]); b.pop(); },
  weathervane: b => { b.tube(0, 0, 0, 0.05, 0.03, 0.8, 5, PROP_METAL); b.push(); b.translate(0, 0.82, 0); b.plate([[-0.3, -0.12], [0.34, 0.06], [-0.1, 0.16]], 0.03, PROP_METAL); b.pop(); },
  anchorstone: b => { b.box(0, 0.22, 0, 0.5, 0.44, 0.4, [0.36, 0.4, 0.46]); b.box(0, 0.5, 0, 0.34, 0.14, 0.3, [0.44, 0.48, 0.54]); },
  chime: b => { b.box(0, 0.82, 0, 0.5, 0.05, 0.05, PROP_WOOD); for (let i = -1; i <= 1; i++) b.tube(i * 0.18, 0.3, 0, 0.035, 0.035, 0.5 - Math.abs(i) * 0.12, 5, [0.7, 0.72, 0.66]); },
  balance: b => { b.tube(0, 0, 0, 0.2, 0.07, 0.7, 7, PROP_METAL); b.box(0, 0.72, 0, 0.72, 0.05, 0.05, PROP_METAL); for (const s of [-1, 1]) b.tube(s * 0.32, 0.5, 0, 0.14, 0.16, 0.08, 7, shade(PROP_METAL, 1.15)); },
  ledgerstone: b => { b.box(0, 0.4, 0, 0.44, 0.8, 0.14, [0.5, 0.47, 0.42]); b.box(0, 0.78, 0, 0.5, 0.06, 0.2, [0.6, 0.57, 0.5]); },
  stamp: b => { b.tube(0, 0, 0, 0.28, 0.28, 0.12, 8, PROP_METAL); b.tube(0, 0.12, 0, 0.09, 0.11, 0.42, 6, PROP_WOOD); b.ball(0, 0.56, 0, 0.15, 0.11, 0.15, 6, 3, PROP_WOOD); },
  coffer: b => { b.box(0, 0.2, 0, 0.62, 0.4, 0.44, PROP_WOOD); b.push(); b.translate(0, 0.4, 0); b.rotX(-0.15); b.box(0, 0.06, 0, 0.64, 0.14, 0.46, shade(PROP_WOOD, 1.2)); b.pop(); },
};

/** Force every mesh to be built now, so nothing hitches on first sight. */
export function warm() {
  for (const key of Object.keys(MESH_DEFS)) meshData(key, MESH_DEFS[key]);
  for (const key of Object.keys(PROPS)) meshData('prop.' + key, PROPS[key]);
}
export const propMesh = kind => meshData('prop.' + kind, PROPS[kind] || PROPS.cairn);
export const namedMesh = key => meshData(key, MESH_DEFS[key] || (b => b.box(0, 0.3, 0, 0.5, 0.6, 0.5, [1, 0, 1])));

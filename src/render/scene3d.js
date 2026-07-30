// THE 3D RENDERER
//
// The simulation never learns about this file. It keeps thinking in 2D pixels;
// scene3d maps (x, y) → (x/24, 0, y/24) and builds a diorama out of it.
//
// Passes, in order:
//   1. room       one static mesh rebuilt only when the player edits the terrain
//   2. hazards    the same geometry, drawn emissive so it glows
//   3. props      instanced meshes + inverted-hull ink outline
//   4. creatures  multi-part animated models + outline
//   5. glyphs     little spinning shape-coded tokens over anything drawable
//   6. decals     shadows, zone rings, the tide — alpha, on the ground plane
//   7. sprites    particles, beams, bloom — additive, camera-facing
//
// Everything is flat-shaded with one key light, a sky/ground hemisphere term,
// a region-coloured rim, and distance fog into the region's own darkness.

import * as GL from '../gl/gl.js';
import { m4, rgb } from '../gl/glmath.js';
import { Builder, MODELS, namedMesh, propMesh, warm, shade } from './models.js';
import { cam, S, VIEW_W, VIEW_H, worldToScreen, isFPS } from './camera.js';
import { G } from '../game/state.js';
import { REGIONS } from '../world/regions.js';
import { VIRTUES } from '../world/virtues.js';
import { TS, T, RW, RH, ROOM_W, ROOM_H, tileIdx, vFromIndex } from '../world/gen.js';
import { vcol, glyphOf, showGlyphs, alpha as ca } from './palette.js';
import * as P from './particles.js';
import * as Settings from '../core/settings.js';
import { TAU, clamp, dist } from '../core/math.js';

// Walls have to be walls in first person — tall enough to block sight and to
// feel like architecture. In the diorama view that same height would hide the
// room, so the geometry is rebuilt at the shorter height when you switch.
const WALL_FPS = 2.2;      // must match raycast.WALL_TOP
const WALL_TOPDOWN = 1.0;
const wallHeight = () => (cam.mode === 'fps' ? WALL_FPS : WALL_TOPDOWN);
const PIT_D = 1.1;

let gl = null, ready = false;
let progMain = null, progOutline = null, progSprite = null;
const meshes = new Map();

let roomMesh = null, glowMesh = null;
let tileCopy = null, virtCopy = null, vainCopy = null, roomKeyCopy = '';

let spriteMesh = null, spriteBuf = null, spriteN = 0;
let decalMesh = null, decalBuf = null, decalN = 0;

const MODEL_M = m4.create();
const TMP_M = m4.create();

// ---------------------------------------------------------------------------
const VS_MAIN = `
precision highp float;
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec3 aColor;
uniform mat4 uViewProj;
uniform mat4 uModel;
varying vec3 vN;
varying vec3 vC;
varying vec3 vW;
void main(){
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz;
  vN = normalize((uModel * vec4(aNormal, 0.0)).xyz);
  vC = aColor;
  gl_Position = uViewProj * w;
}`;

const FS_MAIN = `
precision highp float;
varying vec3 vN;
varying vec3 vC;
varying vec3 vW;
uniform vec3 uLightDir;
uniform vec3 uKey;
uniform vec3 uSky;
uniform vec3 uGround;
uniform vec3 uRim;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform vec3 uTint;
uniform float uEmissive;
uniform float uAlpha;
uniform vec3 uLamp;
uniform vec3 uLampPos;
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(uCamPos - vW);
  float d = max(dot(N, uLightDir), 0.0);
  // hemisphere ambient: sky from above, bounced region colour from below
  float hemi = 0.5 + 0.5 * N.y;
  vec3 amb = mix(uGround, uSky, hemi);
  vec3 lit = vC * (amb + uKey * d);
  // The lamp: in first person the virtues you are carrying light the room, in
  // their own colours. It is the fiction and the readability fix at once — a
  // Blank holding nothing walks in the dark.
  vec3 LP = uLampPos - vW;
  float ld = length(LP);
  float att = 1.0 / (1.0 + 0.055 * ld * ld);
  lit += vC * uLamp * (0.35 + 0.65 * max(dot(N, LP / max(ld, 0.001)), 0.0)) * att;
  // a soft rim in the region's accent — this is what inks the silhouettes
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  lit += uRim * rim * 0.55;
  lit = mix(lit, uTint, uEmissive);
  float dd = length(uCamPos - vW);
  float fog = 1.0 - exp(-uFogDensity * dd * dd);
  gl_FragColor = vec4(mix(lit, uFogColor, clamp(fog, 0.0, 1.0)), uAlpha);
}`;

const VS_OUTLINE = `
precision highp float;
attribute vec3 aPos;
attribute vec3 aNormal;
uniform mat4 uViewProj;
uniform mat4 uModel;
uniform float uWidth;
void main(){
  vec4 w = uModel * vec4(aPos + aNormal * uWidth, 1.0);
  gl_Position = uViewProj * w;
}`;
const FS_OUTLINE = `
precision highp float;
uniform vec3 uColor;
uniform float uAlpha;
void main(){ gl_FragColor = vec4(uColor, uAlpha); }`;

// aNormal carries no normal here: .x is alpha and .yz is a unit-square UV used
// for a radial falloff. Flat quads were fine when everything was far away; from
// inside the world a hard-edged additive rectangle is unmistakably a rectangle.
const VS_SPRITE = `
precision highp float;
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec3 aColor;
uniform mat4 uViewProj;
varying vec3 vC;
varying float vA;
varying vec2 vUV;
void main(){
  vC = aColor; vA = aNormal.x; vUV = aNormal.yz;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;
const FS_SPRITE = `
precision highp float;
varying vec3 vC;
varying float vA;
varying vec2 vUV;
void main(){
  float d = length(vUV);
  float m = clamp(1.0 - d, 0.0, 1.0);
  m = m * m * (3.0 - 2.0 * m);
  float a = vA * m;
  gl_FragColor = vec4(vC * a, a);
}`;

// ---------------------------------------------------------------------------
export function init(canvas) {
  gl = GL.init(canvas);
  if (!gl) return false;
  const A = ['aPos', 'aNormal', 'aColor'];
  progMain = GL.program(VS_MAIN, FS_MAIN, A);
  progOutline = GL.program(VS_OUTLINE, FS_OUTLINE, A);
  progSprite = GL.program(VS_SPRITE, FS_SPRITE, A);
  if (!progMain || !progOutline || !progSprite) return false;

  warm();
  buildGlyphMeshes();

  spriteBuf = new Float32Array(9 * 6 * 900);
  spriteMesh = GL.allocMesh(spriteBuf.length);
  decalBuf = new Float32Array(9 * 6 * 700);
  decalMesh = GL.allocMesh(decalBuf.length);

  ready = true;
  return true;
}
export const isReady = () => ready && GL.ok();

function mesh(key, data) {
  let m = meshes.get(key);
  if (!m) { m = GL.mesh(data); meshes.set(key, m); }
  return m;
}
const modelMesh = key => mesh(key, namedMesh(key));

// --- little shape-coded tokens ---------------------------------------------
const GLYPH_KEYS = {};
function buildGlyphMeshes() {
  const C = [1, 1, 1];
  const shapes = {
    triangle: b => b.plate([[0, 0.5], [0.45, -0.32], [-0.45, -0.32]], 0.16, C),
    square: b => b.box(0, 0, 0, 0.7, 0.7, 0.18, C),
    chevron: b => { b.plate([[-0.45, -0.16], [0, 0.34], [0.45, -0.16], [0.45, -0.42], [0, 0.08], [-0.45, -0.42]], 0.16, C); },
    crescent: b => {
      const pts = [];
      for (let i = 0; i <= 10; i++) { const a = 0.35 * Math.PI + i / 10 * 1.3 * Math.PI; pts.push([Math.cos(a) * 0.48, Math.sin(a) * 0.48]); }
      for (let i = 10; i >= 0; i--) { const a = 0.35 * Math.PI + i / 10 * 1.3 * Math.PI; pts.push([Math.cos(a) * 0.3, Math.sin(a) * 0.3]); }
      b.plate(pts, 0.16, C);
    },
    star: b => { for (let i = 0; i < 3; i++) { b.push(); b.rotZ(i * Math.PI / 3); b.box(0, 0, 0, 1.0, 0.15, 0.15, C); b.pop(); } },
    arc: b => {
      const pts = [];
      for (let i = 0; i <= 10; i++) { const a = Math.PI + i / 10 * Math.PI; pts.push([Math.cos(a) * 0.5, Math.sin(a) * 0.5 + 0.1]); }
      for (let i = 10; i >= 0; i--) { const a = Math.PI + i / 10 * Math.PI; pts.push([Math.cos(a) * 0.32, Math.sin(a) * 0.32 + 0.1]); }
      b.plate(pts, 0.16, C);
    },
    hex: b => {
      const pts = [];
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + Math.PI / 6; pts.push([Math.cos(a) * 0.5, Math.sin(a) * 0.5]); }
      b.plate(pts, 0.18, C);
    },
    slash: b => { for (const o of [-0.22, 0.22]) { b.push(); b.translate(o, 0, 0); b.rotZ(-0.5); b.box(0, 0, 0, 0.16, 0.9, 0.16, C); b.pop(); } },
    knot: b => { b.box(0, 0, 0, 1.0, 0.16, 0.16, C); b.box(0, 0, 0, 0.16, 1.0, 0.16, C); },
    ring: b => {
      for (let i = 0; i < 10; i++) {
        const a = (i + 0.5) / 10 * TAU;
        b.push(); b.translate(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0); b.rotZ(a);
        b.box(0, 0, 0, 0.14, 0.42 * TAU / 10 * 1.2, 0.16, C);
        b.pop();
      }
    },
  };
  for (const [name, fn] of Object.entries(shapes)) {
    const b = new Builder();
    fn(b);
    meshes.set('glyph.' + name, GL.mesh(b.build()));
    GLYPH_KEYS[name] = 'glyph.' + name;
  }
  // a generic emissive blob for shots
  const sb = new Builder();
  sb.ball(0, 0, 0, 1, 1, 1, 6, 4, [1, 1, 1]);
  meshes.set('shot', GL.mesh(sb.build()));
}

// ---------------------------------------------------------------------------
// Room geometry
// ---------------------------------------------------------------------------
function tilesChanged(room) {
  if (roomKeyCopy !== G.roomKey + G.regionId + cam.mode) return true;
  if (!tileCopy || tileCopy.length !== room.tiles.length) return true;
  const a = room.tiles, b = tileCopy;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true;
  const c = room.virt, d = virtCopy;
  for (let i = 0; i < c.length; i++) if (c[i] !== d[i]) return true;
  const e = room.vain, f = vainCopy;
  for (let i = 0; i < e.length; i++) if (e[i] !== f[i]) return true;
  return false;
}

function buildRoom(room) {
  const pal = REGIONS[G.regionId].palette;
  const cFloor = rgb(pal.floor), cFloor2 = rgb(pal.floor2);
  const cWall = rgb(pal.wall), cAccent = rgb(pal.accent), cDeep = rgb(pal.deep);
  const solid = new Builder();
  const glow = new Builder();

  const at = (x, y) => (x < 0 || y < 0 || x >= RW || y >= RH) ? T.WALL : room.tiles[tileIdx(x, y)];
  const jit = i => ((Math.imul(i + 1013, 2654435761) >>> 18) % 1000) / 1000;

  // A skirt of dark ground well beyond the room, so the diorama sits on
  // something instead of floating over a void at the screen edges.
  const skirt = shade(cDeep, 0.55);
  solid.quad([-40, -1.8, RH + 40], [RW + 40, -1.8, RH + 40], [RW + 40, -1.8, -40], [-40, -1.8, -40], skirt);

  for (let ty = 0; ty < RH; ty++) {
    for (let tx = 0; tx < RW; tx++) {
      const i = tileIdx(tx, ty);
      const t = room.tiles[i];
      const x = tx + 0.5, z = ty + 0.5;
      const j = jit(i);
      const v = vFromIndex(room.virt[i]);
      const vc = v ? rgb(vcol(v)) : null;

      if (t === T.WALL) {
        // Only the faces that can be seen: this is what keeps a 1040-tile room
        // under ~14k vertices.
        let col = mix3(cWall, [j * 0.12, j * 0.12, j * 0.12], 0.35);
        if (vc) col = mix3(col, vc, 0.24);
        const top = shade(col, 1.55);
        const h = wallHeight();
        solid.quad([tx, h, ty + 1], [tx + 1, h, ty + 1], [tx + 1, h, ty], [tx, h, ty], top);
        if (at(tx, ty + 1) !== T.WALL) solid.quad([tx, 0, ty + 1], [tx + 1, 0, ty + 1], [tx + 1, h, ty + 1], [tx, h, ty + 1], shade(col, 0.95));
        if (at(tx, ty - 1) !== T.WALL) solid.quad([tx + 1, 0, ty], [tx, 0, ty], [tx, h, ty], [tx + 1, h, ty], shade(col, 0.6));
        if (at(tx + 1, ty) !== T.WALL) solid.quad([tx + 1, 0, ty + 1], [tx + 1, 0, ty], [tx + 1, h, ty], [tx + 1, h, ty + 1], shade(col, 0.8));
        if (at(tx - 1, ty) !== T.WALL) solid.quad([tx, 0, ty], [tx, 0, ty + 1], [tx, h, ty + 1], [tx, h, ty], shade(col, 0.72));
        continue;
      }

      if (t === T.PIT) {
        const d = -PIT_D;
        solid.quad([tx, d, ty + 1], [tx + 1, d, ty + 1], [tx + 1, d, ty], [tx, d, ty], shade(cDeep, 0.6));
        // inner walls where the pit meets anything solid
        if (at(tx, ty + 1) !== T.PIT) solid.quad([tx + 1, d, ty + 1], [tx, d, ty + 1], [tx, 0, ty + 1], [tx + 1, 0, ty + 1], shade(cDeep, 1.5));
        if (at(tx, ty - 1) !== T.PIT) solid.quad([tx, d, ty], [tx + 1, d, ty], [tx + 1, 0, ty], [tx, 0, ty], shade(cDeep, 1.1));
        if (at(tx + 1, ty) !== T.PIT) solid.quad([tx + 1, d, ty], [tx + 1, d, ty + 1], [tx + 1, 0, ty + 1], [tx + 1, 0, ty], shade(cDeep, 1.3));
        if (at(tx - 1, ty) !== T.PIT) solid.quad([tx, d, ty + 1], [tx, d, ty], [tx, 0, ty], [tx, 0, ty + 1], shade(cDeep, 1.3));
        continue;
      }

      // walkable
      let col = shade(j > 0.5 ? cFloor : cFloor2, 0.8);
      if (t === T.DRIFT) col = mix3(col, cDeep, 0.45);
      if (t === T.DOOR) col = shade(col, 1.15);
      if (vc) col = mix3(col, vc, 0.32);
      if (room.vain[i]) col = shade(col, 0.66);
      col = mix3(col, [j * 0.06, j * 0.05, j * 0.04], 0.25);
      // Baked contact shadow: floor next to something tall goes darker. One
      // cheap loop buys most of what a real shadow pass would.
      let occl = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue;
        const n = at(tx + ox, ty + oy);
        if (n === T.WALL) occl += (ox && oy) ? 0.05 : 0.1;
        else if (n === T.PIT) occl += (ox && oy) ? 0.03 : 0.06;
      }
      if (occl > 0) col = shade(col, 1 - Math.min(0.42, occl));
      solid.quad([tx, 0, ty + 1], [tx + 1, 0, ty + 1], [tx + 1, 0, ty], [tx, 0, ty], col);

      if (t === T.HAZARD) {
        glow.quad([tx + 0.04, 0.03, ty + 0.96], [tx + 0.96, 0.03, ty + 0.96],
          [tx + 0.96, 0.03, ty + 0.04], [tx + 0.04, 0.03, ty + 0.04], cAccent);
        // a low lip so hazards have volume from this angle
        glow.box(x, 0.06, z, 0.9, 0.12, 0.9, shade(cAccent, 0.8));
      }
      if (t === T.EXIT) {
        glow.disc(x, 0.05, z, 0.5, 10, [0.95, 0.92, 0.85]);
      }
      if (t === T.DRIFT) {
        const a = G.pressure.driftAng || 0;
        glow.push();
        glow.translate(x, 0.035, z); glow.rotY(-a);
        glow.box(0, 0, 0, 0.5, 0.01, 0.06, shade(cAccent, 0.5));
        glow.pop();
      }
    }
  }

  GL.destroy(roomMesh); GL.destroy(glowMesh);
  roomMesh = GL.mesh(solid.build());
  glowMesh = GL.mesh(glow.build());
  tileCopy = room.tiles.slice();
  virtCopy = room.virt.slice();
  vainCopy = room.vain.slice();
  roomKeyCopy = G.roomKey + G.regionId + cam.mode;
}

const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ---------------------------------------------------------------------------
// Sky
//
// The top-down view never showed the horizon; first person is half sky. A
// banded dome, unlit, with the region's own darkness at the zenith and its fog
// colour at the horizon, so the world dissolves into the same nothing it fades
// into on the ground.
// ---------------------------------------------------------------------------
let skyMesh = null, skyKey = '';

function buildSky() {
  const pal = REGIONS[G.regionId].palette;
  const deep = rgb(pal.deep), accent = rgb(pal.accent);
  // The horizon must match what the fog fades distant geometry into, or the
  // far wall of the room ends against a visible seam.
  const zenith = shade(deep, 0.42);
  const horizon = mix3(shade(deep, 1.25), accent, 0.28);
  const below = shade(deep, 0.6);

  const R = 170, cx = ROOM_W * S / 2, cz = ROOM_H * S / 2;
  const SEG = 28;
  // Bands are placed by *elevation angle*, not height, or the whole gradient
  // collapses into a few pixels above the horizon.
  const yAt = deg => R * Math.tan(Math.max(-80, Math.min(80, deg)) * Math.PI / 180);
  const BANDS = [
    [yAt(-40), below],
    [yAt(-2), mix3(below, horizon, 0.85)],
    [yAt(1.5), horizon],
    [yAt(8), mix3(horizon, zenith, 0.45)],
    [yAt(26), mix3(horizon, zenith, 0.82)],
    [yAt(55), zenith],
    [yAt(80), zenith],
  ];
  const v = [];
  const put = (x, y, z, c) => v.push(x, y, z, 1, 0, 0, c[0], c[1], c[2]);
  for (let b = 0; b < BANDS.length - 1; b++) {
    const [y0, c0] = BANDS[b], [y1, c1] = BANDS[b + 1];
    for (let i = 0; i < SEG; i++) {
      const a0 = i / SEG * TAU, a1 = (i + 1) / SEG * TAU;
      const x0 = cx + Math.cos(a0) * R, z0 = cz + Math.sin(a0) * R;
      const x1 = cx + Math.cos(a1) * R, z1 = cz + Math.sin(a1) * R;
      // inward-facing
      put(x0, y0, z0, c0); put(x0, y1, z0, c1); put(x1, y1, z1, c1);
      put(x0, y0, z0, c0); put(x1, y1, z1, c1); put(x1, y0, z1, c0);
    }
  }
  // a lid, so looking straight up is not a hole
  for (let i = 0; i < SEG; i++) {
    const a0 = i / SEG * TAU, a1 = (i + 1) / SEG * TAU;
    put(cx, yAt(80), cz, zenith);
    put(cx + Math.cos(a1) * R, yAt(80), cz + Math.sin(a1) * R, zenith);
    put(cx + Math.cos(a0) * R, yAt(80), cz + Math.sin(a0) * R, zenith);
  }
  GL.destroy(skyMesh);
  skyMesh = GL.mesh(new Float32Array(v));
  skyKey = G.regionId;
}

// ---------------------------------------------------------------------------
// Sprite / decal batching
// ---------------------------------------------------------------------------
function resetBatches() { spriteN = 0; decalN = 0; }

/** uv (0,0) means "no falloff" — decals, beams and the sky all use it. */
function pushVert(buf, n, x, y, z, a, c, u = 0, v = 0) {
  const o = n * 9;
  buf[o] = x; buf[o + 1] = y; buf[o + 2] = z;
  buf[o + 3] = a; buf[o + 4] = u; buf[o + 5] = v;
  buf[o + 6] = c[0]; buf[o + 7] = c[1]; buf[o + 8] = c[2];
  return n + 1;
}

/** A camera-facing quad. */
function sprite(x, y, z, size, col, a) {
  if (spriteN + 6 > spriteBuf.length / 9) return;
  const v = cam.view;
  const rx = v[0] * size, ry = v[4] * size, rz = v[8] * size;
  const ux = v[1] * size, uy = v[5] * size, uz = v[9] * size;
  const p = [
    [x - rx - ux, y - ry - uy, z - rz - uz],
    [x + rx - ux, y + ry - uy, z + rz - uz],
    [x + rx + ux, y + ry + uy, z + rz + uz],
    [x - rx + ux, y - ry + uy, z - rz + uz],
  ];
  let n = spriteN;
  n = pushVert(spriteBuf, n, p[0][0], p[0][1], p[0][2], a, col, -1, -1);
  n = pushVert(spriteBuf, n, p[1][0], p[1][1], p[1][2], a, col, 1, -1);
  n = pushVert(spriteBuf, n, p[2][0], p[2][1], p[2][2], a, col, 1, 1);
  n = pushVert(spriteBuf, n, p[0][0], p[0][1], p[0][2], a, col, -1, -1);
  n = pushVert(spriteBuf, n, p[2][0], p[2][1], p[2][2], a, col, 1, 1);
  n = pushVert(spriteBuf, n, p[3][0], p[3][1], p[3][2], a, col, -1, 1);
  spriteN = n;
}

/** A flat quad on the ground, used for shadows, rings and pools. */
function decalQuad(x0, z0, x1, z1, y, col, a) {
  if (decalN + 6 > decalBuf.length / 9) return;
  let n = decalN;
  n = pushVert(decalBuf, n, x0, y, z1, a, col);
  n = pushVert(decalBuf, n, x1, y, z1, a, col);
  n = pushVert(decalBuf, n, x1, y, z0, a, col);
  n = pushVert(decalBuf, n, x0, y, z1, a, col);
  n = pushVert(decalBuf, n, x1, y, z0, a, col);
  n = pushVert(decalBuf, n, x0, y, z0, a, col);
  decalN = n;
}

function decalDisc(x, z, r, y, col, a, seg = 14) {
  if (decalN + seg * 3 > decalBuf.length / 9) return;
  let n = decalN;
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
    n = pushVert(decalBuf, n, x, y, z, a, col);
    n = pushVert(decalBuf, n, x + Math.cos(a1) * r, y, z + Math.sin(a1) * r, a, col);
    n = pushVert(decalBuf, n, x + Math.cos(a0) * r, y, z + Math.sin(a0) * r, a, col);
  }
  decalN = n;
}

function decalRing(x, z, r, w, y, col, a, seg = 22) {
  if (decalN + seg * 6 > decalBuf.length / 9) return;
  let n = decalN;
  const r0 = Math.max(0, r - w), r1 = r + w;
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    n = pushVert(decalBuf, n, x + c0 * r0, y, z + s0 * r0, a, col);
    n = pushVert(decalBuf, n, x + c1 * r0, y, z + s1 * r0, a, col);
    n = pushVert(decalBuf, n, x + c1 * r1, y, z + s1 * r1, a, col);
    n = pushVert(decalBuf, n, x + c0 * r0, y, z + s0 * r0, a, col);
    n = pushVert(decalBuf, n, x + c1 * r1, y, z + s1 * r1, a, col);
    n = pushVert(decalBuf, n, x + c0 * r1, y, z + s0 * r1, a, col);
  }
  decalN = n;
}

/** An additive ribbon between two points, always facing the camera. */
function beam(x0, y0, z0, x1, y1, z1, w, col, a) {
  if (spriteN + 6 > spriteBuf.length / 9) return;
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  const ex = cam.eye[0] - x0, ey = cam.eye[1] - y0, ez = cam.eye[2] - z0;
  let nx = dy * ez - dz * ey, ny = dz * ex - dx * ez, nz = dx * ey - dy * ex;
  const l = Math.hypot(nx, ny, nz) || 1;
  nx = nx / l * w; ny = ny / l * w; nz = nz / l * w;
  let n = spriteN;
  n = pushVert(spriteBuf, n, x0 - nx, y0 - ny, z0 - nz, a, col);
  n = pushVert(spriteBuf, n, x1 - nx, y1 - ny, z1 - nz, a, col);
  n = pushVert(spriteBuf, n, x1 + nx, y1 + ny, z1 + nz, a, col);
  n = pushVert(spriteBuf, n, x0 - nx, y0 - ny, z0 - nz, a, col);
  n = pushVert(spriteBuf, n, x1 + nx, y1 + ny, z1 + nz, a, col);
  n = pushVert(spriteBuf, n, x0 + nx, y0 + ny, z0 + nz, a, col);
  spriteN = n;
}

// ---------------------------------------------------------------------------
// Model drawing
// ---------------------------------------------------------------------------
const WHITE = [1, 1, 1];

function drawParts(modelId, e, t, opts = {}) {
  const model = MODELS[modelId];
  if (!model) return;
  const x = e.x * S, z = e.y * S;
  const scale = opts.scale ?? 1;
  const u = progMain.u;

  for (const part of model.parts) {
    const a = part.anim ? part.anim(e, t) : null;
    m4.trs(MODEL_M,
      x + (a?.x || 0) * scale, (a?.y || 0) * scale, z + (a?.z || 0) * scale,
      a?.ry || 0,
      (a?.sx ?? 1) * scale, (a?.sy ?? 1) * scale, (a?.sz ?? 1) * scale);
    if (a?.rx) { m4.multiply(MODEL_M, MODEL_M, m4.rotationX(TMP_M, a.rx)); }
    if (a?.rz) { m4.multiply(MODEL_M, MODEL_M, m4.rotationZ(TMP_M, a.rz)); }

    const m = modelMesh(part.mesh);
    gl.uniformMatrix4fv(u.uModel, false, MODEL_M);
    gl.uniform3fv(u.uTint, opts.tint || WHITE);
    gl.uniform1f(u.uEmissive, opts.emissive || 0);
    gl.uniform1f(u.uAlpha, opts.alpha ?? 1);
    GL.bind(m); GL.draw(m);

    if (model.outline > 0 && (opts.outline !== false)) {
      OUTLINE_QUEUE.push({ mesh: m, mat: new Float32Array(MODEL_M), w: model.outline * scale });
    }
  }
}

const OUTLINE_QUEUE = [];

function flushOutlines() {
  if (!OUTLINE_QUEUE.length) return;
  GL.use(progOutline);
  const u = progOutline.u;
  gl.uniformMatrix4fv(u.uViewProj, false, cam.viewProj);
  gl.uniform3f(u.uColor, 0.03, 0.03, 0.045);
  gl.uniform1f(u.uAlpha, 1);
  GL.cull('front');
  for (const o of OUTLINE_QUEUE) {
    gl.uniformMatrix4fv(u.uModel, false, o.mat);
    gl.uniform1f(u.uWidth, o.w);
    GL.bind(o.mesh); GL.draw(o.mesh);
  }
  GL.cull('back');
  OUTLINE_QUEUE.length = 0;
}

// ---------------------------------------------------------------------------
// The first-person viewmodel.
//
// A Blank has no hands and carries no weapon — so the "gun" is the two virtues
// themselves, turning in the air where hands would be. Slot I sits right, slot
// II sits left, and both sway against your own movement. It is the HUD, the
// weapon model and the fiction saying the same thing at once.
// ---------------------------------------------------------------------------
const VM = m4.create();
const ORIGIN = new Float32Array(3);

/**
 * The carried-virtue lamp. Its colour is the mix of what is in your slots, so a
 * player holding Ember walks in orange light and a player holding nothing walks
 * in almost none. Third person and the flat renderer switch it off.
 */
function setLamp(u, t) {
  const p = G.player;
  if (cam.mode !== 'fps' || !p || p.dead) {
    gl.uniform3f(u.uLamp, 0, 0, 0);
    gl.uniform3f(u.uLampPos, 0, 0, 0);
    return;
  }
  let r = 0.06, g = 0.06, b = 0.075, n = 0;
  for (const grain of p.slots) {
    if (!grain || grain.soured) continue;
    const c = rgb(vcol(grain.id));
    const k = 0.5 + 0.5 * clamp(grain.fresh, 0, 1);
    r += c[0] * k; g += c[1] * k; b += c[2] * k;
    n++;
  }
  const gain = (n ? 0.72 / Math.sqrt(n) : 1) * (1 + Math.sin(t * 5.5) * 0.03);
  gl.uniform3f(u.uLamp, r * gain, g * gain, b * gain);
  gl.uniform3f(u.uLampPos, cam.eye[0], cam.eye[1] + 0.15, cam.eye[2]);
}

/** Where a Draw beam should terminate, in world units. */
function drawTargetPoint(d) {
  if (d.kind === 'tile') {
    const tile = G.room.tiles[tileIdx(d.target.tx, d.target.ty)];
    return [d.target.tx + 0.5, tile === T.WALL ? wallHeight() * 0.55 : 0.14, d.target.ty + 0.5];
  }
  const e = d.target;
  return [e.x * S, (e.r ? e.r * S : 0.5) * 1.1 + 0.25, e.y * S];
}

function viewModelMatrix(out, offX, offY, offZ, scale, spin) {
  const v = cam.view;
  const rx = v[0], ry = v[4], rz = v[8];       // camera right
  const ux = v[1], uy = v[5], uz = v[9];       // camera up
  const bx = v[2], by = v[6], bz = v[10];      // camera backward
  const px = cam.eye[0] + rx * offX + ux * offY - bx * offZ;
  const py = cam.eye[1] + ry * offX + uy * offY - by * offZ;
  const pz = cam.eye[2] + rz * offX + uz * offY - bz * offZ;
  const c = Math.cos(spin), s = Math.sin(spin);
  // basis = [right, up, back] with a spin about the camera's up axis
  out[0] = (rx * c - bx * s) * scale; out[1] = (ry * c - by * s) * scale; out[2] = (rz * c - bz * s) * scale; out[3] = 0;
  out[4] = ux * scale; out[5] = uy * scale; out[6] = uz * scale; out[7] = 0;
  out[8] = (rx * s + bx * c) * scale; out[9] = (ry * s + by * c) * scale; out[10] = (rz * s + bz * c) * scale; out[11] = 0;
  out[12] = px; out[13] = py; out[14] = pz; out[15] = 1;
  return out;
}

/** Where the beam and braids appear to come from: the right hand. */
export function handPoint(out) {
  const v = cam.view;
  const off = [0.17, -0.13, 0.42];
  out[0] = cam.eye[0] + v[0] * off[0] + v[1] * off[1] - v[2] * off[2];
  out[1] = cam.eye[1] + v[4] * off[0] + v[5] * off[1] - v[6] * off[2];
  out[2] = cam.eye[2] + v[8] * off[0] + v[9] * off[1] - v[10] * off[2];
  return out;
}

function drawViewModel(p, t) {
  const u = progMain.u;
  const sway = Math.sin(cam.bob) * 0.02 * cam.bobAmt;
  const sway2 = Math.sin(cam.bob * 2) * 0.012 * cam.bobAmt;
  const kick = Math.max(0, p.braidCd);
  for (let i = 0; i < p.slotCount; i++) {
    const g = p.slots[i];
    // Slot I on the left, II on the right — the same order as the HUD panel and
    // the same order you read the braid's name in.
    const side = i === 0 ? -1 : i === 1 ? 1 : 0;
    // Held out at arm's length and low, so they frame the view instead of
    // filling it. Anything closer than this reads as a wall of glyph.
    const baseX = side * 0.34;
    const y = -0.235 + (i === 2 ? 0.17 : 0) + sway2 - kick * 0.05;
    const z = 0.82 - kick * 0.1;
    if (!g) {
      // an empty socket still shows: a faint open ring where a virtue would be
      const m = meshes.get(GLYPH_KEYS.ring);
      viewModelMatrix(VM, baseX + sway, y, z, 0.032, Math.sin(t * 0.8 + i) * 0.3 - side * 0.35);
      gl.uniformMatrix4fv(u.uModel, false, VM);
      gl.uniform3f(u.uTint, 0.5, 0.48, 0.45);
      gl.uniform1f(u.uEmissive, 0.5);
      gl.uniform1f(u.uAlpha, 1);
      GL.bind(m); GL.draw(m);
      continue;
    }
    const key = GLYPH_KEYS[glyphOf(g.id)] || GLYPH_KEYS.ring;
    const m = meshes.get(key);
    const over = !g.soured && g.fresh < 0.25;
    const bright = g.soured ? 0.4 : over ? 1.5 + Math.sin(t * 18) * 0.6 : 1.15;
    const c = rgb(vcol(g.id));
    // A slow rock, not a spin: these are the only readout you can see without
    // looking away from the fight, so they must never turn edge-on.
    const rock = Math.sin(t * 1.1 + i * 2.1) * 0.32 - side * 0.35;
    viewModelMatrix(VM, baseX + sway, y + (over ? Math.sin(t * 16) * 0.006 : 0), z, 0.046, rock);
    gl.uniformMatrix4fv(u.uModel, false, VM);
    gl.uniform3f(u.uTint, c[0] * bright, c[1] * bright, c[2] * bright);
    gl.uniform1f(u.uEmissive, 0.9);
    gl.uniform1f(u.uAlpha, 1);
    GL.bind(m); GL.draw(m);

    // freshness reads as a halo that shrinks — no need to look away to check
    const hx = cam.eye[0] + cam.view[0] * (baseX + sway) + cam.view[1] * y - cam.view[2] * z;
    const hy = cam.eye[1] + cam.view[4] * (baseX + sway) + cam.view[5] * y - cam.view[6] * z;
    const hz = cam.eye[2] + cam.view[8] * (baseX + sway) + cam.view[9] * y - cam.view[10] * z;
    sprite(hx, hy, hz, 0.03 + 0.06 * clamp(g.fresh, 0, 1), c, g.soured ? 0.1 : 0.3);
  }
}

function drawGlyphToken(v, x, y, z, size, t, bright = 1) {
  const key = GLYPH_KEYS[glyphOf(v)] || GLYPH_KEYS.ring;
  const m = meshes.get(key);
  if (!m) return;
  const u = progMain.u;
  m4.trs(MODEL_M, x, y, z, t * 1.1 + x, size, size, size);
  m4.multiply(MODEL_M, MODEL_M, m4.rotationX(TMP_M, -0.5));
  gl.uniformMatrix4fv(u.uModel, false, MODEL_M);
  const c = rgb(vcol(v));
  gl.uniform3f(u.uTint, c[0] * bright, c[1] * bright, c[2] * bright);
  gl.uniform1f(u.uEmissive, 0.85);
  gl.uniform1f(u.uAlpha, 1);
  GL.bind(m); GL.draw(m);
}

// ---------------------------------------------------------------------------
// Frame
// ---------------------------------------------------------------------------
export function render() {
  if (!isReady() || !G.room) return;
  const room = G.room;
  const reg = REGIONS[G.regionId];
  const pal = reg.palette;
  const t = G.time;
  const deep = rgb(pal.deep);
  const accent = rgb(pal.accent);

  if (tilesChanged(room)) buildRoom(room);

  GL.viewport(VIEW_W, VIEW_H);
  GL.clear(deep[0] * 0.5, deep[1] * 0.5, deep[2] * 0.5);
  GL.depthTest(true); GL.depthWrite(true); GL.blend('off'); GL.cull('back');

  // 0. sky — first, unlit, and it writes no depth
  if (skyKey !== G.regionId || !skyMesh) buildSky();
  GL.use(progSprite);
  gl.uniformMatrix4fv(progSprite.u.uViewProj, false, cam.viewProj);
  GL.depthWrite(false); GL.cull('none');
  GL.bind(skyMesh); GL.draw(skyMesh);
  GL.depthWrite(true); GL.cull('back');

  GL.use(progMain);
  const u = progMain.u;
  gl.uniformMatrix4fv(u.uViewProj, false, cam.viewProj);
  gl.uniform3fv(u.uCamPos, cam.eye);
  // One warm key from the upper left, a cool sky term, and the region's own
  // darkness bouncing up from below. Low ambient is what gives the diorama its
  // contrast — the palette is bright, so the light has to be disciplined.
  gl.uniform3f(u.uLightDir, -0.46, 0.80, 0.38);
  gl.uniform3f(u.uKey, 0.92, 0.86, 0.74);
  // From eye level you spend most of the frame looking at vertical faces the key
  // light never reaches, so first person needs a higher ambient floor than the
  // diorama — otherwise every wall you stand next to is a void.
  const amb = cam.mode === 'fps' ? 1.5 : 1;
  setLamp(u, t);
  gl.uniform3f(u.uSky,
    (0.16 + deep[0] * 0.35) * amb, (0.18 + deep[1] * 0.35) * amb, (0.24 + deep[2] * 0.4) * amb);
  gl.uniform3f(u.uGround,
    deep[0] * 0.55 * amb + (amb > 1 ? 0.09 : 0),
    deep[1] * 0.55 * amb + (amb > 1 ? 0.10 : 0),
    deep[2] * 0.65 * amb + (amb > 1 ? 0.12 : 0));
  gl.uniform3f(u.uRim, accent[0] * 0.62, accent[1] * 0.62, accent[2] * 0.62);
  gl.uniform3fv(u.uFogColor, deep);
  gl.uniform1f(u.uFogDensity, 0.00042);

  // 1. the room
  m4.identity(MODEL_M);
  gl.uniformMatrix4fv(u.uModel, false, MODEL_M);
  gl.uniform3fv(u.uTint, WHITE);
  gl.uniform1f(u.uEmissive, 0);
  gl.uniform1f(u.uAlpha, 1);
  GL.bind(roomMesh); GL.draw(roomMesh);

  // 2. hazards and other emissive terrain
  gl.uniform1f(u.uEmissive, 0.55);
  gl.uniform3f(u.uTint, accent[0] * 1.35, accent[1] * 1.35, accent[2] * 1.35);
  GL.bind(glowMesh); GL.draw(glowMesh);
  gl.uniform1f(u.uEmissive, 0);
  gl.uniform3fv(u.uTint, WHITE);

  resetBatches();

  // 3. props
  for (const p of room.props) {
    if (p.eaten) continue;
    const c = p.drained ? [0.42, 0.4, 0.36] : mix3(WHITE, rgb(vcol(p.virtue)), 0.35);
    m4.trs(MODEL_M, p.x * S, 0, p.y * S, p.wob, 1, 1, 1);
    gl.uniformMatrix4fv(u.uModel, false, MODEL_M);
    gl.uniform3fv(u.uTint, c);
    gl.uniform1f(u.uEmissive, 0);
    const m = mesh('prop.' + p.kind, propMesh(p.kind));
    GL.bind(m); GL.draw(m);
    OUTLINE_QUEUE.push({ mesh: m, mat: new Float32Array(MODEL_M), w: 0.045 });
    decalDisc(p.x * S, p.y * S, 0.42, 0.012, [0, 0, 0], 0.3, 10);
    if (!p.drained && showGlyphs()) {
      drawGlyphToken(p.virtue, p.x * S, 1.15 + Math.sin(t * 2 + p.wob) * 0.07, p.y * S, 0.3, t);
      sprite(p.x * S, 0.5, p.y * S, 0.55, rgb(vcol(p.virtue)), 0.10);
    }
    gl.uniform3fv(u.uTint, WHITE);
  }

  // 4. creatures
  for (const e of G.enemies) {
    const fade = e.dead ? Math.max(0, 1 - (e.fade || 0) / 0.4) : 1;
    if (fade <= 0.01) continue;
    const modelId = MODELS[e.type] ? e.type : 'hollowman';
    const sc = (e.elite ? 1.25 : 1) * (e.isBoss ? 1 : 1) * fade;
    let tint = WHITE, emis = 0;
    if (e.flash > 0) { tint = [1, 1, 1]; emis = Math.min(1, e.flash * 5); }
    else if (e.hollow) tint = [0.55, 0.54, 0.52];
    else if (e.saturation) tint = mix3(WHITE, rgb(vcol(e.saturation)), 0.4);
    if (e.type === 'hushbeetle' && !e.woke) { tint = [0.3, 0.3, 0.36]; }

    drawParts(modelId, e, t, { scale: sc, tint, emissive: emis, alpha: 1 });
    gl.uniform3fv(u.uTint, WHITE);
    gl.uniform1f(u.uEmissive, 0);

    if (!e.dead) {
      decalDisc(e.x * S, e.y * S, (e.r * S) * 1.15, 0.014, [0, 0, 0], 0.34, 12);
      if (e.virtue && showGlyphs()) drawGlyphToken(e.virtue, e.x * S, e.r * S * 2.4 + 0.55 + Math.sin(t * 3 + e.seed) * 0.07, e.y * S, 0.27, t);
      if (e.saturation) decalRing(e.x * S, e.y * S, e.r * S * 1.5, 0.05, 0.02, rgb(vcol(e.saturation)), 0.5);
      if (e.marked) decalRing(e.x * S, e.y * S, e.r * S * 1.9, 0.04, 0.02, rgb(vcol('glim')), 0.6);
      if (e.elite) decalRing(e.x * S, e.y * S, e.r * S * 1.7, 0.03, 0.018, [0.91, 0.7, 0.16], 0.55);
    }
  }

  // 5. the player — in first person you are a hole, and holes have no body.
  const p = G.player;
  // isFPS() is false while a cutscene owns the camera, so the viewmodel stands
  // down and the Blank's body is drawn instead — you can see yourself in your
  // own cutscenes, which is the entire reason they are worth staging in-engine.
  if (p && !p.dead && isFPS()) {
    decalDisc(p.x * S, p.y * S, 0.42, 0.016, [0, 0, 0], 0.4, 12);
    drawViewModel(p, t);
    gl.uniform3fv(u.uTint, WHITE); gl.uniform1f(u.uEmissive, 0);
  } else if (p && !p.dead) {
    const iframe = p.iframes > 0 && Math.floor(p.iframes * 22) % 2 === 0;
    drawParts('player', p, t, {
      tint: p.hurtFlash > 0 ? [1, 0.6, 0.6] : WHITE,
      emissive: p.hurtFlash > 0 ? 0.6 : 0,
      alpha: 1, outline: !iframe,
    });
    gl.uniform3fv(u.uTint, WHITE); gl.uniform1f(u.uEmissive, 0);
    decalDisc(p.x * S, p.y * S, 0.4, 0.016, [0, 0, 0], 0.4, 12);

    // held grains orbit the Blank as little spinning tokens
    const held = p.slots.filter(Boolean);
    held.forEach((g, i) => {
      const a = t * 1.5 + i * (TAU / Math.max(1, held.length));
      const gx = p.x * S + Math.cos(a) * 0.62;
      const gz = p.y * S + Math.sin(a) * 0.62;
      const gy = 0.72 + Math.sin(t * 3 + i) * 0.05;
      const bright = g.soured ? 0.35 : (g.fresh < 0.25 ? 1.6 + Math.sin(t * 18) * 0.6 : 1);
      drawGlyphToken(g.id, gx, gy, gz, 0.19, t, bright);
      sprite(gx, gy, gz, 0.42, rgb(vcol(g.id)), g.soured ? 0.06 : 0.16);
    });
  }

  // 6. shots — a small solid core with a drawn-out streak of light behind it.
  //
  // In first person a projectile is born at the camera, so its glow would fill
  // the lens on the frame it spawns. Everything the player fires therefore fades
  // in over the first metre, which is also just how a muzzle works.
  const shotMesh = meshes.get('shot');
  const fpsMode = cam.mode === 'fps';
  for (const s of G.shots) {
    const c = rgb(s.col);
    const sx = s.x * S, sz = s.y * S;
    let near = 1;
    if (fpsMode && s.owner === 'player') {
      const d = Math.hypot(sx - cam.eye[0], sz - cam.eye[2]);
      near = clamp((d - 0.4) / 0.85, 0, 1);
      if (near <= 0.02) continue;
    }
    const len = s.long ? 2.6 : 1.15;
    const ang = Math.atan2(s.vx, s.vy);
    const sr = s.r * S * 0.72 * (0.45 + near * 0.55);
    m4.trs(MODEL_M, sx, 0.45, sz, ang, sr, sr, sr * len);
    gl.uniformMatrix4fv(u.uModel, false, MODEL_M);
    gl.uniform3fv(u.uTint, c);
    gl.uniform1f(u.uEmissive, 0.92);
    GL.bind(shotMesh); GL.draw(shotMesh);
    const tl = s.long ? 0.055 : 0.03;
    beam(sx, 0.45, sz,
      (s.x - s.vx * tl) * S, 0.45, (s.y - s.vy * tl) * S, s.r * S * 0.4, c, 0.4 * near);
    sprite(sx, 0.45, sz, s.r * S * 1.5, c, 0.3 * near);
    decalDisc(sx, sz, s.r * S * 1.4, 0.011, [0, 0, 0], 0.18 * near, 8);
  }
  gl.uniform3fv(u.uTint, WHITE); gl.uniform1f(u.uEmissive, 0);

  // pickups
  for (const pk of G.pickups) {
    const y = 0.55 + Math.sin(t * 3 + pk.x) * 0.08;
    const blink = pk.life < 3 ? 0.35 + Math.abs(Math.sin(pk.life * 8)) * 0.65 : 1;
    drawGlyphToken(pk.virtue, pk.x * S, y, pk.y * S, 0.24, t, 1.3 * blink);
    sprite(pk.x * S, y, pk.y * S, 0.7, rgb(vcol(pk.virtue)), 0.22 * blink);
    decalDisc(pk.x * S, pk.y * S, 0.34, 0.013, rgb(vcol(pk.virtue)), 0.2 * blink, 10);
  }

  // the Vault lock
  if (room.lock) {
    const l = room.lock;
    const c = rgb(vcol(l.virtue));
    if (!l.open) {
      drawGlyphToken(l.virtue, l.x * S, 0.8 + Math.sin(t * 2) * 0.08, l.y * S, 0.4, t, 1.3);
      decalRing(l.x * S, l.y * S, 1.1 + Math.sin(t * 2) * 0.06, 0.06, 0.02, c, 0.7);
    }
    decalRing(l.x * S, l.y * S, 0.75, 0.05, 0.02, l.open ? [0.4, 0.4, 0.4] : c, 0.5);
  }

  flushOutlines();

  // 7. effects that live on the ground
  for (const z of G.zones) {
    const k = clamp(z.life / z.max, 0, 1);
    const r = (z.cur ?? z.r) * S;
    const c = rgb(z.col);
    if (z.maxR <= 14) {
      decalDisc(z.x * S, z.y * S, r * 1.1, 0.022, c, 0.5 * k + 0.15);
      sprite(z.x * S, 0.14, z.y * S, r * 1.6, c, 0.22 * k);
    } else if (z.ground) {
      decalDisc(z.x * S, z.y * S, r, 0.02, c, 0.2 * k + 0.08);
      decalRing(z.x * S, z.y * S, r, 0.06, 0.024, c, 0.5 * k);
    } else {
      decalRing(z.x * S, z.y * S, r, 0.09 + k * 0.06, 0.026, c, 0.6 * k + 0.15);
      // A burst has height. One enormous quad reads as a wall of colour from
      // inside it, so the wavefront is a ring of soft puffs instead.
      const n = r > 1.6 ? 10 : 4;
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + z.x;
        sprite(z.x * S + Math.cos(a) * r * 0.92, 0.34 + Math.sin(i * 2.3) * 0.16,
          z.y * S + Math.sin(a) * r * 0.92, Math.min(1.1, r * 0.42), c, 0.3 * k);
      }
      sprite(z.x * S, 0.4, z.y * S, Math.min(1.3, r * 0.5), c, 0.22 * k);
    }
    if (z.owner === 'enemy') decalRing(z.x * S, z.y * S, r * 0.94, 0.03, 0.028, [1, 1, 1], 0.3 * k);
  }

  // the exit
  if (room.exit) {
    for (let i = 0; i < 3; i++) {
      const rr = 0.6 + i * 0.4 + Math.sin(t * 2 + i) * 0.12;
      decalRing(room.exit.x * S, room.exit.y * S, rr, 0.05, 0.03, [0.93, 0.9, 0.84], 0.6 - i * 0.15);
    }
    for (let i = 0; i < 6; i++) {
      const ph = (t * 0.5 + i / 6) % 1;
      sprite(room.exit.x * S + Math.cos(i * 2.1) * 0.4, ph * 2.4, room.exit.y * S + Math.sin(i * 2.1) * 0.4,
        0.22 * (1 - ph), [0.93, 0.9, 0.84], 0.5 * (1 - ph));
    }
  }

  // the vain tide — a shallow sheet with a bright leading edge
  if (G.pressure.kind === 'tide' && G.pressure.tideLine != null) {
    const line = G.pressure.tideLine * S;
    decalQuad(0, line, ROOM_W * S, ROOM_H * S, 0.06, mix3(rgb(pal.accent), deep, 0.55), 0.30);
    for (let i = 0; i < 30; i++) {
      const x = (i + 0.5) / 30 * ROOM_W * S;
      sprite(x, 0.1, line + Math.sin(x * 1.6 + t * 2) * 0.1, 0.16, rgb(pal.accent), 0.35);
    }
  }

  // Beams leave the hand in first person and the body in third.
  const O = ORIGIN;
  if (p) {
    if (cam.mode === 'fps') handPoint(O);
    else { O[0] = p.x * S; O[1] = 0.55; O[2] = p.y * S; }
  }

  // the Draw beam
  if (p && p.drawing) {
    const tp = drawTargetPoint(p.drawing);
    const v = p.drawVirtueOf(p.drawing);
    const c = rgb(vcol(v));
    const k = p.drawing.t / p.drawing.need;
    beam(O[0], O[1], O[2], tp[0], tp[1], tp[2], 0.03 + k * 0.045, c, 0.5 + k * 0.5);
    // grains streaming up the beam toward the Blank
    for (let i = 0; i < 6; i++) {
      const f = ((t * 1.6 + i / 6) % 1);
      sprite(tp[0] + (O[0] - tp[0]) * f, tp[1] + (O[1] - tp[1]) * f, tp[2] + (O[2] - tp[2]) * f,
        0.06 + 0.05 * (1 - f), c, 0.85);
    }
    decalRing(tp[0], tp[2], 0.55, 0.05, 0.026, c, 0.5 + k * 0.5);
  }
  // the Ray braid
  if (p && p.ray) {
    const r = p.ray;
    const k = Math.max(0, r.life / 0.42);
    beam(O[0], O[1], O[2], r.x2 * S, 0.5, r.y2 * S, 0.12 * k, rgb(r.col), 0.9 * k);
    beam(O[0], O[1], O[2], r.x2 * S, 0.5, r.y2 * S, 0.04 * k, [1, 1, 1], 0.9 * k);
  }
  // Snare tether
  if (p && p.tether) {
    beam(O[0], O[1], O[2], p.tether.x * S, 0.5, p.tether.y * S, 0.03, rgb(vcol('bind')), 0.6);
  }
  // boss-specific world art: the burning thread
  const boss = G.boss;
  if (boss && !boss.dead && boss.type === 'warpweft' && boss.threadCut <= 0) {
    beam(boss.x * S, 0.9, boss.y * S, boss.twin.x * S, 0.9, boss.twin.y * S, 0.06, rgb(vcol('ember')), 0.95);
    m4.trs(MODEL_M, boss.twin.x * S, 0, boss.twin.y * S, t * 3, 1, 1, 1);
  }
  if (boss && !boss.dead && boss.type === 'warpweft') {
    // the twin is a second body, drawn with the same model
    GL.use(progMain);
    drawParts('warpweft', boss.twin, t, { tint: WHITE });
    flushOutlines();
  }
  if (boss && !boss.dead && boss.type === 'wader') {
    for (const l of boss.legs) {
      if (l.dead) continue;
      beam(boss.x * S, 3.2, boss.y * S, l.x * S, 1.6, l.y * S, 0.09, [0.72, 0.68, 0.56], 0.85);
    }
  }
  if (boss && !boss.dead && boss.type === 'assay' && boss.stamp) {
    const k = 1 - boss.stamp.t / 1.1;
    decalRing(boss.stamp.x * S, boss.stamp.y * S, 96 * S * (1.4 - k * 0.4), 0.08, 0.03, rgb(vcol('voidv')), 0.4 + k * 0.5);
  }

  // particles
  P.each((px, py, size, col, a) => {
    sprite(px * S, 0.35, py * S, size * S * 1.5, rgb(col), a * 0.7);
  });

  // --- flush the batches ---------------------------------------------------
  GL.use(progSprite);
  gl.uniformMatrix4fv(progSprite.u.uViewProj, false, cam.viewProj);
  GL.depthWrite(false);
  GL.cull('none');

  if (decalN) {
    GL.blend('alpha');
    GL.updateMesh(decalMesh, decalBuf.subarray(0, decalN * 9), decalN);
    GL.bind(decalMesh); GL.draw(decalMesh);
  }
  if (spriteN) {
    GL.blend(Settings.get('flash') > 0.05 ? 'add' : 'alpha');
    GL.updateMesh(spriteMesh, spriteBuf.subarray(0, spriteN * 9), spriteN);
    GL.bind(spriteMesh); GL.draw(spriteMesh);
  }
  GL.depthWrite(true);
  GL.cull('back');
  GL.blend('off');
}

// ---------------------------------------------------------------------------
// The 2D bits that belong to entities: health bars and floating numbers.
// ---------------------------------------------------------------------------
export function overlay(ctx) {
  if (!G.room) return;
  for (const e of G.enemies) {
    if (e.dead || e.immune || e.isBoss || e.hp >= e.hpMax) continue;
    const s = worldToScreen(e.x, e.y, e.r * S * 2.6 + 0.35);
    if (s.behind) continue;
    const w = 26;
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fillRect(s.x - w / 2, s.y, w, 3);
    ctx.fillStyle = e.hollow ? '#8d8779' : '#ece4d3';
    ctx.fillRect(s.x - w / 2, s.y, w * Math.max(0, e.hp / e.hpMax), 3);
  }
  P.drawTextProjected(ctx, worldToScreen);
}

/** Title screen and menus: keep the GL surface quiet behind the overlay. */
export function clearOnly() {
  if (!isReady()) return;
  GL.viewport(VIEW_W, VIEW_H);
  GL.clear(0.03, 0.03, 0.04);
}

export function dispose() {
  for (const m of meshes.values()) GL.destroy(m);
  meshes.clear();
  GL.destroy(roomMesh); GL.destroy(glowMesh);
  roomMesh = glowMesh = null;
  tileCopy = null;
  ready = false;
}
export function invalidate() { tileCopy = null; }

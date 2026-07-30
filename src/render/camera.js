// Camera. Owns the follow logic, screen shake and flashes for *both*
// presentations: the 3D diorama and the flat 2D fallback.
//
// The simulation is 2D throughout — (x, y) in pixels. The 3D view maps that to
// (x/TS, 0, y/TS) world units, so nothing outside this file has to know which
// renderer is running. `screenToWorld` still hands back simulation pixels (in
// 3D it casts a ray onto the ground plane), which is what keeps mouse aiming,
// the HUD and the 2D renderer working unchanged.

import { clamp, damp } from '../core/math.js';
import * as Settings from '../core/settings.js';
import { ROOM_W, ROOM_H, TS } from '../world/gen.js';
import { m4 } from '../gl/glmath.js';

export const VIEW_W = 960;
export const VIEW_H = 540;
export const S = 1 / TS;             // pixels → world units

export const cam = {
  x: ROOM_W / 2, y: ROOM_H / 2,
  tx: 0, ty: 0,
  shake: 0, shakeX: 0, shakeY: 0,
  zoom: 1, zoomT: 1,
  flash: 0, flashColour: '#fff',

  // 3D
  mode: 'fps',
  pitch: 1.02,                       // diorama: radians above the horizon
  dist: 18,                          // diorama: world units from the focus point
  fov: 42 * Math.PI / 180,
  eye: new Float32Array(3),
  view: m4.create(),
  proj: m4.create(),
  viewProj: m4.create(),
  invViewProj: m4.create(),

  // first person
  yaw: 0,                            // == player.aim; kept here for the matrices
  look: 0,                           // vertical look, radians, + is up
  eyeH: 0.92,                        // world units off the floor
  bob: 0,                            // head bob phase
  bobAmt: 0,
  roll: 0,
  fovFps: 74 * Math.PI / 180,
  dir: new Float32Array(3),
};

export const is3D = () => cam.mode === '3d' || cam.mode === 'fps';
export const isFPS = () => cam.mode === 'fps' && !cine.active;
export function setMode(m) { cam.mode = m; }

/**
 * Cinematic override. While a cutscene owns the camera it sets an explicit eye
 * and target every frame and everything else — follow, shake, bob, clamping —
 * stands down. `isFPS()` reports false so the crosshair, viewmodel and player
 * body all switch off without any of them knowing what a cutscene is.
 */
export const cine = { active: false, eye: [0, 0, 0], target: [0, 0, 0], fov: 50 * Math.PI / 180 };

export function beginCine() { cine.active = true; }
export function endCine() { cine.active = false; rebuild(); }
export function setCine(ex, ey, ez, tx, ty, tz, fovDeg) {
  cine.eye[0] = ex; cine.eye[1] = ey; cine.eye[2] = ez;
  cine.target[0] = tx; cine.target[1] = ty; cine.target[2] = tz;
  cine.fov = (fovDeg || 50) * Math.PI / 180;
  rebuildCine();
}
function rebuildCine() {
  cam.eye[0] = cine.eye[0]; cam.eye[1] = cine.eye[1]; cam.eye[2] = cine.eye[2];
  m4.lookAt(cam.view, cine.eye[0], cine.eye[1], cine.eye[2],
    cine.target[0], cine.target[1], cine.target[2], 0, 1, 0);
  m4.perspective(cam.proj, cine.fov, VIEW_W / VIEW_H, 0.05, 260);
  m4.multiply(cam.viewProj, cam.proj, cam.view);
  m4.invert(cam.invViewProj, cam.viewProj);
}

export const LOOK_MIN = -1.15;
export const LOOK_MAX = 1.05;
export function addLook(d) { cam.look = clamp(cam.look + d, LOOK_MIN, LOOK_MAX); }

export function follow(px, py, ax, ay, dt) {
  if (cine.active) { cam.flash = Math.max(0, cam.flash - dt * 3.4); rebuildCine(); return; }
  if (cam.mode === 'fps') return followFPS(px, py, dt);
  // Lead the camera toward where the player is aiming; small, but it makes
  // long-range Draws readable without a separate free-look control.
  const lead = cam.mode === '3d' ? 0.28 / cam.zoom : 0.18;
  cam.tx = px + clamp((ax - px) * lead, -190 / cam.zoom, 190 / cam.zoom);
  cam.ty = py + clamp((ay - py) * lead, -140 / cam.zoom, 140 / cam.zoom);
  cam.x = damp(cam.x, cam.tx, 7, dt);
  cam.y = damp(cam.y, cam.ty, 7, dt);
  cam.zoom = damp(cam.zoom, cam.zoomT, 5, dt);

  if (cam.mode === '3d') {
    // Keep the tray of the room inside frame; the margins are the visible
    // half-extents at the current pitch and distance.
    const hw = 250 / cam.zoom, hh = 120 / cam.zoom;
    cam.x = clamp(cam.x, hw, ROOM_W - hw);
    cam.y = clamp(cam.y, hh, ROOM_H - hh);
  } else {
    const hw = VIEW_W / (2 * cam.zoom), hh = VIEW_H / (2 * cam.zoom);
    cam.x = ROOM_W <= hw * 2 ? ROOM_W / 2 : clamp(cam.x, hw, ROOM_W - hw);
    cam.y = ROOM_H <= hh * 2 ? ROOM_H / 2 : clamp(cam.y, hh, ROOM_H - hh);
  }

  const amt = Settings.get('shake');
  cam.shake = Math.max(0, cam.shake - dt * 26);
  const s = cam.shake * amt;
  cam.shakeX = (Math.random() * 2 - 1) * s;
  cam.shakeY = (Math.random() * 2 - 1) * s;
  cam.flash = Math.max(0, cam.flash - dt * 3.4);

  if (is3D()) rebuild();
}

/**
 * First person. The camera *is* the player: no follow, no clamping, no
 * lookahead. Shake becomes angular (a jolt of the head) rather than a slide of
 * the world, which is the only version of it that does not induce nausea from
 * inside the character.
 */
function followFPS(px, py, dt) {
  cam.x = px; cam.y = py;

  const amt = Settings.get('shake');
  cam.shake = Math.max(0, cam.shake - dt * 26);
  const s = cam.shake * amt * 0.006;
  cam.shakeX = (Math.random() * 2 - 1) * s;
  cam.shakeY = (Math.random() * 2 - 1) * s;
  cam.roll += ((Math.random() * 2 - 1) * s * 0.7 - cam.roll) * Math.min(1, dt * 12);
  cam.flash = Math.max(0, cam.flash - dt * 3.4);

  rebuildFPS();
}

export function headBob(speed, dt) {
  cam.bob += dt * speed * 0.055;
  cam.bobAmt = damp(cam.bobAmt, speed > 20 ? 1 : 0, 8, dt);
}

function rebuildFPS() {
  const yaw = cam.yaw + cam.shakeX;
  const look = clamp(cam.look + cam.shakeY, LOOK_MIN - 0.2, LOOK_MAX + 0.2);
  const cp = Math.cos(look), sp = Math.sin(look);
  cam.dir[0] = Math.cos(yaw) * cp;
  cam.dir[1] = sp;
  cam.dir[2] = Math.sin(yaw) * cp;

  const bobY = Math.sin(cam.bob * 2) * 0.022 * cam.bobAmt;
  const bobX = Math.cos(cam.bob) * 0.016 * cam.bobAmt;
  const ex = cam.x * S - Math.sin(yaw) * bobX;
  const ey = cam.eyeH + bobY;
  const ez = cam.y * S + Math.cos(yaw) * bobX;
  cam.eye[0] = ex; cam.eye[1] = ey; cam.eye[2] = ez;

  const r = cam.roll + bobX * 0.5;
  m4.lookAt(cam.view, ex, ey, ez,
    ex + cam.dir[0], ey + cam.dir[1], ez + cam.dir[2],
    Math.sin(r), Math.cos(r), 0);
  m4.perspective(cam.proj, cam.fovFps, VIEW_W / VIEW_H, 0.04, 220);
  m4.multiply(cam.viewProj, cam.proj, cam.view);
  m4.invert(cam.invViewProj, cam.viewProj);
}

/** Origin and direction of the crosshair ray, in world units. */
export function crosshairRay() {
  return {
    ox: cam.eye[0], oy: cam.eye[1], oz: cam.eye[2],
    dx: cam.dir[0], dy: cam.dir[1], dz: cam.dir[2],
  };
}

/** Recompute the view/projection pair. Cheap; called once per frame. */
export function rebuild() {
  if (cine.active) { rebuildCine(); return; }
  if (cam.mode === 'fps') { rebuildFPS(); return; }
  const fx = (cam.x + cam.shakeX) * S;
  const fz = (cam.y + cam.shakeY) * S;
  const d = cam.dist / cam.zoom;
  const ey = Math.sin(cam.pitch) * d;
  const ez = Math.cos(cam.pitch) * d;
  cam.eye[0] = fx;
  cam.eye[1] = ey;
  cam.eye[2] = fz + ez;
  m4.lookAt(cam.view, cam.eye[0], cam.eye[1], cam.eye[2], fx, 0, fz, 0, 1, 0);
  m4.perspective(cam.proj, cam.fov, VIEW_W / VIEW_H, 0.4, 220);
  m4.multiply(cam.viewProj, cam.proj, cam.view);
  m4.invert(cam.invViewProj, cam.viewProj);
}

export function shake(amount) { cam.shake = Math.min(22, cam.shake + amount); }
export function flash(colour = '#fff', amount = 0.5) {
  const k = Settings.get('flash');
  if (k <= 0.01) return;
  cam.flashColour = colour;
  cam.flash = Math.min(1, cam.flash + amount * k);
}
export function snap(x, y) {
  cam.x = x; cam.y = y;
  if (is3D()) rebuild();
}
export function setZoom(z) { cam.zoomT = z; }

/** 2D-only: apply the flat camera transform to a 2D context. */
export function apply(ctx) {
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x + cam.shakeX, -cam.y + cam.shakeY);
}

const TMP4 = new Float32Array(4);

/** Screen pixel → simulation pixel. In 3D this is a ray/ground-plane hit. */
export function screenToWorld(sx, sy) {
  if (cam.mode === '2d') {
    return {
      x: (sx - VIEW_W / 2) / cam.zoom + cam.x - cam.shakeX,
      y: (sy - VIEW_H / 2) / cam.zoom + cam.y - cam.shakeY,
    };
  }
  const ndcX = (sx / VIEW_W) * 2 - 1;
  const ndcY = 1 - (sy / VIEW_H) * 2;
  m4.transformPoint(TMP4, cam.invViewProj, ndcX, ndcY, 1);
  const fx = TMP4[0], fy = TMP4[1], fz = TMP4[2];
  const ox = cam.eye[0], oy = cam.eye[1], oz = cam.eye[2];
  const dy = fy - oy;
  // Parallel to the ground (or pointing at the sky): fall back to straight down.
  const t = Math.abs(dy) < 1e-5 ? 1e5 : -oy / dy;
  if (t < 0) return { x: cam.x, y: cam.y };
  return { x: (ox + (fx - ox) * t) / S, y: (oz + (fz - oz) * t) / S };
}

/** Simulation pixel → screen pixel. `h` is height above the floor, in units. */
export function worldToScreen(wx, wy, h = 0.45) {
  if (cam.mode === '2d') {
    return {
      x: (wx - cam.x + cam.shakeX) * cam.zoom + VIEW_W / 2,
      y: (wy - cam.y + cam.shakeY) * cam.zoom + VIEW_H / 2,
    };
  }
  m4.transformPoint(TMP4, cam.viewProj, wx * S, h, wy * S);
  return {
    x: (TMP4[0] * 0.5 + 0.5) * VIEW_W,
    y: (1 - (TMP4[1] * 0.5 + 0.5)) * VIEW_H,
    behind: TMP4[3] <= 0,
  };
}

export function visible(wx, wy, pad = 64) {
  const s = worldToScreen(wx, wy);
  if (s.behind) return false;
  return s.x > -pad && s.y > -pad && s.x < VIEW_W + pad && s.y < VIEW_H + pad;
}

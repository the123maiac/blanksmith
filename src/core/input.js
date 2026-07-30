// Unified input: keyboard, mouse, gamepad and touch all resolve to the same
// six actions. Nothing downstream ever asks "was that a key or a stick?".

import * as Settings from './settings.js';
import { clamp } from './math.js';

export const ACTIONS = ['up', 'down', 'left', 'right', 'draw', 'braid', 'vent', 'swap', 'set', 'pause'];

const LAYOUTS = {
  wasd: { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'] },
  arrows: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'] },
  esdf: { up: ['KeyE'], down: ['KeyD'], left: ['KeyS'], right: ['KeyF'] },
  onehand: { up: ['KeyW', 'KeyE'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'] },
};
const COMMON = {
  vent: ['Space'], swap: ['KeyQ'], pause: ['Escape', 'KeyP'],
  braid: ['KeyR'], draw: ['KeyF'], set: ['ShiftLeft', 'ShiftRight'],
};

const held = new Set();       // action names currently down
const prev = new Set();
const rawKeys = new Set();

export const mouse = { x: 480, y: 270, wx: 0, wy: 0, nx: 0, ny: 0, inside: false };
let canvas = null;
let locked = false;
let lockDenied = false;
let lookDX = 0, lookDY = 0;          // pointer-locked deltas
let freeDX = 0, freeDY = 0;          // unlocked deltas, from client coordinates
let lastCX = null, lastCY = null;
let steerActive = false;
export const isSteering = () => steerActive;
export const STEER_DEAD = 0.34;

/** Is this normalised cursor position in the rate-control margin? */
function inSteerZone(nx, ny) {
  if (locked) return false;
  if (Settings.get('edgeTurn') <= 0) return false;
  return Math.abs(nx) > STEER_DEAD || Math.abs(ny) > STEER_DEAD;
}
let unlockHandler = null;
const emitUnlock = () => unlockHandler && unlockHandler();
let setToggle = false;
let drawToggle = false;
let gamepadIdx = null;
let lastDevice = 'keyboard';
const touch = { move: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, active: false, buttons: new Set() };

const ARROW_LOOK = {
  ArrowLeft: 'lookL', ArrowRight: 'lookR', ArrowUp: 'lookU', ArrowDown: 'lookD',
};

function keyActions(code) {
  const layoutName = Settings.get('keyLayout');
  const layout = LAYOUTS[layoutName] || LAYOUTS.wasd;
  // In first person under the default layout the arrows are redundant with
  // WASD, so they become tank-style turning — a mouse-free way to look around.
  if (Settings.get('renderer') === 'fps' && layoutName === 'wasd' && ARROW_LOOK[code]) {
    return [ARROW_LOOK[code]];
  }
  const out = [];
  for (const [a, keys] of Object.entries(layout)) if (keys.includes(code)) out.push(a);
  for (const [a, keys] of Object.entries(COMMON)) if (keys.includes(code)) out.push(a);
  return out;
}

export function init(cv) {
  canvas = cv;

  addEventListener('keydown', e => {
    if (e.repeat) return;
    lastDevice = 'keyboard';
    rawKeys.add(e.code);
    const acts = keyActions(e.code);
    if (acts.length) { for (const a of acts) held.add(a); }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ'].includes(e.code)
      && document.activeElement === document.body) e.preventDefault();
    if (e.code === 'KeyF' && Settings.get('autoSet') === 'toggle') setToggle = !setToggle;
  });
  addEventListener('keyup', e => {
    rawKeys.delete(e.code);
    for (const a of keyActions(e.code)) held.delete(a);
  });
  addEventListener('blur', () => { held.clear(); rawKeys.clear(); });

  cv.addEventListener('mousemove', e => {
    lastDevice = 'mouse';
    if (document.pointerLockElement === cv) {
      // Locked: the mouse is a look device, not a pointer.
      lookDX += e.movementX || 0;
      lookDY += e.movementY || 0;
      mouse.x = cv.width / 2; mouse.y = cv.height / 2;
      mouse.inside = true;
      return;
    }
    const r = cv.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (cv.width / r.width);
    mouse.y = (e.clientY - r.top) * (cv.height / r.height);
    const pnx = mouse.nx, pny = mouse.ny;
    mouse.nx = (mouse.x / cv.width) * 2 - 1;
    mouse.ny = (mouse.y / cv.height) * 2 - 1;
    mouse.inside = true;
    // Unlocked look: raw client-space movement. Pointer lock is unavailable in
    // a lot of places the game legitimately runs (embedded panels, iframes
    // without the permission), and "you cannot turn around" is not an
    // acceptable outcome in any of them.
    //
    // A movement only counts as 1:1 aiming if BOTH ends of it are inside the
    // dead zone. Anything that touches the steering margin contributes no
    // delta at all — otherwise pulling the cursor back out of the margin would
    // unwind precisely the rotation the margin had just earned.
    if (lastCX !== null && !inSteerZone(pnx, pny) && !inSteerZone(mouse.nx, mouse.ny)) {
      // Scaled into the 960×540 virtual screen, not raw CSS pixels: otherwise
      // the same hand movement turns you three times as far in a narrow embedded
      // panel as it does full-screen.
      const kx = cv.width / Math.max(1, r.width);
      const ky = cv.height / Math.max(1, r.height);
      freeDX += (e.clientX - lastCX) * kx;
      freeDY += (e.clientY - lastCY) * ky;
    }
    lastCX = e.clientX; lastCY = e.clientY;
  });
  cv.addEventListener('mouseenter', e => { lastCX = e.clientX; lastCY = e.clientY; });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === cv;
    lookDX = lookDY = 0;
    if (!locked) emitUnlock();
  });
  document.addEventListener('pointerlockerror', () => { locked = false; });
  cv.addEventListener('mouseleave', () => { mouse.inside = false; });
  cv.addEventListener('mousedown', e => {
    lastDevice = 'mouse';
    if (e.button === 0) {
      if (Settings.get('holdDraw') === 'toggle') { drawToggle = !drawToggle; }
      else held.add('draw');
    }
    if (e.button === 2) held.add('braid');
    e.preventDefault();
  });
  addEventListener('mouseup', e => {
    if (e.button === 0 && Settings.get('holdDraw') !== 'toggle') held.delete('draw');
    if (e.button === 2) held.delete('braid');
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => e.preventDefault(), { passive: false });

  addEventListener('gamepadconnected', e => { gamepadIdx = e.gamepad.index; });
  addEventListener('gamepaddisconnected', () => { gamepadIdx = null; });

  // iOS: kill the gestures that would otherwise fight the game — pinch zoom,
  // double-tap zoom, and rubber-band scrolling. Menu scroll panes are exempt,
  // because those genuinely do need to scroll.
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(ev, e => e.preventDefault(), { passive: false });
  }
  document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', e => {
    if (e.target?.closest?.('.scroll, .cards, .menu')) return;
    e.preventDefault();
  }, { passive: false });

  initTouch();
}

// --- touch ------------------------------------------------------------------
//
// Phone and tablet layout, built for a first-person game rather than the
// top-down one this started as:
//
//   left half   a *floating* movement stick that appears wherever your thumb
//               lands, so you never have to find a fixed pad by feel
//   right half  drag to look, one-to-one, exactly like every mobile shooter
//   buttons     drawn on top; a touch that starts on one belongs to it
//
// iOS is the target: there is no pointer lock on iPhone at all, so touch is not
// a fallback here, it is the primary input and is treated as such.
export const touchLook = { dx: 0, dy: 0 };
let stickEl = null, knobEl = null;
let moveId = null, moveOX = 0, moveOY = 0;
let lookId = null, lookLX = 0, lookLY = 0;
const btnTouches = new Map();          // touch identifier -> button element

const STICK_MAX = () => Math.min(85, Math.min(innerWidth, innerHeight) * 0.17);

/**
 * Re-evaluate whether the touch layer should be showing. Called at boot and
 * whenever the setting changes — the listeners below are bound exactly once, so
 * this is safe to call as often as you like.
 */
export function refreshTouch() {
  const wrap = document.getElementById('touch');
  if (!wrap) return;
  const mode = Settings.get('touch');
  const coarse = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const wants = mode === 'on' || (mode === 'auto' && coarse);
  touch.active = wants;
  wrap.hidden = !wants;
  document.body.classList.toggle('touch-on', wants);
  if (!wants) setMenuOpen(false);
}

let touchBound = false;
function initTouch() {
  const wrap = document.getElementById('touch');
  if (!wrap) return;
  refreshTouch();
  if (touchBound) return;
  touchBound = true;

  stickEl = document.getElementById('stick-move');
  knobEl = stickEl?.querySelector('.knob');

  const showStick = (x, y) => {
    if (!stickEl) return;
    stickEl.hidden = false;
    stickEl.style.left = `${x}px`;
    stickEl.style.top = `${y}px`;
    if (knobEl) knobEl.style.transform = 'translate(-50%,-50%)';
  };
  const hideStick = () => {
    if (stickEl) stickEl.hidden = true;
    touch.move.x = 0; touch.move.y = 0;
  };

  wrap.addEventListener('touchstart', e => {
    for (const t of e.changedTouches) {
      const btn = t.target?.closest?.('.tbtn');
      if (btn) {
        btnTouches.set(t.identifier, btn);
        btn.classList.add('down');
        const act = btn.dataset.act;
        if (act === 'pause') touch.buttons.add('pause');
        else touch.buttons.add(act);
        continue;
      }
      // Which half? Left drives movement, right drives look.
      if (t.clientX < innerWidth * 0.5) {
        if (moveId !== null) continue;
        moveId = t.identifier; moveOX = t.clientX; moveOY = t.clientY;
        showStick(t.clientX, t.clientY);
      } else {
        if (lookId !== null) continue;
        lookId = t.identifier; lookLX = t.clientX; lookLY = t.clientY;
      }
    }
    e.preventDefault();
  }, { passive: false });

  wrap.addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) {
        const max = STICK_MAX();
        let dx = t.clientX - moveOX, dy = t.clientY - moveOY;
        const m = Math.hypot(dx, dy);
        if (m > max) { dx = dx / m * max; dy = dy / m * max; }
        touch.move.x = dx / max;
        touch.move.y = dy / max;
        if (knobEl) knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      } else if (t.identifier === lookId) {
        touchLook.dx += t.clientX - lookLX;
        touchLook.dy += t.clientY - lookLY;
        lookLX = t.clientX; lookLY = t.clientY;
      }
    }
    e.preventDefault();
  }, { passive: false });

  const endTouch = e => {
    for (const t of e.changedTouches) {
      const btn = btnTouches.get(t.identifier);
      if (btn) {
        btn.classList.remove('down');
        touch.buttons.delete(btn.dataset.act);
        btnTouches.delete(t.identifier);
        continue;
      }
      if (t.identifier === moveId) { moveId = null; hideStick(); }
      if (t.identifier === lookId) lookId = null;
    }
  };
  wrap.addEventListener('touchend', endTouch);
  wrap.addEventListener('touchcancel', endTouch);
}

/** Menus must be tappable, so the touch layer stands down while one is open. */
export function setMenuOpen(open) {
  document.body.classList.toggle('menu-open', !!open);
  if (open) {
    moveId = lookId = null;
    touch.move.x = touch.move.y = 0;
    touch.buttons.clear();
    for (const b of btnTouches.values()) b.classList.remove('down');
    btnTouches.clear();
    if (stickEl) stickEl.hidden = true;
  }
}

// --- per-frame --------------------------------------------------------------
const pad = { lx: 0, ly: 0, rx: 0, ry: 0, buttons: new Set() };

function pollGamepad() {
  pad.buttons.clear();
  if (gamepadIdx == null || !navigator.getGamepads) return;
  const gp = navigator.getGamepads()[gamepadIdx];
  if (!gp) return;
  const dz = Settings.get('gamepadDead');
  const ax = v => Math.abs(v) < dz ? 0 : (v - Math.sign(v) * dz) / (1 - dz);
  pad.lx = ax(gp.axes[0] || 0); pad.ly = ax(gp.axes[1] || 0);
  pad.rx = ax(gp.axes[2] || 0); pad.ry = ax(gp.axes[3] || 0);
  if (pad.lx || pad.ly || pad.rx || pad.ry) lastDevice = 'gamepad';
  const B = gp.buttons;
  const press = (i, act) => { if (B[i]?.pressed) { pad.buttons.add(act); lastDevice = 'gamepad'; } };
  press(7, 'draw');    // RT
  press(5, 'braid');   // RB
  press(0, 'vent');    // A
  press(2, 'swap');    // X
  press(6, 'set');     // LT
  press(9, 'pause');   // start
  // dpad
  if (B[12]?.pressed) pad.ly = -1;
  if (B[13]?.pressed) pad.ly = 1;
  if (B[14]?.pressed) pad.lx = -1;
  if (B[15]?.pressed) pad.lx = 1;
}

export function beginFrame() {
  prev.clear();
  for (const a of held) prev.add(a);
  pollGamepad();
}
export function endFrame() { /* reserved */ }

function actionDown(a) {
  if (held.has(a)) return true;
  if (pad.buttons.has(a)) return true;
  if (touch.buttons.has(a)) return true;
  if (a === 'draw' && Settings.get('holdDraw') === 'toggle' && drawToggle) return true;
  if (a === 'set' && Settings.get('autoSet') === 'toggle' && setToggle) return true;
  return false;
}

const wasDown = new Set();
export function down(a) { return actionDown(a); }
export function pressed(a) {
  const now = actionDown(a);
  const was = wasDown.has(a);
  if (now) wasDown.add(a); else wasDown.delete(a);
  return now && !was;
}
export function key(code) { return rawKeys.has(code); }

/** Did anything at all just go down? Used to skip cutscenes. */
export function anyPressed() {
  let any = false;
  for (const a of ACTIONS) if (pressed(a)) any = true;
  return any;
}
export const device = () => lastDevice;

/** Normalised movement vector, -1..1. */
export function moveVec() {
  let x = 0, y = 0;
  if (actionDown('left')) x -= 1;
  if (actionDown('right')) x += 1;
  if (actionDown('up')) y -= 1;
  if (actionDown('down')) y += 1;
  if (Math.abs(pad.lx) > Math.abs(x)) x = pad.lx;
  if (Math.abs(pad.ly) > Math.abs(y)) y = pad.ly;
  if (Math.abs(touch.move.x) > Math.abs(x)) x = touch.move.x;
  if (Math.abs(touch.move.y) > Math.abs(y)) y = touch.move.y;
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  return { x, y };
}

/**
 * Aim direction. Mouse aims at a point (returned as a target); stick and touch
 * aim as a direction. Callers get an angle either way.
 */
export function aimAngle(px, py) {
  if (Math.hypot(pad.rx, pad.ry) > 0.2) return Math.atan2(pad.ry, pad.rx);
  if (Math.hypot(touch.aim.x, touch.aim.y) > 0.2) return Math.atan2(touch.aim.y, touch.aim.x);
  return Math.atan2(mouse.wy - py, mouse.wx - px);
}
export const usingPointer = () => lastDevice === 'mouse';

// --- first-person look ------------------------------------------------------
export const isLocked = () => locked;
export function onUnlock(fn) { unlockHandler = fn; }

/**
 * Can we even ask? Embedded panels and iframes without `allow="pointer-lock"`
 * say no, and a request there fails silently — so we check first and fall back
 * to unlocked look rather than leaving the player unable to turn.
 */
export function lockAvailable() {
  if (!canvas || typeof canvas.requestPointerLock !== 'function') return false;
  if (lockDenied) return false;
  try {
    const fp = document.featurePolicy;
    if (fp && typeof fp.allowsFeature === 'function' && !fp.allowsFeature('pointer-lock')) return false;
  } catch { /* no feature policy API: assume yes and let the request decide */ }
  return true;
}

export function requestLook() {
  if (!canvas || locked || !lockAvailable()) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => { lockDenied = true; });
  } catch { lockDenied = true; }
}
export function releaseLook() {
  if (document.pointerLockElement) document.exitPointerLock?.();
}

/**
 * Accumulated look input since the last call, already in radians.
 * Mouse deltas are consumed; stick and touch input are rate-based and need `dt`.
 */
export function lookDelta(dt = 0) {
  const sens = Settings.get('sensitivity') * 0.0022;
  const inv = Settings.get('invertY') ? -1 : 1;
  let dx = lookDX * sens;
  let dy = lookDY * sens * inv;
  lookDX = 0; lookDY = 0;

  if (!locked) {
    // Unlocked look has two zones and they must never overlap.
    //
    // Inside the dead zone the mouse is a 1:1 aiming device, which is what an
    // FPS needs for precision. Once the cursor crosses into the margin it stops
    // being a position and becomes a *rate* — and crucially the 1:1 deltas are
    // discarded there, because otherwise dragging back out of the margin would
    // unwind exactly the rotation the margin just earned you, and the player
    // could never turn further than half a screen width.
    const edge = Settings.get('edgeTurn');
    const DEAD = STEER_DEAD;
    const ax = Math.abs(mouse.nx), ay = Math.abs(mouse.ny);
    const steering = mouse.inside && inSteerZone(mouse.nx, mouse.ny);

    dx += freeDX * sens;
    dy += freeDY * sens * inv;
    freeDX = 0; freeDY = 0;

    // The rate ramps in smoothly from the dead-zone boundary rather than
    // switching on at it, so drifting out of the centre feels like the view
    // simply keeps going instead of like crossing into a second control scheme.
    if (steering && dt > 0) {
      const ramp = v => {
        const k = (Math.abs(v) - DEAD) / (1 - DEAD);
        if (k <= 0) return 0;
        const s = k * k * (3 - 2 * Math.min(1, k));     // smoothstep
        return s * Math.sign(v);
      };
      dx += ramp(mouse.nx) * edge * 3.1 * dt;
      dy += ramp(mouse.ny) * edge * 1.5 * dt * inv;
    }
    steerActive = steering;
  }
  if (Math.abs(pad.rx) > 0.001 || Math.abs(pad.ry) > 0.001) {
    const gs = Settings.get('sensitivity') * 2.6 * dt;
    dx += pad.rx * gs;
    dy += pad.ry * gs * inv;
  }
  // Drag-to-look, scaled into the virtual screen so a swipe turns you the same
  // amount on a phone as on a tablet.
  if (touchLook.dx || touchLook.dy) {
    const k = canvas ? canvas.width / Math.max(1, canvas.getBoundingClientRect().width) : 1;
    const ts = Settings.get('sensitivity') * 0.0026 * k;
    dx += touchLook.dx * ts;
    dy += touchLook.dy * ts * inv;
    touchLook.dx = 0; touchLook.dy = 0;
  }
  if (dt > 0) {
    const ks = Settings.get('sensitivity') * 2.4 * dt;
    if (held.has('lookL')) dx -= ks;
    if (held.has('lookR')) dx += ks;
    if (held.has('lookU')) dy -= ks * inv;
    if (held.has('lookD')) dy += ks * inv;
  }
  return { dx, dy };
}
export function setWorldMouse(wx, wy) { mouse.wx = wx; mouse.wy = wy; }
export function clearToggles() { drawToggle = false; setToggle = false; }
export const dead = v => clamp(v, -1, 1);

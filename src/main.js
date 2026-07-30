// Bootstrap and the frame loop.
//
// Fixed 120 Hz simulation with an accumulator, rendered once per animation
// frame. Simulation and presentation are separated so that game speed (an
// accessibility option) and hitstop can scale time without touching physics
// constants, and so a slow machine drops frames rather than changing the game.

import * as Input from './core/input.js';
import * as Settings from './core/settings.js';
import { loadProfile, flush, profile, markDirty } from './core/save.js';
import { on } from './core/events.js';
import * as Audio from './audio/audio.js';
import * as Music from './audio/music.js';
import * as Sfx from './audio/sfx.js';
import * as Palette from './render/palette.js';
import * as Cam from './render/camera.js';
import * as P from './render/particles.js';
import * as Renderer from './render/renderer.js';
import * as Scene3D from './render/scene3d.js';
import * as Cinema from './render/cinema.js';
import * as Cutscene from './game/cutscene.js';
import * as HUD from './render/hud.js';
import * as Menus from './ui/menus.js';
import * as Run from './game/run.js';
import { G } from './game/state.js';
import { VIEW_W, VIEW_H } from './render/camera.js';

const canvas = document.getElementById('game');
const glCanvas = document.getElementById('gl');
const screen = document.getElementById('screen');
// The HUD canvas must be transparent when the 3D scene is showing through it.
const ctx = canvas.getContext('2d', { alpha: true });

const STEP = 1 / 120;
const MAX_STEPS = 6;
let acc = 0;
let last = performance.now();
let fps = 60, fpsAcc = 0, fpsN = 0;

let fsLatch = false;
let fitW = 0, fitH = 0;
function fit() {
  const w = Math.max(320, innerWidth), h = Math.max(240, innerHeight);
  if (w === fitW && h === fitH) return;
  fitW = w; fitH = h;
  const scale = Math.min(w / VIEW_W, h / VIEW_H);
  const cw = `${Math.floor(VIEW_W * scale)}px`, ch = `${Math.floor(VIEW_H * scale)}px`;
  screen.style.width = cw; screen.style.height = ch;
  canvas.style.width = cw; canvas.style.height = ch;
}

function boot() {
  loadProfile();
  Settings.load();
  Palette.refresh();
  initRenderer();
  Input.init(canvas);
  Run.install();
  installCodex();
  Menus.init();
  installPointerLock();
  fit();
  addEventListener('resize', fit);
  addEventListener('orientationchange', fit);

  // Audio may only start from a gesture; the first click or key does it.
  const kick = () => { Audio.start(); Music.init(); };
  addEventListener('pointerdown', kick, { once: true });
  addEventListener('keydown', kick, { once: true });

  requestAnimationFrame(frame);
}

function frame(now) {
  requestAnimationFrame(frame);
  fit();   // cheap no-op unless the window actually changed
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;              // tab was hidden; do not simulate the gap
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }

  Input.beginFrame();
  handleGlobalKeys();

  const speed = Settings.get('speed');
  if (G.mode === 'playing') {
    acc += dt * speed;
    let steps = 0;
    while (acc >= STEP && steps < MAX_STEPS) {
      stepSim(STEP);
      acc -= STEP;
      steps++;
    }
    if (steps === MAX_STEPS) acc = 0;    // give up on catching up
  } else {
    acc = 0;
    P.update(dt); P.updateText(dt);
  }

  render(dt);
  Input.endFrame();
}

function stepSim(dt) {
  const p = G.player;
  if (p) {
    const aim = Cam.screenToWorld(Input.mouse.x, Input.mouse.y);
    Input.setWorldMouse(aim.x, aim.y);
  }
  Run.update(dt);
  P.update(dt);
  P.updateText(dt);
  if (p) {
    let ax = p.x + Math.cos(p.aim) * 120, ay = p.y + Math.sin(p.aim) * 120;
    // While a boss is alive the camera splits its attention: you should never
    // have to guess where the thing killing you currently is.
    const b = G.boss;
    if (b && !b.dead) { ax = ax * 0.55 + b.x * 0.45; ay = ay * 0.55 + b.y * 0.45; }
    Cam.follow(p.x, p.y, ax, ay, dt);
  }
}

/**
 * Pick a presentation. 3D is the default; if the machine cannot give us a
 * WebGL context we fall back to the original flat renderer rather than showing
 * an error, and the setting is corrected so the menu tells the truth.
 */
let use3D = false;
function initRenderer() {
  const want = Settings.get('renderer');
  use3D = want !== '2d' && Scene3D.init(glCanvas);
  if (want !== '2d' && !use3D) {
    console.warn('[render] WebGL unavailable — falling back to the flat renderer.');
    Settings.set('renderer', '2d');
  }
  Cam.setMode(use3D ? want : '2d');
  document.body.classList.toggle('flat', !use3D);
  document.body.classList.toggle('fps', use3D && want === 'fps');
  applyCameraSettings();
}
function applyCameraSettings() {
  Cam.cam.pitch = Settings.get('camTilt');
  Cam.cam.dist = Settings.get('camDist');
  Cam.cam.fovFps = Settings.get('fov') * Math.PI / 180;
}

function render(dt) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  if (use3D) {
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    if (G.room && G.player) {
      Scene3D.render();
      if (!Cutscene.active()) Scene3D.overlay(ctx);
      Renderer.drawPost(ctx);
      if (Cutscene.active()) Cinema.draw(ctx);
      else if (G.mode === 'playing' || G.mode === 'paused') HUD.draw(ctx, fps);
    } else {
      Scene3D.clearOnly();
      drawTitleBackdrop(dt);
    }
    return;
  }

  ctx.fillStyle = '#07070b';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (G.room && G.player) {
    ctx.save();
    Cam.apply(ctx);
    Renderer.drawWorld(ctx);
    ctx.restore();
    Renderer.drawPost(ctx);
    if (G.mode === 'playing' || G.mode === 'paused') HUD.draw(ctx, fps);
  } else {
    drawTitleBackdrop(dt);
  }
}

// A quiet generative backdrop for the title screen: chalk motes drifting in ink.
let motes = null;
function drawTitleBackdrop() {
  if (!motes) {
    motes = Array.from({ length: 70 }, () => ({
      x: Math.random() * VIEW_W, y: Math.random() * VIEW_H,
      v: 4 + Math.random() * 14, s: 0.6 + Math.random() * 2.2, p: Math.random() * 6.28,
    }));
  }
  const t = performance.now() / 1000;
  ctx.fillStyle = '#0b0a10';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (const m of motes) {
    m.y -= m.v / 60;
    if (m.y < -4) { m.y = VIEW_H + 4; m.x = Math.random() * VIEW_W; }
    ctx.globalAlpha = 0.12 + Math.sin(t + m.p) * 0.08;
    ctx.fillStyle = '#ece4d3';
    ctx.fillRect(m.x + Math.sin(t * 0.4 + m.p) * 12, m.y, m.s, m.s);
  }
  ctx.globalAlpha = 1;
  Renderer.drawPost(ctx);
}

function pauseGame() {
  if (G.mode !== 'playing') return;
  G.mode = 'paused';
  Input.releaseLook();
  buildPauseBody();
  Menus.show('scr-pause', false);
  Run.snapshot();
}
function resumeGame() {
  if (G.mode !== 'paused') return;
  G.mode = 'playing';
  Menus.hideAll();
}

function handleGlobalKeys() {
  if (Input.key('KeyM') && !fsLatch) { fsLatch = true; toggleFullscreen(); }
  if (!Input.key('KeyM')) fsLatch = false;

  // Any input at all skips a cutscene, and that input is then consumed so the
  // skip cannot double as a Vent or a pause.
  if (Cutscene.active()) {
    if (Input.anyPressed()) Cutscene.skip();
    return;
  }
  if (!Input.pressed('pause')) return;
  if (G.mode === 'playing') {
    // In first person Escape is the browser's own pointer-lock exit; letting it
    // through and pausing from the unlock event keeps the two in step.
    if (Cam.isFPS() && Input.isLocked()) { Input.releaseLook(); return; }
    pauseGame();
  } else if (G.mode === 'paused') {
    resumeGame();
  }
}

/**
 * Pointer lock: entered by clicking into the world, exited by Escape.
 *
 * Where the host allows it the mouse is genuinely trapped — no cursor, no edge
 * of the screen, turn forever. Where it does not (embedded panels, iframes
 * without `allow="pointer-lock"`, and iOS Safari which has no pointer lock at
 * all) the unlocked look scheme takes over and this quietly does nothing.
 */
function installPointerLock() {
  Input.onUnlock(() => { if (G.mode === 'playing' && Cam.isFPS()) pauseGame(); });
  const grab = () => {
    if (G.mode !== 'playing' || !Cam.isFPS() || Input.isLocked()) return;
    Input.requestLook();
  };
  document.addEventListener('click', grab);
  // Some browsers drop the lock when the tab loses focus; take it back as soon
  // as the player interacts again rather than making them hunt for the prompt.
  document.addEventListener('pointerdown', grab);
  addEventListener('focus', () => setTimeout(grab, 60));
}

/**
 * Fullscreen is opt-in and separate: it makes the mouse trap feel like a real
 * game, and on iOS "Add to Home Screen" gets the same effect. Bound to F11's
 * sibling rather than taken automatically, because taking over someone's screen
 * uninvited is rude.
 */
export function toggleFullscreen() {
  const el = document.documentElement;
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
    } else {
      (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
    }
  } catch { /* not permitted here; the game plays windowed just fine */ }
}

function buildPauseBody() {
  const el = document.getElementById('pause-body');
  if (!el) return;
  const held = G.player.slots.filter(Boolean)
    .map(g => `${g.id} (${Math.round(g.fresh * 100)}% fresh, ${g.source})`).join(' · ') || 'nothing';
  el.innerHTML = `
    <p><b>Seed</b> ${G.seed} · <b>depth</b> ${G.regionIdx + 1}${G.reckoning ? ` · <b>Reckoning</b> ${G.reckoning}` : ''}</p>
    <p><b>Holding</b> ${held}</p>
    <h3>Marks taken</h3>
    ${G.marks.length ? G.marks.map(m => `<p><b>${m.name}</b> — ${m.text}</p>`).join('') : '<p>None.</p>'}
    <h3>This descent</h3>
    <p>${G.stats.virtuesDrawn || 0} virtues drawn · ${G.stats.braids || 0} braids · ${G.stats.kills || 0} unmade</p>`;
}

/** Anything you meet gets written into the Codex. */
function installCodex() {
  on('region:entered', ({ region }) => Menus.noteCodex(`region:${region.id}`));
  on('boss:spawned', ({ boss }) => Menus.noteCodex(`boss:${boss.type}`));
  on('room:entered', () => {
    for (const e of G.enemies) Menus.noteCodex(`enemy:${e.type}`);
  });
  on('enemy:killed', ({ enemy }) => Menus.noteCodex(`enemy:${enemy.type}`));
  on('player:braided', ({ braid }) => {
    if (braid && braid.named) Menus.noteCodex(`braid:${braid.key}`);
  });
  on('player:died', () => { Sfx.play('cinder'); Music.setIntensity(0); });
  on('settings:changed', ({ id }) => {
    if (id === 'palette' || id === 'glyphs' || id === '*') {
      Palette.refresh();
      Scene3D.invalidate();          // tile colours are baked into the room mesh
    }
    if (id?.startsWith('vol') || id === '*') Audio.applyVolumes();
    if (id === 'camTilt' || id === 'camDist' || id === 'fov' || id === '*') applyCameraSettings();
    if (id === 'touch' || id === '*') Input.refreshTouch();
    if (id === 'renderer' || id === '*') {
      const want = Settings.get('renderer');
      if (want !== '2d' && !Scene3D.isReady()) use3D = Scene3D.init(glCanvas);
      else use3D = want !== '2d' && Scene3D.isReady();
      Cam.setMode(use3D ? want : '2d');
      document.body.classList.toggle('flat', !use3D);
      document.body.classList.toggle('fps', use3D && want === 'fps');
      if (!Cam.isFPS()) Input.releaseLook();
      Scene3D.invalidate();
    }
  });
  addEventListener('pagehide', () => { flush(); });
}

// A deliberate debug surface: handy for testing, and the whole game is
// readable source anyway. Nothing in the game reads from it.
window.BLANKSMITH = {
  G, Run, Settings, Menus, Music, Palette, Cam, Renderer, HUD, Input, Cutscene, Cinema,
  /** One simulation step exactly as the main loop runs it. */
  step: (dt = 1 / 120) => stepSim(dt),
  canvas, ctx, version: '1.0.0',
  /** Force one frame outside the rAF loop (used by the test harness). */
  renderOnce: () => render(0),
};

boot();

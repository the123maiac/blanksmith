// A fixed pool. Nothing is allocated after startup, so long sessions do not
// build up garbage-collector stutter during a boss fight.

import { TAU } from '../core/math.js';
import * as Settings from '../core/settings.js';
import { alpha, drawGlyph } from './palette.js';

const MAX = 1400;
const P = new Array(MAX);
for (let i = 0; i < MAX; i++) {
  P[i] = { live: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, col: '#fff', kind: 0, rot: 0, spin: 0, glyph: null, drag: 0.9, grav: 0 };
}
let head = 0;

export const KIND = { DOT: 0, LINE: 1, RING: 2, GLYPH: 3, SMOKE: 4, SHARD: 5 };

function alloc() {
  for (let i = 0; i < MAX; i++) {
    const p = P[head]; head = (head + 1) % MAX;
    if (!p.live) return p;
  }
  return P[head];
}

export function spawn(o) {
  if (Math.random() > Settings.get('particles')) return null;
  const p = alloc();
  p.live = true;
  p.x = o.x; p.y = o.y;
  p.vx = o.vx || 0; p.vy = o.vy || 0;
  p.life = p.max = o.life || 0.5;
  p.size = o.size || 2;
  p.col = o.col || '#fff';
  p.kind = o.kind ?? KIND.DOT;
  p.rot = o.rot || 0; p.spin = o.spin || 0;
  p.glyph = o.glyph || null;
  p.drag = o.drag ?? 0.92;
  p.grav = o.grav || 0;
  return p;
}

export function burst(x, y, n, col, opts = {}) {
  const speed = opts.speed || 120;
  for (let i = 0; i < n; i++) {
    const a = opts.ang != null ? opts.ang + (Math.random() - 0.5) * (opts.spread || 1) : Math.random() * TAU;
    const s = speed * (0.35 + Math.random() * 0.9);
    spawn({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: (opts.life || 0.45) * (0.6 + Math.random() * 0.7),
      size: opts.size || 2.2, col, kind: opts.kind ?? KIND.DOT,
      drag: opts.drag ?? 0.9, grav: opts.grav || 0,
    });
  }
}

export function ring(x, y, r, col, life = 0.35, width = 3) {
  spawn({ x, y, life, size: r, col, kind: KIND.RING, rot: width });
}
export function glyphPuff(x, y, glyph, col, life = 0.8) {
  spawn({ x, y, vx: (Math.random() - 0.5) * 20, vy: -26 - Math.random() * 18, life, size: 7, col, kind: KIND.GLYPH, glyph, drag: 0.95 });
}
export function smoke(x, y, col, n = 3) {
  for (let i = 0; i < n; i++) {
    spawn({
      x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 10,
      vx: (Math.random() - 0.5) * 22, vy: -12 - Math.random() * 20,
      life: 0.8 + Math.random() * 0.6, size: 5 + Math.random() * 7,
      col, kind: KIND.SMOKE, drag: 0.95,
    });
  }
}
export function shards(x, y, n, col) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, s = 60 + Math.random() * 180;
    spawn({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 0.5 + Math.random() * 0.5, size: 3 + Math.random() * 4,
      col, kind: KIND.SHARD, rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 14, drag: 0.9, grav: 60,
    });
  }
}

export function update(dt) {
  for (let i = 0; i < MAX; i++) {
    const p = P[i];
    if (!p.live) continue;
    p.life -= dt;
    if (p.life <= 0) { p.live = false; continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += p.grav * dt;
    const d = Math.pow(p.drag, dt * 60);
    p.vx *= d; p.vy *= d;
    p.rot += p.spin * dt;
  }
}

export function draw(ctx) {
  for (let i = 0; i < MAX; i++) {
    const p = P[i];
    if (!p.live) continue;
    const t = p.life / p.max;
    ctx.globalAlpha = Math.min(1, t * 1.6);
    switch (p.kind) {
      case KIND.RING: {
        ctx.strokeStyle = p.col; ctx.lineWidth = (p.rot || 3) * t;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.3 - t * 0.3), 0, TAU); ctx.stroke();
        break;
      }
      case KIND.GLYPH:
        drawGlyph(ctx, p.glyph, p.x, p.y, p.size, p.col, 2);
        break;
      case KIND.SMOKE:
        ctx.fillStyle = alpha(p.col, 0.12 * t);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (2 - t), 0, TAU); ctx.fill();
        break;
      case KIND.SHARD:
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.col;
        ctx.fillRect(-p.size / 2, -p.size / 6, p.size, p.size / 3);
        ctx.restore();
        break;
      case KIND.LINE:
        ctx.strokeStyle = p.col; ctx.lineWidth = p.size * t;
        ctx.beginPath(); ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); ctx.stroke();
        break;
      default:
        ctx.fillStyle = p.col;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size * t + 0.8, p.size * t + 0.8);
    }
  }
  ctx.globalAlpha = 1;
}

export function clear() { for (const p of P) p.live = false; }
export function count() { let n = 0; for (const p of P) if (p.live) n++; return n; }

/**
 * Hand every live particle to a renderer that is not the 2D one. The 3D scene
 * turns each into a camera-facing sprite; the pool, the physics and every
 * gameplay call site stay exactly as they were.
 */
export function each(fn) {
  for (let i = 0; i < MAX; i++) {
    const p = P[i];
    if (!p.live) continue;
    const t = p.life / p.max;
    let size = p.size, a = Math.min(1, t * 1.6);
    if (p.kind === KIND.RING) { size = p.size * (1.3 - t * 0.3); a *= 0.5; }
    else if (p.kind === KIND.SMOKE) { size = p.size * (2 - t); a *= 0.35; }
    else if (p.kind === KIND.GLYPH) { size = p.size * 1.2; }
    else size = p.size * (0.5 + t * 0.7);
    fn(p.x, p.y, size, p.col, a);
  }
}

// --- floating text ----------------------------------------------------------
const TEXTS = [];
export function floatText(x, y, text, col = '#fff', size = 13, life = 0.9) {
  TEXTS.push({ x, y, text, col, size, life, max: life, vy: -34 });
}
export function updateText(dt) {
  for (let i = TEXTS.length - 1; i >= 0; i--) {
    const t = TEXTS[i];
    t.life -= dt; t.y += t.vy * dt; t.vy *= 0.94;
    if (t.life <= 0) TEXTS.splice(i, 1);
  }
}
export function drawText(ctx) {
  for (const t of TEXTS) {
    const k = t.life / t.max;
    ctx.globalAlpha = Math.min(1, k * 2);
    ctx.font = `${t.size}px "Iowan Old Style", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)';
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.col;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}
export function clearText() { TEXTS.length = 0; }

/** Same floating text, projected from 3D world space onto the 2D overlay. */
export function drawTextProjected(ctx, project) {
  ctx.textAlign = 'center';
  for (const t of TEXTS) {
    const s = project(t.x, t.y, 0.9);
    if (s.behind) continue;
    const k = t.life / t.max;
    ctx.globalAlpha = Math.min(1, k * 2);
    ctx.font = `${t.size}px "Iowan Old Style", Georgia, serif`;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)';
    ctx.strokeText(t.text, s.x, s.y - (1 - k) * 26);
    ctx.fillStyle = t.col;
    ctx.fillText(t.text, s.x, s.y - (1 - k) * 26);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

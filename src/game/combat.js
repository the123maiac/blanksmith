// COMBAT
//
// Everything the player can do resolves through here. A braid is (Form, Payload):
// the Form decides which of ten delivery shapes gets spawned, the Payload decides
// what `onHit` writes onto whatever it touched. Enemies use the same shot and
// status code — there is one damage path, so a burn is a burn whoever lit it.

import { G, nearestEnemy, enemiesInRadius } from './state.js';
import { VIRTUES, makeGrain } from '../world/virtues.js';
import { TS, solidPx, lineOfSight, tileAtPx, T } from '../world/gen.js';
import { TAU, clamp, dist, angDiff, distToSegment } from '../core/math.js';
import * as P from '../render/particles.js';
import { vcol, glyphOf, alpha } from '../render/palette.js';
import * as Cam from '../render/camera.js';
import * as Sfx from '../audio/sfx.js';
import { emit } from '../core/events.js';

export const BASE_DAMAGE = 17;

// Boss-specific damage rules live in bosses.js; injecting them here keeps
// combat.js free of a bosses import (and therefore free of an import cycle).
let bossHooks = null;
export function setBossHooks(h) { bossHooks = h; }

// ---------------------------------------------------------------------------
// Statuses
// ---------------------------------------------------------------------------
export function addStatus(e, kind, dur, amt = 1, from = null) {
  if (!e || e.dead) return;
  e.status = e.status || {};
  const s = e.status[kind];
  if (s) { s.t = Math.max(s.t, dur); s.amt = Math.max(s.amt, amt); }
  else e.status[kind] = { t: dur, amt, from };
  if (kind === 'mark') e.marked = true;
}
export const hasStatus = (e, k) => !!(e.status && e.status[k] && e.status[k].t > 0);
export const statusAmt = (e, k) => (e.status && e.status[k] ? e.status[k].amt : 0);

export function tickStatuses(e, dt) {
  if (!e.status) return;
  for (const k of Object.keys(e.status)) {
    const s = e.status[k];
    s.t -= dt;
    if (s.t <= 0) { delete e.status[k]; if (k === 'mark') e.marked = false; continue; }
    if (k === 'burn') {
      e._burnAcc = (e._burnAcc || 0) + dt;
      if (e._burnAcc > 0.4) {
        e._burnAcc = 0;
        hit(e, 3 * s.amt, { silent: true, kind: 'burn', from: s.from });
        P.spawn({ x: e.x + (Math.random() - .5) * e.r, y: e.y, vx: 0, vy: -30, life: .4, size: 3, col: vcol('ember') });
      }
    }
    if (k === 'bleed' && (Math.abs(e.vx || 0) + Math.abs(e.vy || 0)) > 30) {
      e._bleedAcc = (e._bleedAcc || 0) + dt;
      if (e._bleedAcc > 0.35) {
        e._bleedAcc = 0;
        hit(e, 2.5 * s.amt, { silent: true, kind: 'bleed', from: s.from });
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Damage
// ---------------------------------------------------------------------------
export function hit(target, amount, opts = {}) {
  if (!target || target.dead) return 0;
  if (target.isPlayer) return hurtPlayer(amount, opts);

  let dmg = amount;
  if (hasStatus(target, 'melt')) dmg *= 1 + 0.25 * statusAmt(target, 'melt');
  if (hasStatus(target, 'mark')) dmg *= 1.33;
  if (hasStatus(target, 'root') && (opts.kind === 'slam' || opts.kind === 'lance')) dmg *= 1.35;

  // Saturation: the director's answer to a player who found one good braid.
  if (target.saturation && opts.virtue === target.saturation) dmg *= 0.35;
  if (target.armour) dmg = Math.max(1, dmg - target.armour);
  if (target.isBoss && bossHooks) dmg *= bossHooks.damageMul(target, opts);

  target.hp -= dmg;
  target.flash = 0.12;
  target.lastHitAt = G.time;
  target.aggro = 1;

  if (!opts.silent) {
    Sfx.play(dmg > 26 ? 'crit' : 'hit', { pan: pan(target.x), pitch: Math.random() });
    P.burst(target.x, target.y, dmg > 26 ? 8 : 4, opts.colour || '#ffffff', { speed: 90, life: 0.3, size: 2 });
  }
  if (opts.colour) P.floatText(target.x, target.y - target.r - 4, Math.round(dmg), opts.colour, 12, 0.7);
  if (target.isBoss && bossHooks) bossHooks.onDamaged(target, opts);

  if (target.hp <= 0) kill(target, opts);
  return dmg;
}

export function kill(e, opts = {}) {
  if (e.dead) return;
  e.dead = true;
  e.deathAt = G.time;
  Sfx.play('edie', { pan: pan(e.x) });
  P.burst(e.x, e.y, 14, e.colour || '#ccc', { speed: 150, life: 0.6, size: 3 });
  P.smoke(e.x, e.y, e.colour || '#888', 4);
  Cam.shake(e.big ? 6 : 2);

  // Everything that dies leaves the virtue it was made of. This is the loop:
  // the enemy that threatened you becomes the thing that arms you.
  if (e.virtue) {
    G.pickups.push({
      x: e.x, y: e.y, virtue: e.virtue, life: 14, r: 9,
      vx: (Math.random() - .5) * 40, vy: (Math.random() - .5) * 40,
      source: 'quick', potency: e.elite ? 1.5 : 1.1,
    });
  }
  emit('enemy:killed', { enemy: e, by: opts.from });
}

export function hurtPlayer(amount, opts = {}) {
  const p = G.player;
  if (!p || p.dead) return 0;
  if (p.iframes > 0 && !opts.trueDamage) return 0;
  let dmg = amount;
  if (p.shield > 0) {
    const absorbed = Math.min(p.shield, dmg);
    p.shield -= absorbed; dmg -= absorbed;
    P.ring(p.x, p.y, 22, vcol('hush'), 0.3, 3);
  }
  if (dmg <= 0) return 0;
  p.hp -= dmg;
  p.iframes = Math.max(p.iframes, opts.trueDamage ? 0.15 : 0.55);
  p.hurtFlash = 0.3;
  Sfx.play('hurt');
  Cam.shake(5 + Math.min(6, dmg * 0.2));
  Cam.flash('#c04ab0', 0.22);
  P.burst(p.x, p.y, 10, '#d8cfc0', { speed: 110, life: 0.4 });
  emit('player:hurt', { amount: dmg, from: opts.from });
  if (p.hp <= 0) { p.hp = 0; emit('player:died', { from: opts.from }); }
  else if (p.hp < 25) Sfx.play('low', { throttle: 1200 });
  return dmg;
}

export const pan = x => clamp((x - (G.player?.x ?? x)) / 420, -0.8, 0.8);

// ---------------------------------------------------------------------------
// Payload application
// ---------------------------------------------------------------------------
export function applyPayload(target, payload, power, from, ctx = {}) {
  if (!target || target.dead || !payload) return;
  const p = power;
  switch (payload) {
    case 'burn': addStatus(target, 'burn', 4, p, from); break;
    case 'stagger': {
      const a = Math.atan2(target.y - (ctx.ox ?? from?.x ?? target.y), target.x - (ctx.ox ?? from?.x ?? target.x));
      const ang = ctx.ang ?? a;
      target.vx = (target.vx || 0) + Math.cos(ang) * 320 * p;
      target.vy = (target.vy || 0) + Math.sin(ang) * 320 * p;
      addStatus(target, 'stun', 0.5 * p, 1, from);
      break;
    }
    case 'rend': addStatus(target, 'bleed', 5, p, from); break;
    case 'silence': addStatus(target, 'silence', 3.2 * p, 1, from); target.aggro = 0; break;
    case 'mark': addStatus(target, 'mark', 6, 1, from); break;
    case 'carom': {
      const other = nearestEnemy(target.x, target.y, 260, e => e !== target);
      if (other) {
        const a = Math.atan2(other.y - target.y, other.x - target.x);
        target.vx = (target.vx || 0) + Math.cos(a) * 420 * p;
        target.vy = (target.vy || 0) + Math.sin(a) * 420 * p;
        hit(other, 6 * p, { colour: vcol('spring'), kind: 'carom', from });
      } else addStatus(target, 'stun', 0.4, 1, from);
      break;
    }
    case 'melt': addStatus(target, 'melt', 6, p, from); break;
    case 'quicken':
      if (G.player) {
        G.player.haste = Math.min(2.2, (G.player.haste || 1) + 0.09 * p);
        G.player.hasteT = 2.4;
      }
      break;
    case 'root': addStatus(target, 'root', 1.7 * p, 1, from); target.vx = 0; target.vy = 0; break;
    case 'siphon': {
      if (target.virtue && G.player && !target.siphoned) {
        target.siphoned = true;
        G.player.takeGrain(makeGrain(target.virtue, 'quick', 1));
        G.player.hp = Math.min(G.player.hpMax, G.player.hp + 4);
        Sfx.play('drain', { pan: pan(target.x) });
        P.glyphPuff(target.x, target.y, glyphOf(target.virtue), vcol(target.virtue));
      }
      hit(target, 4 * p, { silent: true, from });
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// Firing
// ---------------------------------------------------------------------------
export function fire(owner, braid, ang, aimX, aimY) {
  const form = braid.form.id;
  const payload = braid.payload?.id || null;
  const power = braid.power;
  const mods = braid.mods || {};
  const dmg = BASE_DAMAGE * power * (mods.dmg || 1);
  const col = vcol(braid.formV.id);
  const pcol = vcol(braid.payloadV.id);
  const base = {
    owner: 'player', form, payload, power, dmg, col, pcol, mods,
    virtue: braid.payloadV.id, from: owner, braidKey: braid.key,
  };
  Sfx.play('braid', { form, pan: pan(owner.x) });

  switch (form) {
    case 'flare':
      spawnZone({ ...base, x: owner.x, y: owner.y, r: 12, maxR: 118 * (mods.radius || 1), life: 0.38, grow: true, once: true });
      if (mods.echo) setTimeout(() => G.mode === 'playing' &&
        spawnZone({ ...base, x: owner.x, y: owner.y, r: 118, maxR: 10, life: 0.32, grow: true, once: true }), 320);
      Cam.shake(3);
      break;

    case 'slam': {
      const d = Math.min(300, dist(owner.x, owner.y, aimX, aimY));
      spawnShot({
        ...base, x: owner.x, y: owner.y, vx: Math.cos(ang) * 520, vy: Math.sin(ang) * 520,
        r: 11, life: d / 520, arc: true, onEnd: s =>
          spawnZone({ ...base, x: s.x, y: s.y, r: 8, maxR: 86 * (mods.radius || 1), life: 0.34, grow: true, once: true, shake: 6 }),
      });
      break;
    }

    case 'lance':
      spawnShot({
        ...base, x: owner.x, y: owner.y, vx: Math.cos(ang) * 900 * (mods.speed || 1), vy: Math.sin(ang) * 900 * (mods.speed || 1),
        r: 7, life: 0.55, pierce: mods.pierce ?? 2, long: true,
        onEnd: mods.echo ? s => spawnShot({
          ...base, x: s.x, y: s.y, vx: -Math.cos(ang) * 760, vy: -Math.sin(ang) * 760,
          r: 7, life: 0.5, pierce: 99, long: true,
        }) : null,
      });
      break;

    case 'veil':
      spawnZone({
        ...base, x: owner.x, y: owner.y, r: 96 * (mods.radius || 1), maxR: 96 * (mods.radius || 1),
        life: 3.2, follow: owner, tickRate: 0.45, dmg: dmg * 0.32,
      });
      if (mods.cloak && G.player) { G.player.cloak = 3.2; }
      break;

    case 'ray':
      owner.ray = { life: 0.42, dmg: dmg * 0.34, payload, power, col, pcol, virtue: base.virtue, tick: 0, mods, braidKey: braid.key };
      break;

    case 'ricochet':
      spawnShot({
        ...base, x: owner.x, y: owner.y, vx: Math.cos(ang) * 520, vy: Math.sin(ang) * 520,
        r: 8, life: 2.4, bounces: mods.bounces ?? 3, growing: mods.growing, pierce: 0,
      });
      break;

    case 'bloom':
      spawnZone({
        ...base, x: aimX, y: aimY, r: 10, maxR: 74, life: 5.5, grow: true, growTime: 0.5,
        tickRate: 0.5, dmg: dmg * 0.3, spreading: mods.spreading, ground: true,
      });
      break;

    case 'dashcut': {
      const range = 190 * (mods.range || 1);
      owner.dash = { ang, t: 0.16, speed: range / 0.16, cut: true, dmg, payload, power, virtue: base.virtue, col, hits: new Set(), braidKey: braid.key };
      owner.iframes = Math.max(owner.iframes, 0.2);
      if (mods.echo) owner.dashEcho = { ang: ang + Math.PI, delay: 0.3 };
      break;
    }

    case 'snare':
      spawnShot({
        ...base, x: owner.x, y: owner.y, vx: Math.cos(ang) * 700, vy: Math.sin(ang) * 700,
        r: 8, life: 0.5, tether: true, multi: mods.multi || 1, pierce: (mods.multi || 1) - 1,
      });
      break;

    case 'rift':
      spawnZone({
        ...base, x: aimX, y: aimY, r: 70 * (mods.radius || 1), maxR: 70 * (mods.radius || 1),
        life: 1.15, pull: 340, implode: true, dmg: dmg * 0.9,
      });
      break;
  }
  emit('player:braided', { braid });
}

// ---------------------------------------------------------------------------
// Shots
// ---------------------------------------------------------------------------
export function spawnShot(cfg) {
  const s = Object.assign({
    x: 0, y: 0, vx: 0, vy: 0, r: 6, life: 1, dmg: 8, owner: 'enemy',
    pierce: 0, bounces: 0, hits: null, col: '#fff', pcol: '#fff', dead: false,
    payload: null, power: 1, form: '', mods: {}, age: 0,
  }, cfg);
  s.hits = new Set();
  G.shots.push(s);
  return s;
}

export function updateShots(dt) {
  const room = G.room;
  for (let i = G.shots.length - 1; i >= 0; i--) {
    const s = G.shots[i];
    s.age += dt;
    s.life -= dt;
    const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt;

    if (solidPx(room, nx, ny)) {
      if (s.bounces > 0) {
        s.bounces--;
        if (solidPx(room, nx, s.y)) s.vx *= -1; else s.vy *= -1;
        if (s.growing) { s.dmg *= 1.25; s.r += 1.5; }
        P.burst(s.x, s.y, 4, s.col, { speed: 80, life: 0.25 });
        Sfx.play('hit', { pan: pan(s.x), throttle: 40 });
      } else {
        endShot(s, i);
        continue;
      }
    } else { s.x = nx; s.y = ny; }

    // trail
    if (s.long) {
      P.spawn({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.18, size: s.r * 1.4, col: s.col, kind: P.KIND.DOT, drag: 1 });
    } else if (Math.random() < 0.6) {
      P.spawn({ x: s.x, y: s.y, vx: (Math.random() - .5) * 20, vy: (Math.random() - .5) * 20, life: 0.24, size: s.r * 0.7, col: s.col });
    }

    // collision
    if (s.owner === 'player') {
      for (const e of G.enemies) {
        if (e.dead || s.hits.has(e)) continue;
        if (dist(s.x, s.y, e.x, e.y) > e.r + s.r) continue;
        s.hits.add(e);
        hit(e, s.dmg, { colour: s.pcol, kind: s.form, virtue: s.virtue, from: s.from, braidKey: s.braidKey });
        applyPayload(e, s.payload, s.power, s.from, { ang: Math.atan2(s.vy, s.vx) });
        if (s.tether && G.player) {
          e.tether = { t: 0.5, x: G.player.x, y: G.player.y };
        }
        if (s.pierce > 0) s.pierce--; else { endShot(s, i); break; }
      }
    } else {
      const p = G.player;
      if (p && !p.dead && dist(s.x, s.y, p.x, p.y) < p.r + s.r) {
        hurtPlayer(s.dmg, { from: s.from });
        endShot(s, i);
        continue;
      }
    }
    if (s.life <= 0) endShot(s, i);
  }
}

function endShot(s, i) {
  if (s.dead) return;
  s.dead = true;
  if (s.onEnd) s.onEnd(s);
  P.burst(s.x, s.y, 5, s.col, { speed: 70, life: 0.3 });
  const idx = i ?? G.shots.indexOf(s);
  if (idx >= 0) G.shots.splice(idx, 1);
}

// ---------------------------------------------------------------------------
// Zones (rings, fields, pools, rifts)
// ---------------------------------------------------------------------------
export function spawnZone(cfg) {
  const z = Object.assign({
    x: 0, y: 0, r: 10, maxR: 60, life: 0.4, max: 0, owner: 'player',
    dmg: 10, payload: null, power: 1, col: '#fff', pcol: '#fff',
    grow: false, growTime: null, once: false, tickRate: 0, acc: 0,
    hits: null, follow: null, pull: 0, implode: false, ground: false,
    spreading: false, shake: 0, form: '', virtue: null, mods: {},
  }, cfg);
  z.max = z.life;
  z.hits = new Set();
  if (z.shake) Cam.shake(z.shake);
  G.zones.push(z);
  return z;
}

export function updateZones(dt) {
  const arr = [];
  for (let i = G.zones.length - 1; i >= 0; i--) {
    const z = G.zones[i];
    z.life -= dt;
    if (z.follow && !z.follow.dead) { z.x = z.follow.x; z.y = z.follow.y; }

    const t = 1 - z.life / z.max;
    if (z.grow) {
      const gt = z.growTime ? Math.min(1, (z.max - z.life) / z.growTime) : t;
      z.r = z.startR == null ? (z.startR = z.r, z.r) : z.r;
      z.cur = z.startR + (z.maxR - z.startR) * gt;
    } else z.cur = z.r;

    if (z.pull) {
      const targets = z.owner === 'player' ? G.enemies : [G.player];
      for (const e of targets) {
        if (!e || e.dead) continue;
        const d = dist(z.x, z.y, e.x, e.y);
        if (d > z.cur * 2.4 || d < 4) continue;
        const a = Math.atan2(z.y - e.y, z.x - e.x);
        const f = z.pull * dt * (1 - d / (z.cur * 2.4)) * (e.heavy ? 0.35 : 1);
        e.vx = (e.vx || 0) + Math.cos(a) * f;
        e.vy = (e.vy || 0) + Math.sin(a) * f;
      }
    }

    const doHit = z.once
      ? true
      : (z.tickRate ? (z.acc += dt) >= z.tickRate : false);
    if (z.tickRate && z.acc >= z.tickRate) z.acc = 0;

    if (doHit && (!z.implode || z.life <= 0.18)) {
      if (z.owner === 'player') {
        const list = enemiesInRadius(z.x, z.y, z.cur, arr);
        for (const e of list) {
          if (z.once && z.hits.has(e)) continue;
          z.hits.add(e);
          hit(e, z.dmg, { colour: z.pcol, kind: z.form, virtue: z.virtue, from: z.from, braidKey: z.braidKey });
          applyPayload(e, z.payload, z.power, z.from, { ang: Math.atan2(e.y - z.y, e.x - z.x) });
        }
      } else {
        const p = G.player;
        if (p && !p.dead && dist(z.x, z.y, p.x, p.y) < z.cur + p.r) {
          if (!z.once || !z.hits.has(p)) { z.hits.add(p); hurtPlayer(z.dmg, { from: z.from }); }
        }
      }
    }

    // particles
    if (Math.random() < 0.8) {
      const a = Math.random() * TAU;
      P.spawn({
        x: z.x + Math.cos(a) * z.cur * 0.9, y: z.y + Math.sin(a) * z.cur * 0.9,
        vx: Math.cos(a) * (z.implode ? -90 : 30), vy: Math.sin(a) * (z.implode ? -90 : 30),
        life: 0.35, size: 2.4, col: z.col,
      });
    }

    if (z.spreading && z.life < z.max - 1 && Math.random() < dt * 1.4 && G.zones.length < 60) {
      const a = Math.random() * TAU, d = z.cur * 0.9;
      const nx = z.x + Math.cos(a) * d, ny = z.y + Math.sin(a) * d;
      if (!solidPx(G.room, nx, ny)) {
        spawnZone({ ...z, x: nx, y: ny, r: 10, maxR: z.maxR * 0.75, life: z.max * 0.7, spreading: false, hits: null, startR: null });
      }
    }

    if (z.life <= 0) {
      if (z.implode) { Cam.shake(5); P.burst(z.x, z.y, 18, z.col, { speed: 40, life: 0.4 }); }
      G.zones.splice(i, 1);
    }
  }
}

/** The held Ray beam, updated from the player each frame while alive. */
export function updateRay(owner, ang, dt) {
  const ray = owner.ray;
  if (!ray) return;
  ray.life -= dt;
  ray.tick -= dt;
  const len = 300;
  const x2 = owner.x + Math.cos(ang) * len, y2 = owner.y + Math.sin(ang) * len;
  // stop at the first wall
  let end = 1;
  for (let i = 1; i <= 16; i++) {
    const t = i / 16;
    if (solidPx(G.room, owner.x + (x2 - owner.x) * t, owner.y + (y2 - owner.y) * t)) { end = t; break; }
  }
  ray.x2 = owner.x + (x2 - owner.x) * end;
  ray.y2 = owner.y + (y2 - owner.y) * end;
  if (ray.tick <= 0) {
    ray.tick = 0.1;
    for (const e of G.enemies) {
      if (e.dead) continue;
      if (distToSegment(e.x, e.y, owner.x, owner.y, ray.x2, ray.y2) > e.r + 7) continue;
      hit(e, ray.dmg, { colour: ray.pcol, kind: 'ray', virtue: ray.virtue, silent: Math.random() > 0.4, from: owner, braidKey: ray.braidKey });
      applyPayload(e, ray.payload, ray.power, owner, {});
    }
  }
  if (ray.life <= 0) owner.ray = null;
}

export function drawRay(ctx, owner) {
  const r = owner.ray;
  if (!r) return;
  const k = Math.max(0, r.life / 0.42);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = alpha(r.col, 0.85 * k);
  ctx.lineWidth = 9 * k;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(owner.x, owner.y); ctx.lineTo(r.x2, r.y2); ctx.stroke();
  ctx.strokeStyle = alpha('#ffffff', 0.9 * k);
  ctx.lineWidth = 2.6 * k;
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Enemy attack helpers
// ---------------------------------------------------------------------------
export function enemyShot(e, ang, speed, dmg, opts = {}) {
  return spawnShot({
    owner: 'enemy', from: e, x: e.x + Math.cos(ang) * e.r, y: e.y + Math.sin(ang) * e.r,
    vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
    r: opts.r || 7, life: opts.life || 2.2, dmg,
    col: opts.col || e.colour || '#c04ab0', pcol: opts.col || e.colour,
    bounces: opts.bounces || 0, long: opts.long || false,
  });
}
export function enemyZone(e, x, y, radius, dmg, life = 0.4, col = '#c04ab0') {
  return spawnZone({
    owner: 'enemy', from: e, x, y, r: 8, maxR: radius, life, grow: true, once: true,
    dmg, col, pcol: col, shake: 4,
  });
}

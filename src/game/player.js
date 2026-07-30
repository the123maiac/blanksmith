// THE BLANK
//
// The player has no innate offence. Everything below is about the three verbs:
//   Draw  — take a virtue out of the world (the world keeps the loss)
//   Braid — spend what you are holding
//   Set   — push what you are holding back into the world, somewhere useful
//
// Slots behave like a shift register: a new grain enters slot I and pushes the
// old slot I into slot II. That single rule is why acquisition *order* is a
// tactical decision and why Swap (one key) is a real move.

import { G, hasMark, markLevel } from './state.js';
import { makeGrain, VIRTUES, SOUR_RATE, isOverripe, grainPower } from '../world/virtues.js';
import { resolve } from '../world/braids.js';
import * as Combat from './combat.js';
import * as Input from '../core/input.js';
import * as Settings from '../core/settings.js';
import * as Sfx from '../audio/sfx.js';
import * as P from '../render/particles.js';
import * as Cam from '../render/camera.js';
import * as Raycast from '../world/raycast.js';
import { vcol, glyphOf, drawGlyph, alpha, showGlyphs } from '../render/palette.js';
import {
  TS, T, tileAtPx, tileVirtue, setTile, moveCircle, solidPx, inBounds,
  tileIdx, vFromIndex, RW, RH,
} from '../world/gen.js';
import { TAU, clamp, dist, angDiff, damp, lerp } from '../core/math.js';
import { emit } from '../core/events.js';

const DRAW_RANGE = 152;
const DRAW_RANGE_FPS = 320;
const DRAW_TIME = { prop: 0.34, tile: 0.46, enemy: 0.82 };
const SPEED = 205;

export class Player {
  constructor(x, y) {
    this.isPlayer = true;
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.r = 9;
    this.hpMax = Math.round(100 * Settings.formMul());
    this.hp = this.hpMax;
    this.slots = [null, null];
    this.slotCount = 2;
    this.aim = 0;
    this.iframes = 0;
    this.braidCd = 0;
    this.ventCd = 0;
    this.dash = null;
    this.ray = null;
    this.drawing = null;         // {kind, target, t, need}
    this.haste = 1; this.hasteT = 0;
    this.shield = 0;
    this.cloak = 0;
    this.hurtFlash = 0;
    this.dead = false;
    this.wob = 0;
    this.cinderT = 0;
    this.lastBraidKey = '';
    this.braidHistory = [];
    this.stepAcc = 0;
    this.trail = [];
  }

  // --- slot handling --------------------------------------------------------
  takeGrain(g) {
    if (!g) return;
    // Shift register: I -> II -> (III) -> gone.
    const dropped = this.slots[this.slotCount - 1];
    for (let i = this.slotCount - 1; i > 0; i--) this.slots[i] = this.slots[i - 1];
    this.slots[0] = g;
    if (dropped) {
      P.glyphPuff(this.x, this.y - 12, glyphOf(dropped.id), alpha(vcol(dropped.id), 0.6));
    }
    Sfx.play('draw_take', { step: VIRTUES[g.id].order, pan: Combat.pan(this.x) });
    P.glyphPuff(this.x, this.y - 14, glyphOf(g.id), vcol(g.id));
    emit('player:drew', { grain: g });
  }
  swapSlots() {
    if (this.slotCount === 2) {
      const t = this.slots[0]; this.slots[0] = this.slots[1]; this.slots[1] = t;
    } else {
      this.slots.push(this.slots.shift());
    }
    Sfx.play('swap');
  }
  currentBraid() { return resolve(this.slots[0], this.slots[1]); }

  // --- main update ----------------------------------------------------------
  update(dt, room) {
    if (this.dead) return;
    this.wob += dt;
    this.iframes = Math.max(0, this.iframes - dt);
    this.braidCd = Math.max(0, this.braidCd - dt);
    this.ventCd = Math.max(0, this.ventCd - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 3);
    this.cloak = Math.max(0, this.cloak - dt);
    if (this.hasteT > 0) { this.hasteT -= dt; if (this.hasteT <= 0) this.haste = 1; }

    if (Cam.isFPS()) {
      // The mouse is a look device now. Yaw *is* the aim angle the rest of the
      // simulation already understood, so nothing downstream changes.
      const l = Input.lookDelta(dt);
      this.aim = (this.aim + l.dx) % TAU;
      Cam.cam.yaw = this.aim;
      Cam.cam.x = this.x; Cam.cam.y = this.y;
      Cam.addLook(-l.dy);
      // Rebuild now rather than at the end of the step, so the ray the game
      // resolves against is the one the player is looking down this instant.
      Cam.rebuild();
      this.lookHit = this.castLook(room);
    } else {
      this.aim = Input.aimAngle(this.x, this.y);
      this.lookHit = null;
    }
    this.updateSouring(dt);
    this.updateMovement(dt, room);
    this.updateActions(dt, room);
    Combat.tickStatuses(this, dt);
    if (this.ray) Combat.updateRay(this, this.aim, dt);
    this.collectPickups(dt);

    this.trail.push(this.x, this.y);
    if (this.trail.length > 24) this.trail.splice(0, 2);
  }

  updateSouring(dt) {
    const mul = Settings.souringMul() * (G.pressure.sourMul || 1)
      * (hasMark('patience') ? 0.7 : 1) * (hasMark('greed') ? 1.4 : 1);
    if (mul === 0) return;
    let cinder = false;
    for (const g of this.slots) {
      if (!g) continue;
      const before = g.fresh;
      g.fresh -= dt * SOUR_RATE[g.source] * mul;
      if (before >= 0.25 && g.fresh < 0.25) {
        Sfx.play('sour');
        P.ring(this.x, this.y, 20, vcol(g.id), 0.4, 2);
      }
      if (g.fresh <= 0) {
        g.fresh = 0;
        if (!g.soured) { g.soured = true; Sfx.play('cinder'); }
        cinder = true;
      }
    }
    if (cinder && !hasMark('ashblood')) {
      this.cinderT += dt;
      if (this.cinderT > 0.5) {
        this.cinderT = 0;
        Combat.hurtPlayer(2, { trueDamage: true, from: 'cinder' });
        P.burst(this.x, this.y, 4, '#6b6b6b', { speed: 40, life: 0.4 });
      }
    }
  }

  updateMovement(dt, room) {
    // Dashcut / Vent dash movement takes over completely while it lasts.
    if (this.dash) {
      this.dash.t -= dt;
      const step = this.dash.speed * dt;
      moveCircle(room, this, Math.cos(this.dash.ang) * step, Math.sin(this.dash.ang) * step, this.r);
      P.spawn({ x: this.x, y: this.y, life: 0.25, size: 9, col: this.dash.col || '#ece4d3', drag: 1 });
      if (this.dash.cut) {
        for (const e of G.enemies) {
          if (e.dead || this.dash.hits.has(e)) continue;
          if (dist(this.x, this.y, e.x, e.y) > e.r + 16) continue;
          this.dash.hits.add(e);
          Combat.hit(e, this.dash.dmg, { colour: this.dash.col, kind: 'dashcut', virtue: this.dash.virtue, from: this, braidKey: this.dash.braidKey });
          Combat.applyPayload(e, this.dash.payload, this.dash.power, this, { ang: this.dash.ang });
        }
      }
      if (this.dash.t <= 0) {
        if (this.dashEcho) {
          const d = this.dashEcho; this.dashEcho = null;
          this.dash = { ...this.dash, ang: d.ang, t: 0.14, hits: new Set() };
        } else this.dash = null;
      }
      return;
    }

    const mv = Input.moveVec();
    const rooted = Combat.hasStatus(this, 'root');
    let sp = SPEED * this.haste * (rooted ? 0 : 1) * (hasMark('lightfoot') ? 1.12 : 1);
    if (this.drawing) sp *= 0.55;                       // drawing roots you a little: the cost of greed
    if (this.ray) sp *= 0.7;

    // In first person the stick is body-relative: W is "where I am looking".
    let wx = mv.x, wy = mv.y;
    if (Cam.isFPS()) {
      const c = Math.cos(this.aim), s = Math.sin(this.aim);
      const fwd = -mv.y, right = mv.x;
      wx = c * fwd - s * right;
      wy = s * fwd + c * right;
    }

    this.vx = damp(this.vx, wx * sp, 14, dt);
    this.vy = damp(this.vy, wy * sp, 14, dt);
    if (Cam.isFPS()) Cam.headBob(Math.hypot(this.vx, this.vy) * Settings.get('headBob'), dt);

    // Region drift: the Glasswake floor has had its Heft sold.
    const t = tileAtPx(room, this.x, this.y);
    if (t === T.DRIFT) {
      const d = G.pressure.driftAng || 0;
      const s = (G.pressure.driftStrength || 50);
      this.vx += Math.cos(d) * s * dt * 3;
      this.vy += Math.sin(d) * s * dt * 3;
      this.vx *= 0.995; this.vy *= 0.995;
    }
    if (this.tether) {
      this.tether.t -= dt;
      if (this.tether.t <= 0) this.tether = null;
    }

    moveCircle(room, this, this.vx * dt, this.vy * dt, this.r);

    // footfall noise (only the Vault cares, but it is always tracked)
    this.stepAcc += Math.hypot(this.vx, this.vy) * dt;
    if (this.stepAcc > 120) { this.stepAcc = 0; G.makeNoise?.(3, this.x, this.y); }

    // standing in a hazard
    const ht = tileAtPx(room, this.x, this.y);
    if (ht === T.HAZARD) {
      this._hazAcc = (this._hazAcc || 0) + dt;
      if (this._hazAcc > 0.45) {
        this._hazAcc = 0;
        Combat.hurtPlayer(5, { from: 'hazard' });
      }
    } else if (ht === T.PIT && !hasMark('ferryman')) {
      this._pitAcc = (this._pitAcc || 0) + dt;
      if (this._pitAcc > 0.22) {
        this._pitAcc = 0;
        Combat.hurtPlayer(7, { from: 'pit', trueDamage: true });
        // shoved back out — pits maim, they do not instantly kill
        const a = Math.atan2(this.y - G.room.lastSafeY ?? 0, this.x - G.room.lastSafeX ?? 0);
        this.x -= this.vx * 0.16; this.y -= this.vy * 0.16;
        this.vx *= -0.4; this.vy *= -0.4;
      }
    } else { this._pitAcc = 0; }
  }

  // --- Draw / Set / Braid / Vent -------------------------------------------
  updateActions(dt, room) {
    const setting = Input.down('set');
    const drawHeld = Input.down('draw');

    if (Input.pressed('swap')) this.swapSlots();

    if (drawHeld && setting) {
      if (!this._setLatch) { this._setLatch = true; this.doSet(room); }
    } else this._setLatch = false;

    if (drawHeld && !setting) this.doDraw(dt, room);
    else if (this.drawing) { this.drawing = null; }

    if (Input.down('braid') && this.braidCd <= 0) this.doBraid();
    if (Input.pressed('vent') && this.ventCd <= 0) this.doVent();
  }

  // First person aims with a crosshair rather than a cone, so it can afford a
  // much longer reach without becoming a lock-on.
  get drawRange() {
    return (Cam.isFPS() ? DRAW_RANGE_FPS : DRAW_RANGE) * (hasMark('longreach') ? 1.45 : 1);
  }

  /**
   * Reach costs time. Out to five tiles a Draw takes what it always took; past
   * that it slows, reaching about 2.5× at the limit. This is what stops the long
   * crosshair range from deleting the game's central tension — robbing something
   * close is fast and dangerous, robbing something far is safe and slow.
   */
  drawFalloff() {
    if (!Cam.isFPS() || !this.lookHit) return 1;
    return 1 + Math.max(0, (this.lookHit.dist - 5) / 6.5);
  }

  /** A virtue the run has forbidden (a Pact, or the Assay's tithe) cannot be taken. */
  banned(v) { return (G.pressure.banned || []).includes(v); }

  /**
   * First person: one ray down the crosshair, cast once per frame and shared by
   * the Draw, the Set, the braid's aim point and the crosshair readout. This is
   * the whole interface — what you are looking at is what you can take.
   */
  castLook(room) {
    const r = Cam.crosshairRay();
    return Raycast.cast(room, r.ox, r.oy, r.oz, r.dx, r.dy, r.dz,
      Math.max(this.drawRange / TS, 14));
  }

  /** Is a crosshair hit something we are allowed to Draw from? */
  drawableFrom(hit, room) {
    if (!hit || hit.dist > this.drawRange / TS) return null;
    if (hit.kind === 'enemy') {
      const e = hit.target;
      return (e.virtue && !e.drained && !this.banned(e.virtue))
        ? { kind: 'enemy', target: e } : null;
    }
    if (hit.kind === 'prop') {
      const p = hit.target;
      return (!p.drained && !p.eaten && !this.banned(p.virtue))
        ? { kind: 'prop', target: p } : null;
    }
    const v = tileVirtue(room, hit.tx, hit.ty);
    if (!v || this.banned(v)) return null;
    const tile = room.tiles[tileIdx(hit.tx, hit.ty)];
    if (tile !== T.WALL && tile !== T.HAZARD && tile !== T.FLOOR) return null;
    return { kind: 'tile', target: { tx: hit.tx, ty: hit.ty }, virtue: v };
  }

  /** Find what the player is aiming at, with optional assist. */
  findTarget(room) {
    if (Cam.isFPS()) return this.drawableFrom(this.lookHit, room);
    const assist = Settings.get('aimAssist');
    const DRAW_RANGE = this.drawRange;
    const ax = this.x + Math.cos(this.aim) * DRAW_RANGE;
    const ay = this.y + Math.sin(this.aim) * DRAW_RANGE;

    // 1. enemies carrying a virtue
    let best = null, bestScore = Infinity;
    for (const e of G.enemies) {
      if (e.dead || !e.virtue || e.drained || this.banned(e.virtue)) continue;
      const d = dist(this.x, this.y, e.x, e.y);
      if (d > DRAW_RANGE) continue;
      const off = Math.abs(angDiff(this.aim, Math.atan2(e.y - this.y, e.x - this.x)));
      const cone = 0.28 + assist * 0.42;
      if (off > cone) continue;
      const score = off * 100 + d * 0.2;
      if (score < bestScore) { bestScore = score; best = { kind: 'enemy', target: e }; }
    }
    if (best) return best;

    // 2. props
    for (const p of room.props) {
      if (p.drained || p.eaten || this.banned(p.virtue)) continue;
      const d = dist(this.x, this.y, p.x, p.y);
      if (d > DRAW_RANGE) continue;
      const off = Math.abs(angDiff(this.aim, Math.atan2(p.y - this.y, p.x - this.x)));
      const cone = 0.3 + assist * 0.45;
      if (off > cone) continue;
      const score = off * 100 + d * 0.2;
      if (score < bestScore) { bestScore = score; best = { kind: 'prop', target: p }; }
    }
    if (best) return best;

    // 3. tiles along the aim ray — first one that still has a virtue
    for (let i = 2; i <= 16; i++) {
      const t = i / 16;
      const x = this.x + (ax - this.x) * t, y = this.y + (ay - this.y) * t;
      const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
      if (!inBounds(tx, ty)) break;
      const v = tileVirtue(room, tx, ty);
      const tile = room.tiles[tileIdx(tx, ty)];
      if (v && !this.banned(v) && (tile === T.WALL || tile === T.HAZARD || tile === T.FLOOR)) {
        return { kind: 'tile', target: { tx, ty }, virtue: v };
      }
      if (tile === T.WALL) break;   // opaque
    }
    return null;
  }

  doDraw(dt, room) {
    const found = this.findTarget(room);
    if (!found) {
      if (this.drawing) this.drawing = null;
      if (!this._denied || G.time - this._denied > 0.6) {
        this._denied = G.time;
      }
      return;
    }
    const same = this.drawing &&
      this.drawing.kind === found.kind &&
      (this.drawing.kind === 'tile'
        ? this.drawing.target.tx === found.target.tx && this.drawing.target.ty === found.target.ty
        : this.drawing.target === found.target);

    if (!same) {
      this.drawing = {
        ...found, t: 0,
        need: DRAW_TIME[found.kind] * (hasMark('quickfingers') ? 0.72 : 1) * this.drawFalloff(),
      };
      Sfx.play('draw_begin', { pan: Combat.pan(this.x) });
    }
    const d = this.drawing;
    d.t += dt;

    // beam particles
    const tp = this.targetPos(d);
    if (Math.random() < 0.9) {
      const k = Math.random();
      P.spawn({
        x: lerp(tp.x, this.x, k), y: lerp(tp.y, this.y, k),
        vx: (this.x - tp.x) * 0.9, vy: (this.y - tp.y) * 0.9,
        life: 0.22, size: 2.4, col: vcol(this.drawVirtueOf(d)),
      });
    }
    if (d.t >= d.need) this.completeDraw(d, room);
  }

  drawVirtueOf(d) {
    if (d.kind === 'enemy') return d.target.virtue;
    if (d.kind === 'prop') return d.target.virtue;
    return d.virtue;
  }
  targetPos(d) {
    if (d.kind === 'tile') return { x: d.target.tx * TS + TS / 2, y: d.target.ty * TS + TS / 2 };
    return { x: d.target.x, y: d.target.y };
  }

  completeDraw(d, room) {
    const vid = this.drawVirtueOf(d);
    const pos = this.targetPos(d);
    this.drawing = null;
    if (!vid) return;

    let source = 'still', potency = 1;
    if (d.kind === 'enemy') {
      const e = d.target;
      e.drained = true;
      // Gravecall lets a robbed corpse still pay out. Without it, a drained
      // enemy is a fight you get nothing more from — that is the trade.
      e.virtue = hasMark('gravecall') ? e.virtue : null;
      e.dmgMul = (e.dmgMul || 1) * 0.7;
      e.speedMul = (e.speedMul || 1) * 1.25;   // a drained thing panics
      e.hollow = true;
      source = 'quick'; potency = e.elite ? 1.5 : 1.15;
      Combat.hit(e, 6, { silent: true, from: this });
      G.stats.drainedEnemies = (G.stats.drainedEnemies || 0) + 1;
    } else if (d.kind === 'prop') {
      d.target.drained = true;
      P.shards(pos.x, pos.y, 7, vcol(vid));
      G.stats.propsDrained = (G.stats.propsDrained || 0) + 1;
      emit('prop:drained', { prop: d.target });
    } else {
      this.applyTileDraw(room, d.target.tx, d.target.ty, vid);
    }

    P.ring(pos.x, pos.y, 20, vcol(vid), 0.4, 3);
    const pot = potency * (1 + (G.potencyBonus || 0));
    this.takeGrain(makeGrain(vid, source, pot));
    if (hasMark('doubledraw') && Math.random() < 0.3) {
      this.takeGrain(makeGrain(vid, source, pot));
      P.floatText(this.x, this.y - 26, 'twinned', vcol(vid), 12, 0.9);
    }
    G.stats.virtuesDrawn = (G.stats.virtuesDrawn || 0) + 1;
    G.makeNoise?.(6, this.x, this.y);
  }

  /** Taking a virtue out of terrain permanently rewrites that terrain. */
  applyTileDraw(room, tx, ty, vid) {
    const i = tileIdx(tx, ty);
    const tile = room.tiles[i];
    room.virt[i] = 0;
    room.vain[i] = 1;
    const px = tx * TS + TS / 2, py = ty * TS + TS / 2;

    if (tile === T.WALL) {
      // Bind taken out of a wall: it stops holding itself together.
      room.tiles[i] = T.FLOOR;
      P.shards(px, py, 12, '#b9b1a0');
      Sfx.play('shatter', { pan: Combat.pan(px) });
      Cam.shake(3);
      if (room.secretDoor && Math.abs(room.secretDoor.x - tx) <= 1 && Math.abs(room.secretDoor.y - ty) <= 1) {
        emit('secret:opened', { room });
      }
    } else if (tile === T.HAZARD) {
      room.tiles[i] = T.FLOOR;                     // neutralised
      P.smoke(px, py, '#7d7768', 4);
    } else if (tile === T.FLOOR) {
      room.tiles[i] = T.DRIFT;                     // no weight left to hold you
      P.burst(px, py, 6, vcol('heft'), { speed: 40, life: 0.5 });
    }
  }

  /** Set: push slot II back into the world. The puzzle verb. */
  doSet(room) {
    const idx = this.slotCount - 1;
    const g = this.slots[idx] || this.slots[0];
    if (!g) { Sfx.play('draw_deny'); return; }
    const slotUsed = this.slots[idx] ? idx : 0;

    // Set resolves against whatever the crosshair is on, drawable or not — a
    // Vainling holds no virtue and filling one is the entire point of it.
    let found = null;
    if (Cam.isFPS()) {
      const h = this.lookHit;
      if (h && h.kind === 'enemy') found = { kind: 'enemy', target: h.target };
      else if (h && h.kind === 'prop') found = { kind: 'prop', target: h.target };
      else if (h) found = { kind: 'tile', target: { tx: h.tx, ty: h.ty }, virtue: null };
    } else {
      found = this.findTarget(room) || this.aimTile(room);
    }
    const vid = g.id;
    const power = grainPower(g);
    let ok = false;
    let pos = { x: this.x + Math.cos(this.aim) * 60, y: this.y + Math.sin(this.aim) * 60 };

    if (found && found.kind === 'enemy') {
      const e = found.target;
      pos = { x: e.x, y: e.y };
      if (e.type === 'vainling') {
        // A Vainling is a hole. Filling it is the only thing that works.
        e.filled = vid;
        Combat.kill(e, { from: this });
        G.pickups.push({ x: e.x, y: e.y, virtue: vid, life: 16, r: 10, vx: 0, vy: 0, source: 'still', potency: 1.8 });
        P.ring(e.x, e.y, 34, vcol(vid), 0.6, 4);
        emit('vainling:filled', { virtue: vid });
      } else {
        Combat.hit(e, Combat.BASE_DAMAGE * power * 0.8, { colour: vcol(vid), virtue: vid, from: this });
        Combat.applyPayload(e, VIRTUES[vid].payload.id, power * 2.2, this, {});
      }
      ok = true;
    } else {
      const tt = found && found.kind === 'tile' ? found.target : this.aimTilePos(room);
      if (tt) {
        pos = { x: tt.tx * TS + TS / 2, y: tt.ty * TS + TS / 2 };
        ok = this.setIntoTile(room, tt.tx, tt.ty, vid, power);
      }
      // the Vault lock
      if (room.lock && !room.lock.open && dist(pos.x, pos.y, room.lock.x, room.lock.y) < 46) {
        if (vid === room.lock.virtue) {
          room.lock.open = true;
          Sfx.play('door');
          P.ring(room.lock.x, room.lock.y, 60, vcol(vid), 0.8, 5);
          emit('vault:opened', { room });
          ok = true;
        } else {
          P.floatText(room.lock.x, room.lock.y - 26, 'wrong virtue', '#c9c2b3', 12, 1.2);
          Sfx.play('draw_deny');
        }
      }
    }

    if (!ok) { Sfx.play('draw_deny'); return; }
    this.slots[slotUsed] = null;
    Sfx.play('set', { pan: Combat.pan(pos.x) });
    P.glyphPuff(pos.x, pos.y, glyphOf(vid), vcol(vid), 0.9);
    G.makeNoise?.(8, this.x, this.y);
    emit('player:set', { virtue: vid });
  }

  aimTile(room) { const p = this.aimTilePos(room); return p ? { kind: 'tile', target: p, virtue: null } : null; }
  aimTilePos(room) {
    if (Cam.isFPS()) {
      const h = this.lookHit;
      return h ? { tx: h.tx ?? Math.floor(h.point[0]), ty: h.ty ?? Math.floor(h.point[2]) } : null;
    }
    for (let i = 2; i <= 12; i++) {
      const t = i / 12;
      const x = this.x + Math.cos(this.aim) * DRAW_RANGE * t;
      const y = this.y + Math.sin(this.aim) * DRAW_RANGE * t;
      const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
      if (!inBounds(tx, ty)) return null;
      const tile = room.tiles[tileIdx(tx, ty)];
      if (tile === T.PIT || tile === T.DRIFT || tile === T.WALL) return { tx, ty };
    }
    const x = this.x + Math.cos(this.aim) * 52, y = this.y + Math.sin(this.aim) * 52;
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    return inBounds(tx, ty) ? { tx, ty } : null;
  }

  setIntoTile(room, tx, ty, vid, power) {
    const i = tileIdx(tx, ty);
    const tile = room.tiles[i];
    const px = tx * TS + TS / 2, py = ty * TS + TS / 2;

    if (tile === T.PIT && vid === 'bind') {           // bridge the gap
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!inBounds(tx + dx, ty + dy)) continue;
        const j = tileIdx(tx + dx, ty + dy);
        if (room.tiles[j] === T.PIT) { room.tiles[j] = T.FLOOR; room.vain[j] = 0; }
      }
      P.ring(px, py, 30, vcol('bind'), 0.6, 4);
      return true;
    }
    if (tile === T.DRIFT && vid === 'heft') {         // anchor the floor
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!inBounds(tx + dx, ty + dy)) continue;
        const j = tileIdx(tx + dx, ty + dy);
        if (room.tiles[j] === T.DRIFT) room.tiles[j] = T.FLOOR;
      }
      P.ring(px, py, 30, vcol('heft'), 0.6, 4);
      return true;
    }
    if (tile === T.WALL && vid === 'rot') {           // rot a wall away
      room.tiles[i] = T.FLOOR;
      P.shards(px, py, 10, vcol('rot'));
      return true;
    }
    if (tile === T.FLOOR || tile === T.DRIFT) {       // lay a trap of your own
      Combat.spawnZone({
        owner: 'player', from: this, x: px, y: py, r: 10, maxR: 52, life: 6, grow: true, growTime: 0.4,
        tickRate: 0.5, dmg: Combat.BASE_DAMAGE * power * 0.28,
        payload: VIRTUES[vid].payload.id, power, col: vcol(vid), pcol: vcol(vid),
        virtue: vid, ground: true, form: 'set',
      });
      return true;
    }
    // restoring a drained prop
    for (const p of room.props) {
      if (p.drained && dist(p.x, p.y, px, py) < 26) {
        p.drained = false; p.virtue = vid;
        return true;
      }
    }
    return false;
  }

  doBraid() {
    const braid = this.currentBraid();
    if (!braid) { Sfx.play('draw_deny'); return; }
    const overripe = this.slots.some(g => isOverripe(g));
    this.braidCd = braid.cd * (hasMark('fluency') ? 0.85 : 1);

    // Marks that rewrite what a braid is worth.
    if (hasMark('purist') && braid.mods?.pure) braid.power *= 1.55;
    if (hasMark('polyglot')) {
      this._seen = this._seen || new Set();
      if (!this._seen.has(braid.key)) { this._seen.add(braid.key); G.polyglot = (G.polyglot || 0) + 0.02; }
      braid.power *= 1 + (G.polyglot || 0);
    }

    // Ground-targeted Forms (Slam, Bloom, Rift) land where the crosshair is
    // pointing, not at a fixed distance in front of you.
    let aimX = this.x + Math.cos(this.aim) * 190;
    let aimY = this.y + Math.sin(this.aim) * 190;
    if (Cam.isFPS() && this.lookHit) {
      aimX = this.lookHit.point[0] * TS;
      aimY = this.lookHit.point[2] * TS;
    }
    Combat.fire(this, braid, this.aim, aimX, aimY);
    if (hasMark('echo')) {
      this._echoN = (this._echoN || 0) + 1;
      if (this._echoN % 4 === 0) {
        setTimeout(() => {
          if (G.mode === 'playing' && !this.dead) Combat.fire(this, braid, this.aim, aimX, aimY);
        }, 160);
      }
    }

    // Braiding burns freshness out of both grains — using your build spends it.
    const cost = braid.cost * (hasMark('thrift') ? 0.7 : 1);
    for (const g of this.slots) {
      if (!g) continue;
      g.fresh = Math.max(0, g.fresh - cost);
    }
    if (overripe && !hasMark('ashblood')) {
      Combat.hurtPlayer(6, { trueDamage: true, from: 'overripe' });
      P.burst(this.x, this.y, 10, '#e2571f', { speed: 100, life: 0.5 });
    }
    this.lastBraidKey = braid.key;
    this.braidHistory.push(braid.key);
    if (this.braidHistory.length > 40) this.braidHistory.shift();
    G.stats.braids = (G.stats.braids || 0) + 1;
    G.makeNoise?.(G.pressure.noiseBraid ?? 30, this.x, this.y);
  }

  doVent() {
    const keep = hasMark('holdfast') ? this.slots[0] : null;
    const held = this.slots.filter(g => g && g !== keep);
    this.ventCd = held.length ? 0.9 : 1.25;
    this.iframes = Math.max(this.iframes, hasMark('flinch') ? 0.84 : 0.42);
    const mv = Input.moveVec();
    const ang = (mv.x || mv.y) ? Math.atan2(mv.y, mv.x) : this.aim;
    this.dash = { ang, t: 0.13, speed: 470, cut: false, hits: new Set(), col: '#ece4d3' };

    if (!held.length) { Sfx.play('dodge'); return; }
    Sfx.play('vent', { vol: 0.6 + held.length * 0.2 });
    Cam.shake(6); Cam.flash('#ece4d3', 0.18);

    for (const g of held) {
      const pw = grainPower(g) * (hasMark('bellows') ? 1.6 : 1.1);
      Combat.spawnZone({
        owner: 'player', from: this, x: this.x, y: this.y, r: 14, maxR: 104, life: 0.34,
        grow: true, once: true, dmg: Combat.BASE_DAMAGE * pw * 0.75,
        payload: VIRTUES[g.id].payload.id, power: pw,
        col: vcol(g.id), pcol: vcol(g.id), virtue: g.id, form: 'vent',
      });
      P.burst(this.x, this.y, 14, vcol(g.id), { speed: 200, life: 0.5, size: 3 });
    }
    this.slots = new Array(this.slotCount).fill(null);
    if (keep) this.slots[0] = keep;
    G.makeNoise?.(G.pressure.noiseVent ?? 50, this.x, this.y);
    emit('player:vented', { count: held.length });
  }

  collectPickups(dt) {
    for (let i = G.pickups.length - 1; i >= 0; i--) {
      const p = G.pickups[i];
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.92; p.vy *= 0.92;
      const d = dist(this.x, this.y, p.x, p.y);
      if (d < 90) {                        // magnetised
        const a = Math.atan2(this.y - p.y, this.x - p.x);
        p.vx += Math.cos(a) * 420 * dt; p.vy += Math.sin(a) * 420 * dt;
      }
      if (d < this.r + p.r) {
        this.takeGrain(makeGrain(p.virtue, p.source || 'quick', p.potency || 1));
        G.pickups.splice(i, 1);
        continue;
      }
      if (p.life <= 0) G.pickups.splice(i, 1);
    }
  }

  addSlot() {
    this.slotCount = Math.min(3, this.slotCount + 1);
    while (this.slots.length < this.slotCount) this.slots.push(null);
  }
}

// ---------------------------------------------------------------------------
// Drawing the Blank: an outline with nothing inside it, and the virtues it is
// currently borrowing orbiting where organs would be.
// ---------------------------------------------------------------------------
export function drawPlayer(ctx, p) {
  const t = p.wob;

  // draw beam
  if (p.drawing) {
    const tp = p.targetPos(p.drawing);
    const vid = p.drawVirtueOf(p.drawing);
    const k = p.drawing.t / p.drawing.need;
    ctx.save();
    ctx.strokeStyle = alpha(vcol(vid), 0.35 + k * 0.5);
    ctx.lineWidth = 1.5 + k * 3;
    ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = -t * 40;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = vcol(vid); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(tp.x, tp.y, 13 + Math.sin(t * 18) * 1.5, -Math.PI / 2, -Math.PI / 2 + TAU * k);
    ctx.stroke();
    ctx.restore();
  }

  Combat.drawRay(ctx, p);

  // tether from a Snare braid
  if (p.tether) {
    ctx.strokeStyle = alpha(vcol('bind'), 0.6);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.tether.x, p.tether.y); ctx.stroke();
  }

  ctx.save();
  ctx.translate(p.x, p.y);

  // shadow / absence
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.ellipse(0, 7, 9, 4, 0, 0, TAU); ctx.fill();

  const flash = p.hurtFlash > 0 ? 1 : 0;
  const iframe = p.iframes > 0 && Math.floor(p.iframes * 22) % 2 === 0;
  const bodyCol = flash ? '#ffffff' : '#ece4d3';

  // The body is a hole: fill it with the void colour, outline it in chalk.
  ctx.beginPath();
  const rr = 9;
  for (let i = 0; i <= 12; i++) {
    const a = i / 12 * TAU;
    const w = 1 + Math.sin(a * 3 + t * 2.4) * 0.06;
    const x = Math.cos(a) * rr * w, y = Math.sin(a) * rr * 1.18 * w - 2;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = p.cloak > 0 ? 'rgba(10,10,14,.45)' : '#0b0a10';
  ctx.fill();
  ctx.lineWidth = iframe ? 3 : 2;
  ctx.strokeStyle = p.cloak > 0 ? alpha(bodyCol, 0.4) : bodyCol;
  ctx.stroke();

  // aim mark — a short chalk stroke, not a reticle
  ctx.rotate(p.aim);
  ctx.strokeStyle = alpha(bodyCol, 0.8);
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(15, 0); ctx.stroke();
  ctx.restore();

  // orbiting grains
  const held = p.slots.filter(Boolean);
  held.forEach((g, i) => {
    const a = t * 1.6 + i * (TAU / Math.max(1, held.length));
    const rad = 19 + Math.sin(t * 3 + i) * 1.6;
    const x = p.x + Math.cos(a) * rad, y = p.y + Math.sin(a) * rad * 0.7 - 4;
    const c = g.soured ? '#6b6b6b' : vcol(g.id);
    const pulse = isOverripe(g) ? 0.5 + Math.abs(Math.sin(t * 9)) * 0.5 : 1;
    ctx.globalAlpha = pulse;
    if (showGlyphs()) drawGlyph(ctx, glyphOf(g.id), x, y, 5, c, 1.8);
    else { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 3.4, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
  });
}

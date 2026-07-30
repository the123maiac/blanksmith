// RUN — the orchestrator.
//
// Owns: starting a descent, region and room transitions, the per-region
// systemic pressure, win/lose, and the suspended-run snapshot. Everything else
// is a system this file calls in order.

import { G, resetEntities, aliveEnemies, blockingEnemies, hasMark } from './state.js';
import { Player } from './player.js';
import * as Enemies from './enemies.js';
import * as Bosses from './bosses.js';
import * as Combat from './combat.js';
import * as Director from './director.js';
import * as Prog from './progression.js';
import * as Ach from './achievements.js';
import * as Cutscene from './cutscene.js';
import { RNG, makeSeedWord } from '../core/rng.js';
import { DESCENT, REGIONS, region as regionOf } from '../world/regions.js';
import {
  generateRegion, buildRoom, TS, T, RW, RH, ROOM_W, ROOM_H, tileIdx,
  inBounds, randomFloorPx, tileAtPx,
} from '../world/gen.js';
import { makeGrain, VIRTUE_IDS } from '../world/virtues.js';
import * as Music from '../audio/music.js';
import * as Sfx from '../audio/sfx.js';
import * as Cam from '../render/camera.js';
import * as P from '../render/particles.js';
import { vcol } from '../render/palette.js';
import { emit, on } from '../core/events.js';
import { profile, markDirty, saveRun, loadRun, clearRun, bumpStat, maxStat } from '../core/save.js';
import { clamp, dist, damp, TAU } from '../core/math.js';

const OPP = { n: 's', s: 'n', e: 'w', w: 'e' };
const DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

// ---------------------------------------------------------------------------
export function startRun(opts = {}) {
  const seed = opts.seed || makeSeedWord(new RNG(Date.now()));
  G.seed = seed;
  G.rng = new RNG(seed);
  G.reckoning = opts.reckoning || 0;
  G.time = 0; G.roomTime = 0;
  G.marks = [];
  G.tithe = 0;
  G.ending = null;
  G.flags = {};
  G.potencyBonus = 0;
  G.stats = { kills: 0, virtuesDrawn: 0, braids: 0, propsDrained: 0, rooms: 0, damage: 0 };
  G.director = Director.create();
  G.pressure = {};
  resetEntities();

  const startId = opts.region || 'chalk';
  G.regionIdx = Math.max(0, DESCENT.indexOf(startId));

  G.player = new Player(ROOM_W / 2, ROOM_H / 2);
  Prog.applyLedgerToRun(G.player);
  if (profile().unlocks.includes('startgrain')) {
    G.player.takeGrain(makeGrain(opts.startVirtue || 'bind', 'still', 1));
  }
  Ach.beginRun();
  bumpStat('runs', 1);

  enterRegion(DESCENT[G.regionIdx]);
  G.mode = 'playing';
  emit('run:started', { seed, region: G.regionId });
  return G;
}

export function enterRegion(id) {
  const reg = REGIONS[id];
  G.regionId = id;
  G.regionIdx = Math.max(0, DESCENT.indexOf(id));
  G.map = generateRegion(id, G.rng.int(0x7fffffff), { reckoning: G.reckoning });
  G.pressure = pressureFor(reg);
  resetEntities();
  Music.setTheme(reg.theme);
  emit('region:entered', { region: reg });
  enterRoom(G.map.start, null);
  // Chapter card + establishing shot, once per profile per region. The opening
  // takes precedence on the very first descent.
  if (!Cutscene.play('opening', { onDone: () => Cutscene.play(id) })) Cutscene.play(id);
  maxStat('bestDepth', G.regionIdx + 1);
  profile().stats.deepestRegion = reg.name;
  markDirty();
}

function pressureFor(reg) {
  const p = { kind: reg.pressure, banned: [] };
  switch (reg.pressure) {
    case 'tide': p.tide = 0; p.tideT = 0; p.tidePhase = 'out'; break;
    case 'heat': p.heat = 0; break;
    case 'rot': p.rotT = 0; break;
    case 'noise': p.noise = 0; p.noiseBraid = reg.noise.braid; p.noiseVent = reg.noise.vent; break;
    case 'drift': p.driftAng = Math.random() * TAU; p.driftStrength = reg.drift.strength; p.gustT = 0; break;
    case 'vain': p.sourMul = 2; break;
    case 'tithe': p.banned = []; break;
  }
  return p;
}

// ---------------------------------------------------------------------------
export function enterRoom(key, fromDir) {
  const room = G.map.rooms.get(key);
  if (!room) return;
  buildRoom(G.map, room, G.regionIdx);
  G.room = room;
  G.roomKey = key;
  G.roomTime = 0;
  resetEntities();
  P.clear();
  P.clearText();

  // place the player just inside the door they came through
  const p = G.player;
  if (fromDir) {
    const cx = (RW >> 1) * TS + TS / 2, cy = (RH >> 1) * TS + TS / 2;
    if (fromDir === 'n') { p.x = cx; p.y = ROOM_H - TS * 3; }
    else if (fromDir === 's') { p.x = cx; p.y = TS * 3; }
    else if (fromDir === 'w') { p.x = ROOM_W - TS * 3; p.y = cy; }
    else { p.x = TS * 3; p.y = cy; }
  } else {
    p.x = ROOM_W / 2; p.y = ROOM_H / 2;
  }
  p.vx = p.vy = 0;
  // Boss arenas are fought across the whole room, so pull the camera back far
  // enough that the thing you are fighting is never off-screen.
  Cam.setZoom(room.type === 'boss' ? 0.76 : 1);
  Cam.snap(p.x, p.y);

  room.visited = true;
  G.director.lastRoomDamage = 0;
  G.stats.rooms++;

  if (room.type === 'boss' && !room.cleared) {
    const bid = REGIONS[G.regionId].boss;
    Bosses.spawnBoss(bid, ROOM_W / 2, ROOM_H / 2 - 60);
    Music.setIntensity(1);
    Music.sting();
    emit('boss:intro', { boss: G.boss, def: Bosses.BOSSES[bid] });
    // The boss is on screen and the fight has not started: introduce it.
    Cutscene.play('boss_' + bid);
  } else if (!room.cleared && (room.type === 'fight' || room.type === 'vault')) {
    const plan = Director.planRoom(G.director, room, G.regionId, G.rng);
    Director.spawnPlan(plan, room, G.rng);
    room.plannedCount = aliveEnemies();
  }

  if (hasMark('debt')) {
    for (let i = 0; i < p.slotCount; i++) {
      const g = makeGrain(G.rng.pick(VIRTUE_IDS), 'quick', 1);
      g.fresh = 0.5;
      p.slots[i] = g;
    }
  }
  if (room.lore && !room.loreRead) {
    room.loreRead = true;
    emit('lore:read', { text: room.lore });
    emit('toast', room.lore);
  }
  emit('room:entered', { room });
  snapshot();
}

// ---------------------------------------------------------------------------
export function update(dt) {
  if (G.mode !== 'playing') return;
  const p = G.player;
  if (!p) return;

  // A cutscene freezes the simulation. Nothing should be able to kill you
  // during a speech you did not ask for.
  if (Cutscene.active()) { Cutscene.update(dt); return; }

  G.time += dt;
  G.roomTime += dt;

  if (G.hitstop > 0) { G.hitstop -= dt; return; }

  p.update(dt, G.room);
  Enemies.update(dt);
  Combat.updateShots(dt);
  Combat.updateZones(dt);
  updatePressure(dt);
  updateProps(dt);

  Music.setIntensity(Director.intensity(G.director));
  G.intensity = Director.intensity(G.director);

  checkRoomClear();
  checkDoors();
  checkExit();

  if (p.hp <= 0 && !p.dead) {
    p.dead = true;
    endRun(false);
  }
}

// --- per-region pressure ----------------------------------------------------
function updatePressure(dt) {
  const pr = G.pressure;
  const p = G.player;
  const reg = REGIONS[G.regionId];

  switch (pr.kind) {
    case 'tide': {
      pr.tideT += dt;
      const c = reg.tide;
      const cycle = c.rise + c.dwell + c.rise;
      const t = pr.tideT % cycle;
      const prev = pr.tide;
      if (t < c.rise) pr.tide = t / c.rise;
      else if (t < c.rise + c.dwell) pr.tide = 1;
      else pr.tide = 1 - (t - c.rise - c.dwell) / c.rise;
      if (prev < 0.05 && pr.tide >= 0.05) Sfx.play('tide');
      // The tide line sweeps up the room; anything under it is being stripped.
      const line = ROOM_H - pr.tide * ROOM_H * 0.72;
      pr.tideLine = line;
      if (p.y > line) {
        pr.tideAcc = (pr.tideAcc || 0) + dt;
        for (const g of p.slots) if (g) g.fresh = Math.max(0, g.fresh - dt * 0.16);
        if (pr.tideAcc > 0.7) { pr.tideAcc = 0; Combat.hurtPlayer(4, { from: 'tide' }); }
      }
      break;
    }
    case 'heat': {
      const t = tileAtPx(G.room, p.x, p.y);
      const near = countNearHazard(p.x, p.y);
      pr.heat = clamp(pr.heat + (near * reg.heat.gain * 0.25 - reg.heat.drain) * dt, 0, 100);
      if (t === T.HAZARD) pr.heat = clamp(pr.heat + reg.heat.gain * dt, 0, 100);
      if (pr.heat >= 100) {
        pr.heatAcc = (pr.heatAcc || 0) + dt;
        if (pr.heatAcc > 0.6) { pr.heatAcc = 0; Combat.hurtPlayer(reg.heat.damage, { from: 'heat' }); Cam.flash('#e2571f', 0.2); }
      }
      break;
    }
    case 'rot': {
      const room = G.room;
      for (let i = room.rotSeeds.length - 1; i >= 0; i--) {
        const s = room.rotSeeds[i];
        s.t += dt;
        if (s.t < s.mature) continue;
        const tx = Math.floor(s.x / TS), ty = Math.floor(s.y / TS);
        if (inBounds(tx, ty)) {
          const j = tileIdx(tx, ty);
          if (room.tiles[j] === T.FLOOR || room.tiles[j] === T.DRIFT) {
            room.tiles[j] = T.HAZARD;
            room.virt[j] = VIRTUE_IDS.indexOf('rot') + 1;
            P.burst(s.x, s.y, 6, vcol('rot'), { speed: 40, life: 0.6 });
          }
        }
        room.rotSeeds.splice(i, 1);
        // rot begets rot
        if (Math.random() < reg.rotspread.rate) {
          const a = Math.random() * TAU;
          room.rotSeeds.push({ x: s.x + Math.cos(a) * TS * 1.6, y: s.y + Math.sin(a) * TS * 1.6, t: 0, mature: 2.6 });
        }
      }
      break;
    }
    case 'noise': {
      pr.noise = Math.max(0, pr.noise - reg.noise.decay * dt);
      break;
    }
    case 'drift': {
      pr.gustT += dt;
      if (pr.gustT > reg.drift.gust) {
        pr.gustT = 0;
        pr.driftAng += (Math.random() - 0.5) * 2.2;
        Sfx.play('tide');
        emit('toast', 'the wind turns');
      }
      break;
    }
  }
}

function countNearHazard(x, y) {
  const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
  let n = 0;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    if (!inBounds(tx + dx, ty + dy)) continue;
    if (G.room.tiles[tileIdx(tx + dx, ty + dy)] === T.HAZARD) n++;
  }
  return n;
}

/** Noise is produced by the player's own loud verbs; only the Vault listens. */
G.makeNoise = (amount, x, y) => {
  const pr = G.pressure;
  if (pr.kind !== 'noise') return;
  const mul = hasMark('quiet') ? 0.5 : 1;
  pr.noise = Math.min(120, pr.noise + amount * mul);
  if (pr.noise > (REGIONS[G.regionId].noise?.wake || 60) && !pr.woke) {
    pr.woke = true;
    emit('toast', 'the Vault has heard you');
    Sfx.play('secret');
  }
};

function updateProps(dt) {
  if (!hasMark('reclaim')) return;
  for (const p of G.room.props) {
    if (!p.drained || p.eaten) continue;
    p.refill = (p.refill || 0) + dt;
    if (p.refill > 22) { p.refill = 0; p.drained = false; }
  }
}

// --- room flow --------------------------------------------------------------
function checkRoomClear() {
  const room = G.room;
  if (room.cleared) return;
  if (room.type === 'boss') {
    if (G.boss && G.boss.dead) {
      room.cleared = true;
      onBossFelled();
    }
    return;
  }
  if (room.type !== 'fight' && room.type !== 'vault') { room.cleared = true; return; }
  if (blockingEnemies() > 0) return;
  room.cleared = true;
  const killed = (room.plannedCount || 0);
  Director.roomCleared(G.director, G.roomTime);
  G.tithe += 8 + G.regionIdx * 4;
  emit('room:cleared', { room, damage: G.director.lastRoomDamage, killed, total: room.plannedCount || 0 });
  if (room.props.length && room.props.every(p => p.drained || p.eaten)) emit('room:allDrained', { room });
  if (hasMark('harvest') && G.director.lastRoomDamage === 0) {
    const v = room.props[0]?.virtue || 'bind';
    G.pickups.push({ x: G.player.x + 30, y: G.player.y, virtue: v, life: 20, r: 9, vx: 0, vy: 0, source: 'still', potency: 1.2 });
  }
  Sfx.play('door');
}

function onBossFelled() {
  const type = G.boss.type;
  bumpStat('bossesFelled', 1);
  G.tithe += 90 + G.regionIdx * 30;
  emit('boss:felled', { type, boss: G.boss });
  Cam.flash('#ece4d3', 0.6);
  Cam.shake(14);
  // The way down opens in the middle of the arena.
  const cx = ROOM_W / 2, cy = ROOM_H / 2;
  const tx = Math.floor(cx / TS), ty = Math.floor(cy / TS);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (inBounds(tx + dx, ty + dy)) G.room.tiles[tileIdx(tx + dx, ty + dy)] = T.EXIT;
  }
  G.room.exit = { x: cx, y: cy };
  Music.setIntensity(0.2);
  if (type === 'assay') {
    // the ending is a choice made at the engine itself
    G.flags.atAssay = true;
  }
}

function checkDoors() {
  const room = G.room;
  if (!room.cleared && (room.type === 'fight' || room.type === 'boss' || room.type === 'vault')) return;
  if (room.type === 'vault' && room.lock && !room.lock.open) return;
  const p = G.player;
  const m = TS * 1.6;
  let dir = null;
  if (p.y < m) dir = 'n';
  else if (p.y > ROOM_H - m) dir = 's';
  else if (p.x < m) dir = 'w';
  else if (p.x > ROOM_W - m) dir = 'e';
  if (!dir || !room.doors[dir]) return;
  const [dx, dy] = DIRS[dir];
  const key = `${room.gx + dx},${room.gy + dy}`;
  if (!G.map.rooms.has(key)) return;
  Sfx.play('door');
  enterRoom(key, dir);
}

function checkExit() {
  const room = G.room;
  if (!room.exit) return;
  if (dist(G.player.x, G.player.y, room.exit.x, room.exit.y) > 26) return;
  room.exit = null;
  if (G.flags.atAssay) { offerEnding(); return; }
  emit('region:cleared', { region: G.regionId });
  descend();
}

export function descend() {
  const next = G.regionIdx + 1;
  if (next >= DESCENT.length) { offerEnding(); return; }
  G.mode = 'marks';
  const offers = Prog.offerMarks(G.rng, Prog.markOffers());
  emit('marks:offer', { offers, next: DESCENT[next] });
}

export function chooseMark(mark) {
  if (mark) Prog.takeMark(mark);
  const next = G.regionIdx + 1;
  G.mode = 'playing';
  // Nulls' Row: only for players who have filled a Vainling and bought the door.
  if (DESCENT[next] === 'assay' && profile().unlocks.includes('nulls')
    && G.flags.filledVainling && !G.flags.visitedNulls) {
    G.flags.visitedNulls = true;
    G.regionIdx = next;
    enterRegion('nulls');
    emit('toast', "a door that should not be there — Nulls' Row");
    return;
  }
  enterRegion(DESCENT[next]);
}

function offerEnding() {
  G.mode = 'end';
  const canBreak = G.flags.visitedNulls || G.flags.brokeFirstBlank;
  emit('run:ending', { canBreak });
}

export function pickEnding(id) {
  G.ending = id;
  endRun(true);
}

// ---------------------------------------------------------------------------
export function endRun(won) {
  const p = profile();
  const earned = Math.round(G.tithe * (won ? 1.6 : 1));
  p.tithe += earned;
  bumpStat(won ? 'wins' : 'deaths', 1);
  bumpStat('timePlayed', Math.round(G.time));
  bumpStat('virtuesDrawn', G.stats.virtuesDrawn || 0);
  bumpStat('braids', G.stats.braids || 0);
  bumpStat('propsDrained', G.stats.propsDrained || 0);
  if (won) {
    p.endings[G.ending || 'repay'] = true;
    maxStat('bestReckoning', G.reckoning);
  }
  markDirty();
  clearRun();
  G.mode = 'end';
  Music.setIntensity(won ? 0.15 : 0);
  emit(won ? 'run:won' : 'run:lost', {
    ending: G.ending, reckoning: G.reckoning, tithe: earned,
    depth: G.regionIdx + 1, time: G.time, seed: G.seed,
  });
}

export function abandon() {
  endRun(false);
}

// --- suspended run ----------------------------------------------------------
export function snapshot() {
  if (G.mode !== 'playing' || !G.player) return;
  saveRun({
    v: 1, seed: G.seed, regionIdx: G.regionIdx, regionId: G.regionId,
    roomKey: G.roomKey, reckoning: G.reckoning, tithe: G.tithe,
    marks: G.marks.filter(Boolean).map(m => m.id),
    hp: G.player.hp, hpMax: G.player.hpMax, slotCount: G.player.slotCount,
    slots: G.player.slots.map(g => g ? { id: g.id, source: g.source, fresh: g.fresh, potency: g.potency } : null),
    stats: G.stats, time: G.time, flags: G.flags,
    visited: [...G.map.rooms.values()].filter(r => r.visited).map(r => r.key),
    cleared: [...G.map.rooms.values()].filter(r => r.cleared).map(r => r.key),
  });
}

export function resume() {
  const s = loadRun();
  if (!s) return false;
  startRun({ seed: s.seed, reckoning: s.reckoning, region: s.regionId });
  G.tithe = s.tithe || 0;
  G.time = s.time || 0;
  G.flags = s.flags || {};
  G.stats = s.stats || G.stats;
  for (const id of s.marks || []) {
    const m = Prog.MARK_BY_ID[id];
    if (m) { G.marks.push(m); m.apply?.(); }
  }
  G.player.hpMax = s.hpMax; G.player.hp = s.hp;
  G.player.slotCount = s.slotCount || 2;
  G.player.slots = (s.slots || []).map(g => g ? { ...g, soured: g.fresh <= 0 } : null);
  while (G.player.slots.length < G.player.slotCount) G.player.slots.push(null);
  for (const k of s.cleared || []) { const r = G.map.rooms.get(k); if (r) { buildRoom(G.map, r, G.regionIdx); r.cleared = true; } }
  for (const k of s.visited || []) { const r = G.map.rooms.get(k); if (r) r.visited = true; }
  if (G.map.rooms.has(s.roomKey)) enterRoom(s.roomKey, null);
  G.mode = 'playing';
  return true;
}

// --- wiring -----------------------------------------------------------------
export function install() {
  Combat.setBossHooks({
    damageMul: (b, opts) => Bosses.bossDamageMul(b, opts),
    onDamaged: (b, opts) => Bosses.bossOnDamaged(b, opts),
  });
  on('enemy:killed', () => { G.stats.kills = (G.stats.kills || 0) + 1; G.tithe += 2; });
  on('vainling:filled', () => { G.flags.filledVainling = true; G.tithe += 25; });
  on('secret:opened', () => { G.tithe += 20; });
  on('player:hurt', ({ amount }) => { G.stats.damage = (G.stats.damage || 0) + amount; });
  Director.install();
  Ach.install();
}

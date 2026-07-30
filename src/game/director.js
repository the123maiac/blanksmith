// THE DIRECTOR — "the Vain learns"
//
// Two jobs, and it is honest about both:
//
// 1. PRESSURE. It watches how badly the last few rooms went (damage taken,
//    clear time, how often you were nearly dead) and moves the spawn budget a
//    little, within hard caps. It never scales enemy stats behind your back —
//    only how many and which ones.
//
// 2. SATURATION. It keeps a histogram of the Payload virtues you actually use.
//    When one dominates, new enemies start arriving *saturated* in it: they take
//    65% less from that virtue and wear its glyph on a dashed ring, so the
//    counter-play is visible before the first hit. Beating saturation means
//    switching braids, which is the skill the whole game is teaching.
//
// The player can always read the state of both systems: saturation is drawn on
// the enemy, pressure is drawn on the run banner.

import { G } from './state.js';
import { VIRTUE_IDS } from '../world/virtues.js';
import { REGIONS } from '../world/regions.js';
import { on } from '../core/events.js';
import * as Enemies from './enemies.js';
import { RNG } from '../core/rng.js';

export function create() {
  return {
    payloadUse: Object.fromEntries(VIRTUE_IDS.map(v => [v, 0])),
    formUse: Object.fromEntries(VIRTUE_IDS.map(v => [v, 0])),
    braidKeys: {},
    totalBraids: 0,
    heat: 0.5,             // 0 = struggling, 1 = dominating
    roomsCleared: 0,
    lastRoomDamage: 0,
    lastRoomTime: 0,
    saturationLevel: 0,    // how aggressively it counters
    nearDeaths: 0,
    perfectRooms: 0,
  };
}

export function install() {
  on('player:braided', ({ braid }) => {
    const d = G.director;
    if (!d || !braid) return;
    d.totalBraids++;
    if (braid.payloadV) d.payloadUse[braid.payloadV.id]++;
    if (braid.formV) d.formUse[braid.formV.id]++;
    d.braidKeys[braid.key] = (d.braidKeys[braid.key] || 0) + 1;
    G.stats.braidsUsed = G.stats.braidsUsed || {};
    G.stats.braidsUsed[braid.key] = (G.stats.braidsUsed[braid.key] || 0) + 1;
    G.stats.favouriteVirtue = favourite(d);
  });
  on('player:hurt', ({ amount }) => {
    const d = G.director;
    if (!d) return;
    d.lastRoomDamage += amount;
    if (G.player && G.player.hp < 22) d.nearDeaths++;
  });
}

/** The Payload virtue the player leans on hardest. */
export function favourite(d) {
  let best = null, bv = 0;
  for (const v of VIRTUE_IDS) {
    if (d.payloadUse[v] > bv) { bv = d.payloadUse[v]; best = v; }
  }
  return best;
}
/** Share of the player's braids that use their favourite payload, 0..1. */
export function dominance(d) {
  if (d.totalBraids < 6) return 0;
  const f = favourite(d);
  return f ? d.payloadUse[f] / d.totalBraids : 0;
}
/** How many distinct braids the player has ever thrown — the breadth score. */
export const breadth = d => Object.keys(d.braidKeys).length;

export function roomCleared(d, seconds) {
  d.roomsCleared++;
  d.lastRoomTime = seconds;
  const tookDamage = d.lastRoomDamage;
  if (tookDamage === 0) d.perfectRooms++;

  // Heat: fast + unhurt pushes it up, slow + bloodied pulls it down.
  const speedScore = seconds < 22 ? 0.12 : seconds > 60 ? -0.1 : 0;
  const painScore = tookDamage > 45 ? -0.16 : tookDamage < 12 ? 0.1 : 0;
  d.heat = Math.max(0.15, Math.min(1, d.heat + speedScore + painScore));
  d.lastRoomDamage = 0;

  const dom = dominance(d);
  d.saturationLevel = dom > 0.55 ? Math.min(1, (dom - 0.55) / 0.35) : 0;
}

/** How many enemies this room gets, and of what. */
export function planRoom(d, room, regionId, rng = new RNG(Date.now())) {
  const reg = REGIONS[regionId];
  const depth = G.regionIdx;
  const base = 3 + Math.floor(depth * 0.8) + (G.reckoning || 0) * 0.5;
  const budget = Math.max(2, Math.round(base * (0.75 + d.heat * 0.55)));

  const table = Object.entries(reg.enemies).map(([id, w]) => ({ id, w }));
  const out = [];
  const fav = favourite(d);
  const witness = G.marks.some(m => m.id === 'witness');
  const satChance = witness ? 0 : d.saturationLevel * 0.55;
  const total = witness ? Math.round(budget * 1.25) : budget;

  for (let i = 0; i < total; i++) {
    const pick = rng.weighted(table);
    const elite = rng.chance(Math.min(0.22, 0.04 + depth * 0.02 + d.heat * 0.08)) && i > 0;
    out.push({
      type: pick.id,
      elite,
      saturation: fav && rng.chance(satChance) ? fav : null,
    });
  }
  // A well-behaved room always has at least one thing worth drawing from.
  if (!out.some(o => Enemies.DEFS[o.type]?.virtue)) out[0].type = reg.elite;
  return out;
}

export function spawnPlan(plan, room, rng) {
  const spots = room.spawns.length ? room.spawns : [{ x: 400, y: 300 }];
  let gid = 1;
  plan.forEach((p, i) => {
    const s = spots[i % spots.length];
    const jitterX = (rng.next() - 0.5) * 60, jitterY = (rng.next() - 0.5) * 60;
    const def = Enemies.DEFS[p.type];
    const n = def?.group || 1;
    for (let k = 0; k < n; k++) {
      Enemies.spawn(p.type, s.x + jitterX + k * 26, s.y + jitterY + k * 14, {
        elite: p.elite && k === 0,
        saturation: p.saturation,
        groupId: gid,
      });
    }
    gid++;
  });
}

/** Music intensity: threat present, weighted by how much of it is close. */
export function intensity(d) {
  if (!G.player) return 0;
  if (G.boss && !G.boss.dead) return 1;
  let threat = 0;
  for (const e of G.enemies) {
    if (e.dead) continue;
    const dd = Math.hypot(e.x - G.player.x, e.y - G.player.y);
    threat += dd < 200 ? 1 : dd < 420 ? 0.55 : 0.25;
  }
  const hpPart = 1 - G.player.hp / G.player.hpMax;
  return Math.max(0, Math.min(1, threat / 6 * 0.8 + hpPart * 0.3));
}

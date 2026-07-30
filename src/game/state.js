// The one mutable object every system reads. Keeping it in a leaf module (this
// file imports nothing from the game) is what stops player/combat/enemies from
// forming an import cycle.

export const G = {
  mode: 'title',            // title | playing | paused | marks | end
  seed: '',
  rng: null,

  map: null,                // current region layout
  room: null,               // current room
  roomKey: '',
  regionIdx: 0,
  regionId: 'chalk',
  reckoning: 0,             // post-game difficulty tier

  player: null,
  enemies: [],
  shots: [],
  zones: [],
  pickups: [],
  decals: [],

  boss: null,
  time: 0,                  // seconds since run start
  roomTime: 0,
  hitstop: 0,
  intensity: 0,             // drives the score

  pressure: {},             // per-region systemic state
  marks: [],                // in-run upgrades
  stats: null,
  director: null,
  tithe: 0,                 // earned this run
  ending: null,
  flags: {},                // one-shot run flags (secrets found, etc.)
};

export function resetEntities() {
  G.enemies.length = 0;
  G.shots.length = 0;
  G.zones.length = 0;
  G.pickups.length = 0;
  G.decals.length = 0;
  G.boss = null;
}

export const hasMark = id => G.marks.some(m => m.id === id);
export const markLevel = id => G.marks.filter(m => m.id === id).length;

export function nearestEnemy(x, y, maxD = 1e9, filter = null) {
  let best = null, bd = maxD * maxD;
  for (const e of G.enemies) {
    if (e.dead || (filter && !filter(e))) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
export function enemiesInRadius(x, y, r, out = []) {
  out.length = 0;
  const r2 = r * r;
  for (const e of G.enemies) {
    if (e.dead) continue;
    if ((e.x - x) ** 2 + (e.y - y) ** 2 <= r2 + e.r * e.r) out.push(e);
  }
  return out;
}
export const aliveEnemies = () => G.enemies.filter(e => !e.dead).length;
/** Enemies that actually hold a door shut — Vainlings never do. */
export const blockingEnemies = () =>
  G.enemies.filter(e => !e.dead && !e.def?.optional).length;

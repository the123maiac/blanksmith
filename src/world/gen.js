// PROCEDURAL GENERATION
//
// Two layers:
//   1. Region layout — a random walk over a small grid produces a room graph.
//      The furthest room from the start becomes the boss; one branch tip becomes
//      a Vein (virtue-dense, no enemies), one becomes a Vault (a lock that only
//      opens if you *Set* a specific virtue into it), and one wall somewhere in
//      the region is quietly a Margin: a secret room reachable only by drawing
//      the Bind out of it.
//   2. Room interiors — door lanes are carved first and never built over, so a
//      room is always traversable no matter how the blobs land.

import { RNG } from '../core/rng.js';
import { REGIONS, virtueBag } from './regions.js';
import { VIRTUE_IDS, VIRTUES } from './virtues.js';

export const TS = 24;                 // tile size, px
export const RW = 40;                 // room size, tiles
export const RH = 26;
export const ROOM_W = RW * TS;
export const ROOM_H = RH * TS;

export const T = { FLOOR: 0, WALL: 1, PIT: 2, HAZARD: 3, DOOR: 4, DRIFT: 5, EXIT: 6 };
export const SOLID = t => t === T.WALL;
export const VOIDISH = t => t === T.PIT;

const DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const OPP = { n: 's', s: 'n', e: 'w', w: 'e' };

const vIndex = id => VIRTUE_IDS.indexOf(id) + 1;
export const vFromIndex = i => (i > 0 ? VIRTUE_IDS[i - 1] : null);

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------
export function generateRegion(regionId, seed, opts = {}) {
  const reg = REGIONS[regionId];
  const rng = new RNG(seed);
  const count = reg.rooms[0] + rng.int(reg.rooms[1] - reg.rooms[0] + 1);

  const placed = new Map();
  const key = (x, y) => `${x},${y}`;
  const add = (x, y, type) => {
    const r = { gx: x, gy: y, key: key(x, y), type, doors: {}, built: false, cleared: false, visited: false };
    placed.set(r.key, r);
    return r;
  };

  const start = add(0, 0, 'start');
  let frontier = [start];
  while (placed.size < count) {
    const from = rng.pick(frontier);
    const dirs = rng.shuffle(Object.keys(DIRS));
    let grew = false;
    for (const d of dirs) {
      const [dx, dy] = DIRS[d];
      const nx = from.gx + dx, ny = from.gy + dy;
      if (Math.abs(nx) > 3 || Math.abs(ny) > 3) continue;
      if (placed.has(key(nx, ny))) continue;
      const r = add(nx, ny, 'fight');
      from.doors[d] = true; r.doors[OPP[d]] = true;
      frontier.push(r);
      grew = true;
      break;
    }
    if (!grew) {
      frontier = frontier.filter(r => r !== from);
      if (!frontier.length) frontier = [...placed.values()];
    }
  }

  // A couple of extra doors so the map is a graph, not a tree: loops make the
  // route back through a cleared region feel like a choice.
  for (const r of placed.values()) {
    if (!rng.chance(0.28)) continue;
    for (const d of rng.shuffle(Object.keys(DIRS))) {
      const [dx, dy] = DIRS[d];
      const other = placed.get(key(r.gx + dx, r.gy + dy));
      if (other && !r.doors[d]) { r.doors[d] = true; other.doors[OPP[d]] = true; break; }
    }
  }

  // Distance from start -> pick special rooms.
  const dist = bfs(placed, start);
  const byDist = [...placed.values()].filter(r => r !== start).sort((a, b) => dist[b.key] - dist[a.key]);
  if (byDist.length) byDist[0].type = 'boss';
  const rest = byDist.slice(1);
  if (rest.length) rest[rng.int(Math.min(3, rest.length))].type = 'vein';
  const vaultPool = rest.filter(r => r.type === 'fight');
  if (vaultPool.length && !reg.secret) rng.pick(vaultPool).type = 'vault';

  // The Margin: a secret room budded off a random non-boss room.
  const marginHosts = [...placed.values()].filter(r => r.type === 'fight');
  if (marginHosts.length && rng.chance(reg.secret ? 0.4 : 0.85)) {
    const host = rng.pick(marginHosts);
    for (const d of rng.shuffle(Object.keys(DIRS))) {
      const [dx, dy] = DIRS[d];
      const nx = host.gx + dx, ny = host.gy + dy;
      if (placed.has(key(nx, ny)) || Math.abs(nx) > 4 || Math.abs(ny) > 4) continue;
      const m = add(nx, ny, 'margin');
      host.doors[d] = 'secret'; m.doors[OPP[d]] = true;
      break;
    }
  }

  return {
    id: regionId, reg, seed, rng,
    rooms: placed,
    start: start.key,
    boss: byDist[0]?.key || start.key,
    dist,
    lockVirtue: rng.pick(Object.keys(reg.virtues).length ? Object.keys(reg.virtues) : VIRTUE_IDS),
  };
}

function bfs(rooms, from) {
  const d = { [from.key]: 0 };
  const q = [from];
  while (q.length) {
    const r = q.shift();
    for (const [dir, on] of Object.entries(r.doors)) {
      if (!on) continue;
      const [dx, dy] = DIRS[dir];
      const n = rooms.get(`${r.gx + dx},${r.gy + dy}`);
      if (n && d[n.key] === undefined) { d[n.key] = d[r.key] + 1; q.push(n); }
    }
  }
  return d;
}

// ---------------------------------------------------------------------------
// Room interiors
// ---------------------------------------------------------------------------
export function buildRoom(map, room, depthSeed = 0) {
  if (room.built) return room;
  const reg = map.reg;
  const rng = new RNG(hash(map.seed, room.gx, room.gy, depthSeed));
  const tiles = new Uint8Array(RW * RH);
  const virt = new Uint8Array(RW * RH);
  const vain = new Uint8Array(RW * RH);
  const idx = (x, y) => y * RW + x;

  // solid block, then carve the play area
  tiles.fill(T.WALL);
  for (let y = 2; y < RH - 2; y++) for (let x = 2; x < RW - 2; x++) tiles[idx(x, y)] = T.FLOOR;

  const cx = RW >> 1, cy = RH >> 1;
  const doorTiles = [];

  // door lanes — carved before anything else and protected afterwards
  const lane = new Uint8Array(RW * RH);
  const carveLane = (x0, y0, x1, y1, w = 3) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / steps);
      const y = Math.round(y0 + (y1 - y0) * i / steps);
      for (let dy = -(w >> 1); dy <= (w >> 1); dy++)
        for (let dx = -(w >> 1); dx <= (w >> 1); dx++) {
          const tx = x + dx, ty = y + dy;
          if (tx < 1 || ty < 1 || tx >= RW - 1 || ty >= RH - 1) continue;
          tiles[idx(tx, ty)] = T.FLOOR;
          lane[idx(tx, ty)] = 1;
        }
    }
  };

  for (const [d, on] of Object.entries(room.doors)) {
    if (!on) continue;
    const secret = on === 'secret';
    let dx = cx, dy = cy;
    if (d === 'n') dy = 1; else if (d === 's') dy = RH - 2;
    else if (d === 'w') dx = 1; else if (d === 'e') dx = RW - 2;
    if (d === 'n' || d === 's') dx = cx; else dy = cy;

    if (secret) {
      // Looks like wall. Drawing its Bind out opens it.
      for (let i = -1; i <= 1; i++) {
        const tx = (d === 'n' || d === 's') ? dx + i : dx;
        const ty = (d === 'n' || d === 's') ? dy : dy + i;
        tiles[idx(tx, ty)] = T.WALL;
        virt[idx(tx, ty)] = vIndex('bind');
      }
      room.secretDoor = { d, x: dx, y: dy };
      carveLane(cx, cy, dx, dy);
      // re-seal the mouth
      for (let i = -1; i <= 1; i++) {
        const tx = (d === 'n' || d === 's') ? dx + i : dx;
        const ty = (d === 'n' || d === 's') ? dy : dy + i;
        tiles[idx(tx, ty)] = T.WALL;
        virt[idx(tx, ty)] = vIndex('bind');
      }
    } else {
      carveLane(cx, cy, dx, dy);
      for (let i = -1; i <= 1; i++) {
        const tx = (d === 'n' || d === 's') ? dx + i : dx;
        const ty = (d === 'n' || d === 's') ? dy : dy + i;
        tiles[idx(tx, ty)] = T.DOOR;
        lane[idx(tx, ty)] = 1;
      }
      doorTiles.push({ d, x: dx, y: dy });
    }
  }

  // obstacle blobs
  const blobs = room.type === 'boss' ? rng.irange(2, 4)
    : room.type === 'vein' ? rng.irange(1, 3)
      : rng.irange(4, 8);
  for (let b = 0; b < blobs; b++) {
    const bx = rng.irange(4, RW - 5), by = rng.irange(4, RH - 5);
    const rx = rng.irange(1, 4), ry = rng.irange(1, 3);
    const kind = pickBlobKind(reg, rng, room.type);
    for (let y = by - ry; y <= by + ry; y++) {
      for (let x = bx - rx; x <= bx + rx; x++) {
        if (x < 2 || y < 2 || x >= RW - 2 || y >= RH - 2) continue;
        if (lane[idx(x, y)]) continue;
        const d = Math.hypot((x - bx) / (rx + 0.6), (y - by) / (ry + 0.6));
        if (d > 1 || rng.chance(d * 0.45)) continue;
        tiles[idx(x, y)] = kind;
        if (kind === T.WALL && reg.wallVirtue && rng.chance(0.55)) virt[idx(x, y)] = vIndex(reg.wallVirtue);
        if (kind === T.HAZARD && reg.hazardVirtue) virt[idx(x, y)] = vIndex(reg.hazardVirtue);
      }
    }
  }

  // a scattering of drawable floor — taking its Heft turns it into drift
  if (reg.floorVirtue && room.type !== 'margin') {
    const patches = rng.irange(2, 5);
    for (let p = 0; p < patches; p++) {
      const bx = rng.irange(4, RW - 5), by = rng.irange(4, RH - 5), r = rng.irange(1, 3);
      for (let y = by - r; y <= by + r; y++) for (let x = bx - r; x <= bx + r; x++) {
        if (x < 2 || y < 2 || x >= RW - 2 || y >= RH - 2) continue;
        if (tiles[idx(x, y)] !== T.FLOOR) continue;
        if (Math.hypot(x - bx, y - by) > r) continue;
        virt[idx(x, y)] = vIndex(reg.floorVirtue);
      }
    }
  }

  // Glasswake starts already unweighted: most of its floor drifts.
  if (reg.pressure === 'drift') {
    for (let y = 2; y < RH - 2; y++) for (let x = 2; x < RW - 2; x++) {
      if (tiles[idx(x, y)] === T.FLOOR && !lane[idx(x, y)] && rng.chance(0.55)) tiles[idx(x, y)] = T.DRIFT;
    }
  }

  // props
  const props = [];
  const bag = virtueBag(reg);
  const nProps = room.type === 'vein' ? rng.irange(9, 13)
    : room.type === 'margin' ? rng.irange(4, 7)
      : room.type === 'boss' ? rng.irange(3, 5)
        : rng.irange(4, 8);
  for (let i = 0; i < nProps && reg.props.length; i++) {
    const spot = findFloor(tiles, rng, lane);
    if (!spot) break;
    const kind = rng.pick(reg.props);
    props.push({
      x: spot.x * TS + TS / 2, y: spot.y * TS + TS / 2, r: 11,
      kind, virtue: rng.pick(bag), drained: false,
      wob: rng.next() * 6.28, hp: 3,
    });
  }

  // enemy spawn points
  const spawns = [];
  if (room.type === 'fight' || room.type === 'vault') {
    const n = rng.irange(3, 6);
    for (let i = 0; i < n; i++) {
      const spot = findFloor(tiles, rng, null, 8);
      if (spot) spawns.push({ x: spot.x * TS + TS / 2, y: spot.y * TS + TS / 2 });
    }
  }

  // The Vault: a lock that opens when the right virtue is *Set* into it.
  if (room.type === 'vault') {
    const spot = { x: cx, y: cy };
    room.lock = {
      x: spot.x * TS + TS / 2, y: spot.y * TS + TS / 2,
      virtue: map.lockVirtue, open: false, r: 16,
    };
  }

  room.tiles = tiles; room.virt = virt; room.vain = vain;
  room.props = props; room.spawns = spawns; room.doorTiles = doorTiles;
  room.lore = pickLore(reg, rng, room);
  room.built = true;
  room.rotSeeds = [];
  return room;
}

function pickBlobKind(reg, rng, roomType) {
  if (roomType === 'vein') return T.WALL;
  const r = rng.next();
  if (reg.pressure === 'tide') return r < 0.55 ? T.WALL : T.PIT;
  if (reg.pressure === 'heat') return r < 0.5 ? T.WALL : T.HAZARD;
  if (reg.pressure === 'rot') return r < 0.45 ? T.WALL : r < 0.8 ? T.HAZARD : T.PIT;
  if (reg.pressure === 'noise') return r < 0.7 ? T.WALL : T.HAZARD;
  if (reg.pressure === 'drift') return r < 0.5 ? T.WALL : T.PIT;
  return r < 0.6 ? T.WALL : r < 0.85 ? T.HAZARD : T.PIT;
}

function findFloor(tiles, rng, lane, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const x = rng.irange(3, RW - 4), y = rng.irange(3, RH - 4);
    const j = y * RW + x;
    if (tiles[j] !== T.FLOOR && tiles[j] !== T.DRIFT) continue;
    if (lane && lane[j]) continue;
    return { x, y };
  }
  return null;
}

function pickLore(reg, rng, room) {
  if (room.type === 'margin') return rng.pick(reg.lore);
  if (room.type === 'vein' && rng.chance(0.6)) return rng.pick(reg.lore);
  if (rng.chance(0.16)) return rng.pick(reg.lore);
  return null;
}

function hash(a, x, y, z) {
  let h = (a ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (x + 128), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (y + 128), 0xc2b2ae35) >>> 0;
  h = Math.imul(h ^ (z + 1), 0x27d4eb2f) >>> 0;
  return h >>> 0;
}

// ---------------------------------------------------------------------------
// Queries used by movement, drawing and rendering
// ---------------------------------------------------------------------------
export const tileIdx = (tx, ty) => ty * RW + tx;
export const inBounds = (tx, ty) => tx >= 0 && ty >= 0 && tx < RW && ty < RH;
export function tileAtPx(room, x, y) {
  const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
  if (!inBounds(tx, ty)) return T.WALL;
  return room.tiles[tileIdx(tx, ty)];
}
export function tileVirtue(room, tx, ty) {
  if (!inBounds(tx, ty)) return null;
  return vFromIndex(room.virt[tileIdx(tx, ty)]);
}
export function setTile(room, tx, ty, t) {
  if (!inBounds(tx, ty)) return;
  room.tiles[tileIdx(tx, ty)] = t;
}
export const solidPx = (room, x, y) => SOLID(tileAtPx(room, x, y));
export const pitPx = (room, x, y) => tileAtPx(room, x, y) === T.PIT;

/** Circle-vs-tilemap resolution, one axis at a time so sliding feels right. */
export function moveCircle(room, e, dx, dy, r) {
  let x = e.x, y = e.y;
  if (dx) {
    const nx = x + dx;
    if (!blocked(room, nx, y, r)) x = nx;
    else {
      // step-around: nudge along the free axis so corners don't grab
      if (!blocked(room, nx, y - r * 0.6, r * 0.5)) y -= Math.min(1.5, Math.abs(dx));
      else if (!blocked(room, nx, y + r * 0.6, r * 0.5)) y += Math.min(1.5, Math.abs(dx));
    }
  }
  if (dy) {
    const ny = y + dy;
    if (!blocked(room, x, ny, r)) y = ny;
    else {
      if (!blocked(room, x - r * 0.6, ny, r * 0.5)) x -= Math.min(1.5, Math.abs(dy));
      else if (!blocked(room, x + r * 0.6, ny, r * 0.5)) x += Math.min(1.5, Math.abs(dy));
    }
  }
  e.x = x; e.y = y;
}
export function blocked(room, x, y, r) {
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    if (solidPx(room, x + Math.cos(a) * r, y + Math.sin(a) * r)) return true;
  }
  return solidPx(room, x, y);
}

/** Bresenham-ish line of sight over solid tiles. */
export function lineOfSight(room, x0, y0, x1, y1) {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (TS * 0.5));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (solidPx(room, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
  }
  return true;
}

export function randomFloorPx(room, rng) {
  const s = findFloor(room.tiles, rng, null, 60);
  return s ? { x: s.x * TS + TS / 2, y: s.y * TS + TS / 2 }
    : { x: ROOM_W / 2, y: ROOM_H / 2 };
}
